package br.com.treinos.api.agenda;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agenda.ReservaDtos.Configuracao;
import br.com.treinos.api.agenda.ReservaDtos.Disponibilidade;
import br.com.treinos.api.agenda.ReservaDtos.DisponibilidadeRequest;
import br.com.treinos.api.agenda.ReservaDtos.Excecao;
import br.com.treinos.api.agenda.ReservaDtos.Janela;
import br.com.treinos.api.agenda.ReservaDtos.Link;
import br.com.treinos.api.agenda.ReservaDtos.LinkRequest;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.CadastroTreinadorService;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/**
 * A reserva online do próprio membro: em que horários atende e quais links divulga. O membro vem sempre da sessão, como na
 * agenda pessoal: link de outro membro ou de outra consultoria = 404.
 */
@Service
public class ReservaConfigService {

    /** Links ativos por membro (um por tipo de atendimento). */
    static final int LINKS_ATIVOS_MAXIMO = 20;
    static final String FUSO_PADRAO = "America/Sao_Paulo";

    private final ReservaDisponibilidadeRepository disponibilidades;
    private final ReservaLinkRepository links;
    private final ConsultoriaRepository consultorias;
    private final CadastroTreinadorService cadastro;
    private final Auditoria auditoria;
    private final JsonMapper json;

