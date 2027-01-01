package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import br.com.plataforma.comum.web.ApiError;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * CSV das cobranças (por vencimento) e dos lançamentos avulsos (por data) de um período, para o contador do treinador.
 * Até {@value #LIMITE_DE_LINHAS} linhas; acima disso, 422 pedindo um período menor. Separador ponto e vírgula, valor em reais
 * com vírgula, UTF-8 com marca de ordem (abre certo no Excel). Célula que começa com {@code = + - @} (ou tabulação) ganha
 * um apóstrofo na frente, para a planilha não executar fórmula. Observação e motivo das cobranças não saem. A última coluna,
 * {@code historico_financeiro_parcial}, repete {@code true}/{@code false} em todas as linhas (aviso informativo da consultoria;
 * o arquivo segue só tabular, sem frase).
 */
@Service
public class ExportacaoFinanceiraService {

    public static final int LIMITE_DE_LINHAS = 5000;
    /** Descrição da cobrança de saída no CSV (no lugar do nome do plano; nenhuma coluna nova). */
    static final String DESCRICAO_DA_SAIDA = "Cobrança de saída";
    private static final String CABECALHO = "registro;data;descricao;aluno;situacao;forma;pago_em;tipo;categoria;valor;historico_financeiro_parcial";
    private static final String CABECALHO_DO_RESULTADO =
            "mes;grupo;categoria;valor;valor_mes_anterior;historico_financeiro_parcial";
    private static final String CABECALHO_DO_EXTRATO = "data;tipo;categoria;descricao;conta;valor;historico_financeiro_parcial";

    /** Classe, não record: array em record compara por referência (Error Prone, ArrayRecordComponent). */
    public static final class Csv {
        private final String nomeDoArquivo;
        private final byte[] conteudo;

        Csv(String nomeDoArquivo, byte[] conteudo) {
            this.nomeDoArquivo = nomeDoArquivo;
            this.conteudo = conteudo;
        }

        public String nomeDoArquivo() {
            return nomeDoArquivo;
        }

        public byte[] conteudo() {
            return conteudo;
        }
    }

    private final CobrancaAlunoRepository cobrancas;
    private final LancamentoFinanceiroRepository lancamentos;
    private final Auditoria auditoria;
    private final ConsultoriaRepository consultorias;
    private final CobrancaService lista;
    private final ResultadoService resultado;
    private final ExtratoConsulta extrato;
    private final ContaFinanceiraRepository contas;

    public ExportacaoFinanceiraService(CobrancaAlunoRepository cobrancas, LancamentoFinanceiroRepository lancamentos,
                                       Auditoria auditoria, ConsultoriaRepository consultorias, CobrancaService lista,
                                       ResultadoService resultado, ExtratoConsulta extrato, ContaFinanceiraRepository contas) {
        this.resultado = resultado;
        this.extrato = extrato;
        this.contas = contas;
        this.cobrancas = cobrancas;
        this.lancamentos = lancamentos;
        this.auditoria = auditoria;
        this.consultorias = consultorias;
        this.lista = lista;
    }

    /** Não é só leitura: a exportação grava o evento de auditoria na mesma transação. */
    @Transactional
    public Csv exportar(LocalDate de, LocalDate ate) {
        if (ate.isBefore(de)) {
            throw new BadRequestException("Período inválido.");
        }
        long linhas = cobrancas.countByVencimentoBetween(de, ate) + lancamentos.countByDataBetween(de, ate);
        if (linhas > LIMITE_DE_LINHAS) {
            throw grandeDemais("O período tem linhas demais para um arquivo só. Escolha um período menor.");
        }
        String parcial = String.valueOf(historicoParcial());
        StringBuilder csv = new StringBuilder("﻿").append(CABECALHO).append("\r\n");
        cobrancas.paraExportar(de, ate).forEach(l -> cobranca(csv, l, parcial));
        for (LancamentoFinanceiro l : lancamentos.findByDataBetweenOrderByDataAscCriadoEmAscIdAsc(de, ate)) {
            // A pagar não é despesa realizada: sai marcado na coluna da situação (o pago segue como sempre).
            linha(csv, "LANCAMENTO", l.getData().toString(), l.getDescricao(), null,
                    l.situacaoEm(LocalDate.now(Fuso.BRASILIA)) == SituacaoDeLancamento.A_PAGAR ? "A_PAGAR" : null, null, null,
                    l.getTipo().name(), l.getCategoria(), reais(l.getValorCentavos()), parcial);
        }
        auditoria.registrarEvento("FINANCEIRO_EXPORTADO", "FINANCEIRO", null, "Exportou o financeiro em CSV.");
        return new Csv("financeiro-" + de + "-a-" + ate + ".csv", csv.toString().getBytes(StandardCharsets.UTF_8));
    }

    /**
     * O extrato do período, as mesmas linhas de Movimentações (o que entrou, saiu, a taxa e as transferências), para os totais
     * fecharem com a tela. Sem o nome do aluno: quem precisa dele leva as cobranças.
     */
    @Transactional
    public Csv exportarExtrato(LocalDate de, LocalDate ate) {
        if (ate.isBefore(de)) {
            throw new BadRequestException("Período inválido.");
        }
        UUID consultoria = TenantContext.get();
        // Regime de caixa, como a tela: o mês corrente vai só até hoje.
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        var filtro = new ExtratoConsulta.Filtro(de, ate.isAfter(hoje) ? hoje : ate, null, false, null, null, null);
        if (extrato.totais(consultoria, filtro).quantidade() > LIMITE_DE_LINHAS) {
            throw grandeDemais("O período tem linhas demais para um arquivo só. Escolha um período menor.");
        }
        Map<UUID, String> nomes = contas.findAll().stream()
                .collect(Collectors.toMap(ContaFinanceira::getId, ContaFinanceira::getNome));
        String parcial = String.valueOf(historicoParcial());
        StringBuilder csv = new StringBuilder("\uFEFF").append(CABECALHO_DO_EXTRATO).append("\r\n");
        for (ExtratoConsulta.Linha l : extrato.pagina(consultoria, filtro, LIMITE_DE_LINHAS, 0)) {
            String conta = l.contaId() == null ? "Sem conta" : nomes.get(l.contaId());
            linha(csv, l.data().toString(), l.tipo() == null ? "TRANSFERENCIA" : l.tipo().name(), l.categoria(), l.descricao(),
                    l.destinoId() == null ? conta : conta + " para " + nomes.get(l.destinoId()), reais(l.valorCentavos()), parcial);
        }
        auditoria.registrarEvento("FINANCEIRO_EXPORTADO", "FINANCEIRO", null, "Exportou o extrato do financeiro em CSV.");
        return new Csv("extrato-" + de + "-a-" + ate + ".csv", csv.toString().getBytes(StandardCharsets.UTF_8));
    }

    /**
     * As cobranças do filtro da lista ({@code GET /financeiro/cobrancas}, todas as páginas, na ordem da tela), com as mesmas colunas
     * e nenhum lançamento. Acima do limite, 422 pedindo um filtro menor.
     */
    @Transactional
    public Csv exportarFiltradas(CobrancaService.FiltroDeCobrancas filtro, UUID responsavelId) {
        var linhas = lista.linhasDoFiltro(filtro, responsavelId, LIMITE_DE_LINHAS);
        if (linhas.getTotalElements() > LIMITE_DE_LINHAS) {
            throw grandeDemais("O filtro tem cobranças demais para um arquivo só. Escolha um mês ou um período menor.");
        }
        String parcial = String.valueOf(historicoParcial());
        StringBuilder csv = new StringBuilder("﻿").append(CABECALHO).append("\r\n");
        linhas.forEach(l -> cobranca(csv, l, parcial));
        auditoria.registrarEvento("FINANCEIRO_EXPORTADO", "FINANCEIRO", null, "Exportou o financeiro em CSV.");
        return new Csv("cobrancas-" + LocalDate.now(Fuso.BRASILIA) + ".csv", csv.toString().getBytes(StandardCharsets.UTF_8));
    }

    /**
     * Só as cobranças escolhidas (1 a 100 ids), com as mesmas colunas da exportação por período e nenhum lançamento. Id de outra
     * consultoria ou inexistente some sem aviso (o {@code @TenantId} filtra), para não revelar a existência; ordem por vencimento.
     */
    @Transactional
    public Csv exportarSelecionadas(List<UUID> cobrancaIds) {
        String parcial = String.valueOf(historicoParcial());
        StringBuilder csv = new StringBuilder("﻿").append(CABECALHO).append("\r\n");
        cobrancas.paraExportarPorIds(cobrancaIds).forEach(l -> cobranca(csv, l, parcial));
        auditoria.registrarEvento("FINANCEIRO_EXPORTADO", "FINANCEIRO", null, "Exportou o financeiro em CSV.");
        return new Csv("financeiro-selecionadas-" + LocalDate.now(Fuso.BRASILIA) + ".csv",
                csv.toString().getBytes(StandardCharsets.UTF_8));
    }

    /**
     * O resultado do mês como na tela: uma linha por categoria e os quatro totais. Número do servidor vai direto na célula
     * (o resultado negativo continua número na planilha); só o nome da categoria passa por {@link #celula}.
     */
    @Transactional
    public Csv exportarResultado(String mes) {
        MovimentacoesDtos.Resultado r = resultado.doMes(mes);
        String parcial = String.valueOf(historicoParcial());
        StringBuilder csv = new StringBuilder("\uFEFF").append(CABECALHO_DO_RESULTADO).append("\r\n");
        r.categorias().forEach(c -> linhaDoResultado(csv, r.mes(), c.grupo().name(),
                celula(c.categoria() == null ? "Sem categoria" : c.categoria()), c.valorCentavos(), c.anteriorCentavos(), parcial));
        var atual = r.totais();
        var antes = r.totaisAnteriores();
        linhaDoResultado(csv, r.mes(), "TOTAL", "Receitas", atual == null ? null : atual.receitasCentavos(),
                antes == null ? null : antes.receitasCentavos(), parcial);
        linhaDoResultado(csv, r.mes(), "TOTAL", "Despesas", atual == null ? null : atual.despesasCentavos(),
                antes == null ? null : antes.despesasCentavos(), parcial);
        linhaDoResultado(csv, r.mes(), "TOTAL", "Resultado", atual == null ? null : atual.resultadoCentavos(),
                antes == null ? null : antes.resultadoCentavos(), parcial);
        linhaDoResultado(csv, r.mes(), "TOTAL", "Retiradas", atual == null ? null : atual.retiradasCentavos(),
                antes == null ? null : antes.retiradasCentavos(), parcial);
        auditoria.registrarEvento("FINANCEIRO_EXPORTADO", "FINANCEIRO", null, "Exportou o resultado do financeiro em CSV.");
        return new Csv("resultado-" + r.mes() + ".csv", csv.toString().getBytes(StandardCharsets.UTF_8));
    }

    private static void linhaDoResultado(StringBuilder csv, String mes, String grupo, String categoriaSegura, Long valor,
                                         Long anterior, String parcial) {
        csv.append(String.join(";", mes, grupo, categoriaSegura, valor == null ? "" : reais(valor),
                        anterior == null ? "" : reais(anterior), parcial))
                .append("\r\n");
    }

    private static ValidacaoException grandeDemais(String mensagem) {
        return new ValidacaoException(mensagem, "EXPORTACAO_GRANDE_DEMAIS", List.of(new ApiError.FieldError("de",
                "Escolha um período menor: o limite é de " + LIMITE_DE_LINHAS + " linhas.")));
    }

    /** Na descrição: a de saída é fixa, a avulsa leva a do treinador, a parcela do acordo a fixa do servidor e a mensalidade, o nome do plano. */
    private static void cobranca(StringBuilder csv, LinhaDeCobranca l, String parcial) {
        CobrancaAluno c = l.cobranca();
        String descricao = switch (c.getTipo()) {
            case SAIDA -> DESCRICAO_DA_SAIDA;
            case AVULSA, RENEGOCIACAO -> c.getDescricao();
            case MENSALIDADE -> l.planoNome();
        };
        linha(csv, "COBRANCA", c.getVencimento().toString(), descricao, l.alunoNome(), c.getSituacao().name(),
                c.getForma() == null ? null : c.getForma().name(), c.getPagoEm() == null ? null : c.getPagoEm().toString(),
                null, null, reais(c.getValorCentavos()), parcial);
    }

    /** Aviso informativo da consultoria da sessão (mesmo caminho do painel); sem consultoria, {@code false}. */
    private boolean historicoParcial() {
        UUID consultoriaId = TenantContext.get();
        return consultoriaId != null
                && consultorias.findById(consultoriaId).map(Consultoria::isHistoricoFinanceiroParcial).orElse(false);
    }

    private static void linha(StringBuilder csv, String... celulas) {
        for (int i = 0; i < celulas.length; i++) {
            if (i > 0) {
                csv.append(';');
            }
            csv.append(celula(celulas[i]));
        }
        csv.append("\r\n");
    }

    /** Protege contra fórmula e escapa ponto e vírgula, aspas e quebra de linha. */
    static String celula(String texto) {
        if (texto == null || texto.isEmpty()) {
            return "";
        }
        String seguro = switch (texto.charAt(0)) {
            case '=', '+', '-', '@', '\t', '\r' -> "'" + texto;
            default -> texto;
        };
        if (seguro.contains(";") || seguro.contains("\"") || seguro.contains("\n") || seguro.contains("\r")) {
            return "\"" + seguro.replace("\"", "\"\"") + "\"";
        }
        return seguro;
    }

    private static String reais(long centavos) {
        return BigDecimal.valueOf(centavos, 2).toPlainString().replace('.', ',');
    }
}
