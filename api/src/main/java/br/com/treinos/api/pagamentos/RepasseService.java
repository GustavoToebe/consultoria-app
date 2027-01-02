package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.MembrosDoFiltro;
import br.com.treinos.api.pagamentos.CobrancaAlunoRepository.PagasDoAluno;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.LinhaDoRepasse;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.MesDoRepasse;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.PreviaDoRepasse;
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
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Repasse por membro (item 24 parte 4), só relatório: porcentagem do que foi recebido no mês dos alunos de cada responsável.
 * A base é a mesma do "Recebido" da Visão geral (pagas pela data do pagamento, até hoje), então as linhas somam ele. Mês
 * anterior ao atual é fechado: responsável e porcentagem são os que valiam nele ({@link HistoricoDoRepasse}). Só a primeira
 * definição da porcentagem de um membro pode valer desde um mês anterior. Nada é pago nem lançado.
 */
@Service
public class RepasseService {

    private static final String SEM_RESPONSAVEL = "Sem responsável";
    private static final DateTimeFormatter MES_NA_AUDITORIA = DateTimeFormatter.ofPattern("MM/uuuu");

    private final CobrancaAlunoRepository cobrancas;
    private final UsuarioRepository usuarios;
    private final MembrosDoFiltro membros;
    private final Auditoria auditoria;
    private final HistoricoDoRepasse historico;

    RepasseService(CobrancaAlunoRepository cobrancas, UsuarioRepository usuarios, MembrosDoFiltro membros, Auditoria auditoria,
                   HistoricoDoRepasse historico) {
        this.historico = historico;
        this.cobrancas = cobrancas;
        this.usuarios = usuarios;
        this.membros = membros;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public RepasseResponse doMes(String pedido) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        YearMonth mes = ResultadoService.mes(pedido, YearMonth.from(hoje));
        Map<UUID, Recebido> recebido = recebido(mes, hoje);
        Map<UUID, BigDecimal> percentuais = historico.percentuaisEm(mes);
        // Usuario não tem @TenantId: a consultoria vai na consulta.
        List<Usuario> equipe = usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(TenantContext.get(), Papel.TREINADOR);
        List<LinhaDoRepasse> linhas = new ArrayList<>();
        long atribuido = 0;
        long alunosAtribuidos = 0;
        for (Usuario u : equipe) {
            Recebido dele = recebido.get(u.getId());
            if (dele == null && !u.isAtivo()) {
                continue;
            }
            LinhaDoRepasse linha = linha(u, dele, percentualDoMes(u, percentuais));
            atribuido += linha.recebidoCentavos();
            alunosAtribuidos += linha.alunos();
            linhas.add(linha);
        }
        long total = recebido.values().stream().mapToLong(Recebido::total).sum();
        if (total != atribuido) {
            long alunos = recebido.values().stream().mapToLong(Recebido::alunos).sum() - alunosAtribuidos;
            linhas.add(new LinhaDoRepasse(null, SEM_RESPONSAVEL, false, null, alunos, total - atribuido, null));
        }
        long repasse = linhas.stream().filter(l -> l.repasseCentavos() != null).mapToLong(LinhaDoRepasse::repasseCentavos).sum();
        return new RepasseResponse(mes.toString(), mes.equals(YearMonth.from(hoje)), total, repasse, List.copyOf(linhas));
    }

    /**
     * A linha do membro com a porcentagem pedida, sem gravar: o "depois" da confirmação. Em mês fechado ela não muda. Na primeira
     * definição (no mês atual) leva também os meses de onde a porcentagem pode valer.
     */
    @Transactional(readOnly = true)
    public PreviaDoRepasse previa(UUID usuarioId, String pedido, BigDecimal percentual) {
        Usuario u = membro(usuarioId);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        YearMonth mes = ResultadoService.mes(pedido, YearMonth.from(hoje));
        BigDecimal pedida = conferido(percentual);
        if (mes.isBefore(YearMonth.from(hoje))) {
            pedida = percentualDoMes(u, historico.percentuaisEm(mes));
        }
        LinhaDoRepasse l = linha(u, recebido(mes, hoje).get(usuarioId), pedida);
        boolean pergunta = mes.equals(YearMonth.from(hoje)) && pedida != null && primeiraDefinicao(u);
        return new PreviaDoRepasse(l.usuarioId(), l.nome(), l.ativo(), l.percentual(), l.alunos(), l.recebidoCentavos(),
                l.repasseCentavos(), pergunta ? mesesDeOndeValer(u, pedida, hoje) : List.of());
    }