    public ReservaConfigService(ReservaDisponibilidadeRepository disponibilidades, ReservaLinkRepository links,
                                ConsultoriaRepository consultorias, CadastroTreinadorService cadastro, Auditoria auditoria,
                                JsonMapper json) {
        this.disponibilidades = disponibilidades;
        this.links = links;
        this.consultorias = consultorias;
        this.cadastro = cadastro;
        this.auditoria = auditoria;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Configuracao configuracao(UUID membro) {
        return new Configuracao(cadastro.emailDisponivel(), disponibilidadeDe(membro),
                links.findByMembroIdOrderByCriadoEmAscIdAsc(membro).stream().map(ReservaConfigService::resposta).toList());
    }

    /** A gravada ou, sem nenhuma, a vazia (versão nula). */
    Disponibilidade disponibilidadeDe(UUID membro) {
        return disponibilidades.findByMembroId(membro)
                .map(d -> new Disponibilidade(d.getFuso(),
                        json.readValue(d.getJanelas(), new TypeReference<List<Janela>>() { }),
                        json.readValue(d.getExcecoes(), new TypeReference<List<Excecao>>() { }), d.getVersao()))
                .orElseGet(() -> new Disponibilidade(FUSO_PADRAO, List.of(), List.of(), null));
    }

    @Transactional
    public Disponibilidade salvarDisponibilidade(UUID membro, DisponibilidadeRequest r) {
        travar();
        validar(r);
        ReservaDisponibilidade d = disponibilidades.findByMembroId(membro).orElse(null);
        exigirVersao(d == null ? null : d.getVersao(), r.versao());
        if (d == null) {
            d = new ReservaDisponibilidade(membro);
        }
        d.alterar(r.fuso(), json.writeValueAsString(r.janelas().stream()
                        .sorted(Comparator.comparing(Janela::dia).thenComparing(Janela::inicio)).toList()),
                json.writeValueAsString(r.excecoes().stream().sorted(Comparator.comparing(Excecao::de)).toList()));
        d = disponibilidades.saveAndFlush(d);
        auditoria.registrarEvento("RESERVA_DISPONIBILIDADE_ALTERADA", "RESERVA", d.getVersao() == null ? null : membro,
                "Alterou os horários da reserva online.");
        return disponibilidadeDe(membro);
    }

    @Transactional
    public Link criarLink(UUID membro, LinkRequest r) {
        travar();
        if (links.findByMembroIdOrderByCriadoEmAscIdAsc(membro).stream().filter(l -> !l.isRevogado()).count() >= LINKS_ATIVOS_MAXIMO) {
            throw new ConflictException("Limite de " + LINKS_ATIVOS_MAXIMO + " links ativos. Revogue um para criar outro.",
                    "LIMITE_DE_LINKS");
        }
        ReservaLink link = new ReservaLink(membro);
        aplicar(link, r);
        link = links.saveAndFlush(link);
        auditoria.registrarEvento("RESERVA_LINK_CRIADO", "RESERVA", link.getId(), "Criou um link de reserva online.");
        return resposta(link);
    }

    @Transactional
    public Link alterarLink(UUID membro, UUID id, LinkRequest r) {
        travar();
        ReservaLink link = buscar(membro, id);
        exigirVersao(link.getVersao(), r.versao());
        if (link.isRevogado()) {
            throw new ConflictException("Este link foi revogado. Crie um novo.", "LINK_REVOGADO");
        }
        aplicar(link, r);
        link = links.saveAndFlush(link);
        auditoria.registrarEvento("RESERVA_LINK_ALTERADO", "RESERVA", link.getId(), "Alterou um link de reserva online.");
        return resposta(link);
    }

    /** Definitivo e repetível: revogar de novo não muda nem audita. As reservas já feitas continuam na agenda. */
    @Transactional
    public Link revogar(UUID membro, UUID id) {
        travar();
        ReservaLink link = buscar(membro, id);
        if (!link.isRevogado()) {
            link.revogar();
            link = links.saveAndFlush(link);
            auditoria.registrarEvento("RESERVA_LINK_REVOGADO", "RESERVA", link.getId(), "Revogou um link de reserva online.");
        }
        return resposta(link);
    }

    private static void aplicar(ReservaLink link, LinkRequest r) {
        link.alterar(r.nome().strip(), r.duracaoMinutos(), r.intervaloMinutos(), r.antecedenciaHoras(), r.diasAFrente(),
                Buscas.opcional(r.local()));
    }

    private static void validar(DisponibilidadeRequest r) {
        List<ApiError.FieldError> erros = new ArrayList<>();
        if (!ZoneId.getAvailableZoneIds().contains(r.fuso())) {
            erros.add(new ApiError.FieldError("fuso", "Escolha um fuso válido."));
        }
        for (int i = 0; i < r.janelas().size(); i++) {
            Janela j = r.janelas().get(i);
            if (!j.fim().isAfter(j.inicio())) {
                erros.add(new ApiError.FieldError("janelas[" + i + "]", "O fim precisa ser depois do início."));
            } else if (r.janelas().subList(0, i).stream().anyMatch(o -> o.dia().equals(j.dia())
                    && o.inicio().isBefore(j.fim()) && o.fim().isAfter(j.inicio()))) {
                erros.add(new ApiError.FieldError("janelas[" + i + "]", "Este horário se sobrepõe a outro do mesmo dia."));
            }
        }
        for (int i = 0; i < r.excecoes().size(); i++) {
            if (r.excecoes().get(i).ate().isBefore(r.excecoes().get(i).de())) {
                erros.add(new ApiError.FieldError("excecoes[" + i + "]", "A data final vem antes da inicial."));
            }
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os horários.", "DISPONIBILIDADE_INVALIDA", erros);
        }
    }

    private static void exigirVersao(Long gravada, Long pedida) {
        if (gravada == null ? pedida != null : !gravada.equals(pedida)) {
            throw new ConflictException("Outra aba alterou estes dados. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
        }
    }

    private ReservaLink buscar(UUID membro, UUID id) {
        return links.findByIdAndMembroId(id, membro).orElseThrow(() -> new NaoEncontradoException("Link não encontrado."));
    }

    private void travar() {
        if (consultorias.travar(TenantContext.get()).isEmpty()) {
            throw new NaoEncontradoException("Consultoria não encontrada.");
        }
    }

    private static Link resposta(ReservaLink l) {
        return new Link(l.getId(), l.getCodigo(), l.getNome(), l.getDuracaoMinutos(), l.getIntervaloMinutos(),
                l.getAntecedenciaHoras(), l.getDiasAFrente(), l.getLocal(), l.isRevogado(),
                l.getVersao() == null ? 0 : l.getVersao());
    }
}
