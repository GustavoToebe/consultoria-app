package br.com.treinos.api.whatsapp;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.web.FiltrosDeLista;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.whatsapp.WhatsAppDtos.AvisoDoHistorico;
import br.com.treinos.api.whatsapp.WhatsAppDtos.AvisosDaFicha;
import br.com.treinos.api.whatsapp.WhatsAppDtos.PaginaDeAvisos;
import br.com.treinos.api.whatsapp.WhatsAppDtos.TotaisDoMes;
import br.com.treinos.api.whatsapp.WhatsAppEnvio.Situacao;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * O que a consultoria mandou (ou deixou de mandar) pelo WhatsApp, só para leitura. Tudo filtrado na consulta, inclusive os
 * totais: pela consultoria ({@code @TenantId}), pela trava "só os próprios alunos" e, sem {@code FINANCEIRO_LER}, sem os avisos
 * de cobrança. O histórico some em {@value WhatsAppDaFila#DIAS_DE_HISTORICO} dias.
 */
@Service
public class HistoricoDosAvisosService {

    // shortcut: sem índice por (consultoria, criado_em); o prefixo dos índices atuais basta com a retenção, criar se a lista pesar.
    private static final Sort MAIS_NOVOS = Sort.by(Sort.Order.desc("criadoEm"), Sort.Order.desc("id"));

    private final WhatsAppEnvioRepository envios;
    private final AlunoRepository alunos;
    private final AlunosDoEscopo escopo;

    public HistoricoDosAvisosService(WhatsAppEnvioRepository envios, AlunoRepository alunos, AlunosDoEscopo escopo) {
        this.envios = envios;
        this.alunos = alunos;
        this.escopo = escopo;
    }

    @Transactional(readOnly = true)
    public PaginaDeAvisos listar(String situacao, String tipo, UUID alunoId, LocalDate de, LocalDate ate, int pagina,
                                 int tamanho) {
        Situacao daSituacao = FiltrosDeLista.umEnum(Situacao.class, situacao, "situacao");
        TipoDeAviso doTipo = FiltrosDeLista.umEnum(TipoDeAviso.class, tipo, "tipo");
        FiltrosDeLista.exigirPeriodoNaFaixa(de, ate, 0, "PERIODO_INVALIDO");
        Specification<WhatsAppEnvio> filtro = visiveis();
        if (daSituacao != null) {
            filtro = filtro.and(nasSituacoes(daSituacao));
        }
        if (doTipo != null) {
            filtro = filtro.and((r, q, cb) -> cb.equal(r.get("tipo"), doTipo));
        }
        if (alunoId != null) {
            escopo.exigir(alunoId);
            aluno(alunoId);
            filtro = filtro.and((r, q, cb) -> cb.equal(r.get("alunoId"), alunoId));
        }
        if (de != null) {
            filtro = filtro.and(desde(de));
        }
        if (ate != null) {
            filtro = filtro.and(antesDe(ate.plusDays(1)));
        }
        Page<WhatsAppEnvio> achados = envios.findAll(filtro,
                PageRequest.of(Math.max(0, pagina), Math.clamp(tamanho, 1, 100), MAIS_NOVOS));
        Map<UUID, String> nomes = alunos.findAllById(achados.stream().map(WhatsAppEnvio::getAlunoId).distinct().toList())
                .stream().collect(Collectors.toMap(Aluno::getId, Aluno::getNome));
        return new PaginaDeAvisos(achados.stream().map(e -> aviso(e, nomes.get(e.getAlunoId()))).toList(),
                achados.getTotalElements(), totaisDoMes());
    }

    /** A trava do caminho ({@code {alunoId}}) já respondeu 404 ao aluno de outro responsável. */
    @Transactional(readOnly = true)
    public AvisosDaFicha daFicha(UUID alunoId) {
        Aluno aluno = aluno(alunoId);
        AvisoDoHistorico ultimo = envios
                .findFirstByAlunoIdAndTipoInOrderByCriadoEmDescIdDesc(alunoId, TipoDeAviso.visiveisParaAEquipe())
                .map(e -> aviso(e, aluno.getNome())).orElse(null);
        return new AvisosDaFicha(aluno.getWhatsappAvisosAutorizadoEm() != null, ultimo);
    }

    private Aluno aluno(UUID alunoId) {
        return alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private TotaisDoMes totaisDoMes() {
        LocalDate inicio = LocalDate.now(Fuso.BRASILIA).withDayOfMonth(1);
        Specification<WhatsAppEnvio> doMes = visiveis().and(desde(inicio)).and(antesDe(inicio.plusMonths(1)));
        return new TotaisDoMes(envios.count(doMes.and(nasSituacoes(Situacao.ENVIADO, Situacao.ENTREGUE, Situacao.LIDO))),
                envios.count(doMes.and(nasSituacoes(Situacao.LIDO))),
                envios.count(doMes.and(nasSituacoes(Situacao.FALHOU))));
    }

    /** A base de toda lista e contagem: os tipos que a permissão deixa ver e a trava "só os próprios alunos". */
    private static Specification<WhatsAppEnvio> visiveis() {
        List<TipoDeAviso> tipos = TipoDeAviso.visiveisParaAEquipe();
        Specification<WhatsAppEnvio> dosTipos = (r, q, cb) -> r.get("tipo").in(tipos);
        return dosTipos.and(daTrava());
    }

    private static Specification<WhatsAppEnvio> daTrava() {
        UUID travado = AlunosDoEscopo.responsavelTravado();
        return (r, q, cb) -> {
            if (travado == null) {
                return cb.conjunction();
            }
            Subquery<UUID> proprios = q.subquery(UUID.class);
            Root<Aluno> aluno = proprios.from(Aluno.class);
            proprios.select(aluno.get("id")).where(cb.equal(aluno.get("responsavelId"), travado));
            return r.get("alunoId").in(proprios);
        };
    }

    private static Specification<WhatsAppEnvio> nasSituacoes(Situacao... situacoes) {
        return (r, q, cb) -> r.get("situacao").in(List.of(situacoes));
    }

    private static Specification<WhatsAppEnvio> desde(LocalDate dia) {
        Instant inicio = dia.atStartOfDay(Fuso.BRASILIA).toInstant();
        return (r, q, cb) -> cb.greaterThanOrEqualTo(r.get("criadoEm"), inicio);
    }

    private static Specification<WhatsAppEnvio> antesDe(LocalDate dia) {
        Instant fim = dia.atStartOfDay(Fuso.BRASILIA).toInstant();
        return (r, q, cb) -> cb.lessThan(r.get("criadoEm"), fim);
    }

    private static AvisoDoHistorico aviso(WhatsAppEnvio e, String alunoNome) {
        return new AvisoDoHistorico(e.getId(), e.getAlunoId(), alunoNome, e.getTipo(), e.getSituacao(),
                MotivosDoAviso.de(e.getSituacao(), e.getMotivo(), e.getCodigoErro()), e.getCriadoEm(), e.getEnviadoEm());
    }
}