    /**
     * Nulo tira a porcentagem; repetir o mesmo valor não grava nem audita. {@code aPartirDe} (nulo é o mês atual) só é aceito na
     * primeira definição, e um mês anterior só com pagamento dos alunos do membro nele.
     */
    @Transactional
    public void definir(UUID usuarioId, BigDecimal percentual, YearMonth aPartirDe) {
        // Em série por membro: duas primeiras definições com meses diferentes não colidem no banco.
        usuarios.travarDaConsultoria(usuarioId, TenantContext.get());
        Usuario u = membro(usuarioId);
        BigDecimal novo = conferido(percentual);
        BigDecimal atual = u.getRepassePercentual();
        boolean igual = novo == null ? atual == null : atual != null && novo.compareTo(atual) == 0;
        if (aPartirDe != null && novo == null) {
            throw invalido();
        }
        if (aPartirDe != null && !primeiraDefinicao(u)) {
            // Repetir o pedido que definiu (resposta perdida) não é uma segunda definição.
            if (igual && historico.comecouEm(usuarioId, aPartirDe)) {
                return;
            }
            throw new ConflictException("A porcentagem deste membro já foi definida: ela agora só muda do mês atual em diante.",
                    "REPASSE_JA_DEFINIDO");
        }
        if (igual) {
            return;
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        YearMonth este = YearMonth.from(hoje);
        YearMonth desde = aPartirDe == null ? este : aPartirDe;
        if (desde.isBefore(este) && !recebido(desde, hoje).containsKey(usuarioId)) {
            throw new ValidacaoException("Não há pagamento de alunos deste membro nesse mês.", "REPASSE_MES_SEM_DADO",
                    List.of(new ApiError.FieldError("aPartirDe", "Escolha um mês com pagamento.")));
        }
        historico.percentualAte(usuarioId, atual, desde);
        u.alterarRepassePercentual(novo);
        auditoria.registrarEvento("REPASSE_PERCENTUAL_ALTERADO", "USUARIO", usuarioId, desde.equals(este)
                ? "Alterou a porcentagem de repasse de um membro da equipe."
                : "Definiu a porcentagem de repasse de um membro da equipe a partir de " + MES_NA_AUDITORIA.format(desde) + ".");
    }

    /** Sem porcentagem e sem nenhuma troca guardada: tirar a porcentagem não devolve o direito de escolher o mês. */
    private boolean primeiraDefinicao(Usuario u) {
        return u.getRepassePercentual() == null && !historico.trocouPercentual(u.getId());
    }

    /** O mês atual e os anteriores em que os alunos do membro pagaram, cada um pela mesma conta do relatório. */
    // shortcut: duas consultas por mês com pagamento na consultoria; juntar numa só se a prévia ficar lenta.
    private List<MesDoRepasse> mesesDeOndeValer(Usuario u, BigDecimal percentual, LocalDate hoje) {
        YearMonth este = YearMonth.from(hoje);
        TreeSet<YearMonth> comPagamento = cobrancas.diasComPagamento(CobrancaAluno.Situacao.PAGA, hoje).stream()
                .map(YearMonth::from).collect(Collectors.toCollection(TreeSet::new));
        comPagamento.add(este);
        List<MesDoRepasse> meses = new ArrayList<>();
        for (YearMonth mes : comPagamento.descendingSet()) {
            Recebido dele = recebido(mes, hoje).get(u.getId());
            if (dele != null) {
                LinhaDoRepasse l = linha(u, dele, percentual);
                meses.add(new MesDoRepasse(mes.toString(), l.recebidoCentavos(), l.repasseCentavos()));
            } else if (mes.equals(este)) {
                meses.add(new MesDoRepasse(mes.toString(), 0, null));
            }
        }
        return List.copyOf(meses);
    }

    private Usuario membro(UUID usuarioId) {
        membros.exigir(List.of(usuarioId), "Membro não encontrado.");
        return usuarios.findById(usuarioId).orElseThrow();
    }

    /** Total e número de alunos de um responsável no mês. */
    private record Recebido(long total, long alunos) {
        Recebido mais(Recebido outro) {
            return new Recebido(total + outro.total, alunos + outro.alunos);
        }
    }

    /** Por responsável do mês; a chave nula é "sem responsável". */
    private Map<UUID, Recebido> recebido(YearMonth mes, LocalDate hoje) {
        LocalDate ate = mes.atEndOfMonth().isBefore(hoje) ? mes.atEndOfMonth() : hoje;
        Map<UUID, UUID> deEntao = historico.responsaveisEm(mes);
        Map<UUID, Recebido> porResponsavel = new HashMap<>();
        for (PagasDoAluno p : cobrancas.pagasPorAluno(CobrancaAluno.Situacao.PAGA, mes.atDay(1), ate)) {
            UUID responsavel = deEntao.containsKey(p.getAlunoId()) ? deEntao.get(p.getAlunoId()) : p.getResponsavelId();
            porResponsavel.merge(responsavel, new Recebido(p.getTotal(), 1), Recebido::mais);
        }
        return porResponsavel;
    }

    private static BigDecimal percentualDoMes(Usuario u, Map<UUID, BigDecimal> deEntao) {
        return deEntao.containsKey(u.getId()) ? deEntao.get(u.getId()) : u.getRepassePercentual();
    }

    private static LinhaDoRepasse linha(Usuario u, Recebido recebido, BigDecimal percentual) {
        long total = recebido == null ? 0 : recebido.total();
        Long repasse = percentual == null ? null : BigDecimal.valueOf(total).multiply(percentual)
                .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP).longValueExact();
        return new LinhaDoRepasse(u.getId(), u.getNome(), u.isAtivo(), percentual,
                recebido == null ? 0 : recebido.alunos(), total, repasse);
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

    /** {@code aPartirDe} é opcional; futuro ou malformado é 400, como o mês do relatório. */
    static YearMonth mesDoCorpo(JsonNode corpo) {
        JsonNode valor = corpo.get("aPartirDe");
        if (valor == null || valor.isNull()) {
            return null;
        }
        return ResultadoService.mes(valor.isString() ? valor.asString() : "-", YearMonth.now(Fuso.BRASILIA));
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
