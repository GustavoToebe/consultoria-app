package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.MembrosDoFiltro;
import br.com.treinos.api.pagamentos.CobrancaAlunoRepository.PorResponsavel;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.LinhaDoRepasse;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.RepasseResponse;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Repasse por membro (item 24 parte 4), só relatório: porcentagem do que foi recebido no mês dos alunos de cada responsável
 * atual. A base é a mesma do "Recebido" da Visão geral (pagas pela data do pagamento, até hoje), então as linhas somam ele.
 * Nada é pago nem lançado.
 */
@Service
public class RepasseService {

    private static final String SEM_RESPONSAVEL = "Sem responsável";

    private final CobrancaAlunoRepository cobrancas;
    private final UsuarioRepository usuarios;
    private final MembrosDoFiltro membros;
    private final Auditoria auditoria;

    RepasseService(CobrancaAlunoRepository cobrancas, UsuarioRepository usuarios, MembrosDoFiltro membros, Auditoria auditoria) {
        this.cobrancas = cobrancas;
        this.usuarios = usuarios;
        this.membros = membros;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public RepasseResponse doMes(String pedido) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        YearMonth mes = ResultadoService.mes(pedido, YearMonth.from(hoje));
        Map<UUID, PorResponsavel> recebido = recebido(mes, hoje);
        // Usuario não tem @TenantId: a consultoria vai na consulta.
        List<Usuario> equipe = usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(TenantContext.get(), Papel.TREINADOR);
        List<LinhaDoRepasse> linhas = new ArrayList<>();
        long atribuido = 0;
        long alunosAtribuidos = 0;
        for (Usuario u : equipe) {
            PorResponsavel dele = recebido.get(u.getId());
            if (dele == null && !u.isAtivo()) {
                continue;
            }
            LinhaDoRepasse linha = linha(u, dele, u.getRepassePercentual());
            atribuido += linha.recebidoCentavos();
            alunosAtribuidos += linha.alunos();
            linhas.add(linha);
        }
        long total = recebido.values().stream().mapToLong(PorResponsavel::getTotal).sum();
        if (total != atribuido) {
            long alunos = recebido.values().stream().mapToLong(PorResponsavel::getAlunos).sum() - alunosAtribuidos;
            linhas.add(new LinhaDoRepasse(null, SEM_RESPONSAVEL, false, null, alunos, total - atribuido, null));
        }
        long repasse = linhas.stream().filter(l -> l.repasseCentavos() != null).mapToLong(LinhaDoRepasse::repasseCentavos).sum();
        return new RepasseResponse(mes.toString(), mes.equals(YearMonth.from(hoje)), total, repasse, List.copyOf(linhas));
    }

    /** A linha do membro com a porcentagem pedida, sem gravar: o "depois" da confirmação. */
    @Transactional(readOnly = true)
    public LinhaDoRepasse previa(UUID usuarioId, String pedido, BigDecimal percentual) {
        Usuario u = membro(usuarioId);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        return linha(u, recebido(ResultadoService.mes(pedido, YearMonth.from(hoje)), hoje).get(usuarioId), conferido(percentual));
    }

    /** Nulo tira a porcentagem; repetir o mesmo valor não grava nem audita. */
    @Transactional
    public void definir(UUID usuarioId, BigDecimal percentual) {
        Usuario u = membro(usuarioId);
        BigDecimal novo = conferido(percentual);
        BigDecimal atual = u.getRepassePercentual();
        if (novo == null ? atual == null : atual != null && novo.compareTo(atual) == 0) {
            return;
        }
        u.alterarRepassePercentual(novo);
        auditoria.registrarEvento("REPASSE_PERCENTUAL_ALTERADO", "USUARIO", usuarioId,
                "Alterou a porcentagem de repasse de um membro da equipe.");
    }

    private Usuario membro(UUID usuarioId) {
        membros.exigir(List.of(usuarioId), "Membro não encontrado.");
        return usuarios.findById(usuarioId).orElseThrow();
    }

    private Map<UUID, PorResponsavel> recebido(YearMonth mes, LocalDate hoje) {
        LocalDate ate = mes.atEndOfMonth().isBefore(hoje) ? mes.atEndOfMonth() : hoje;
        return cobrancas.pagasPorResponsavel(CobrancaAluno.Situacao.PAGA, mes.atDay(1), ate).stream()
                // Sem responsável vem com chave nula, que o toMap recusa: o id zero não é de membro algum.
                .collect(Collectors.toMap(p -> p.getResponsavelId() == null ? new UUID(0, 0) : p.getResponsavelId(), p -> p));
    }

    private static LinhaDoRepasse linha(Usuario u, PorResponsavel recebido, BigDecimal percentual) {
        long total = recebido == null ? 0 : recebido.getTotal();
        Long repasse = percentual == null ? null : BigDecimal.valueOf(total).multiply(percentual)
                .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP).longValueExact();
        return new LinhaDoRepasse(u.getId(), u.getNome(), u.isAtivo(), percentual,
                recebido == null ? 0 : recebido.getAlunos(), total, repasse);
    }

    /** O campo é obrigatório: só {"percentual":null} tira a porcentagem; {} ou um nome errado não apagam nada. */
    static BigDecimal percentualDoCorpo(JsonNode corpo) {
        JsonNode valor = corpo == null ? null : corpo.get("percentual");
        if (valor != null && valor.isNull()) {
            return null;
        }
        try {
            return new BigDecimal(valor == null ? "" : valor.asString());
        } catch (NumberFormatException e) {
            throw invalido();
        }
    }

    private static ValidacaoException invalido() {
        return new ValidacaoException("Confira a porcentagem.", "REPASSE_INVALIDO", List.of(
                new ApiError.FieldError("percentual", "De 0 a 100, com até 2 casas.")));
    }

    private static BigDecimal conferido(BigDecimal percentual) {
        if (percentual == null) {
            return null;
        }
        if (percentual.signum() < 0 || percentual.compareTo(BigDecimal.valueOf(100)) > 0
                || percentual.stripTrailingZeros().scale() > 2) {
            throw invalido();
        }
        return percentual.setScale(2, RoundingMode.UNNECESSARY);
    }
}
