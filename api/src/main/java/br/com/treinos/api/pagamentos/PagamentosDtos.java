package br.com.treinos.api.pagamentos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contratos HTTP do financeiro do aluno ao treinador. Dinheiro sempre em centavos (inteiro). Nenhuma resposta do aluno
 * leva observação, motivo ou quem deu a baixa. Corpo com campo que não existe aqui (por exemplo o valor de uma cobrança)
 * é ignorado: o valor sempre vem do servidor.
 */
public final class PagamentosDtos {

    /** R$ 10 milhões em centavos: teto de sanidade para valor digitado. */
    public static final long VALOR_MAXIMO = 1_000_000_000L;

    private PagamentosDtos() { }

    // ---- Plano comercial ----

    /**
     * {@code tempoMinimoMeses} (1 a 60) só em plano mensal e {@code regraDeSaida} (até 500) são conferidos no serviço, que
     * responde 422 {@code PLANO_INVALIDO} sem repetir o valor (o erro do Bean Validation o carregaria). A regra é texto do
     * treinador: nunca em log, auditoria nem {@code toString}. {@code kiwifyAssinatura} e {@code kiwifyProdutoId} (D17) só valem
     * com {@code TREINOS_PAGAMENTOS_KIWIFY_HABILITADO} ligada (desligada, a API os ignora e mantém o gravado); a regra é do serviço.
     */
    public record PlanoRequest(
            @NotBlank @Size(max = 80) String nome,
            @NotNull @Positive @Max(VALOR_MAXIMO) Long valorCentavos,
            @NotNull PeriodoDoPlano periodicidade,
            Integer tempoMinimoMeses,
            String regraDeSaida,
            String linkDePagamento,
            Long versao,
            Boolean incluiTreino,
            Boolean incluiDieta,
            Boolean kiwifyAssinatura,
            String kiwifyProdutoId,
            /** Ausente = true ao criar e mantém o gravado ao alterar (V139): desmarcado, o plano não sai na inscrição pública. */
            Boolean mostrarNaInscricao) {

        /** Ausente = incluído (corpo antigo, sem os campos, segue valendo); os dois desligados é 422 no serviço. */
        boolean incluiTreinoOuPadrao() {
            return incluiTreino == null || incluiTreino;
        }

        boolean incluiDietaOuPadrao() {
            return incluiDieta == null || incluiDieta;
        }

        @Override
        public String toString() {
            return "PlanoRequest[nome=" + nome + "]";
        }
    }

    public record PlanoResponse(UUID id, String nome, long valorCentavos, PeriodoDoPlano periodicidade, boolean arquivado,
                                Instant criadoEm, Long versao, Short tempoMinimoMeses, String regraDeSaida,
                                String linkDePagamento, boolean incluiTreino, boolean incluiDieta,
                                boolean kiwifyAssinatura, String kiwifyProdutoId, boolean mostrarNaInscricao) {

        @Override
        public String toString() {
            return "PlanoResponse[id=" + id + "]";
        }
    }

    public record VersaoRequest(@NotNull Long versao) { }

    // ---- Recebimento online ----

    /**
     * {@code apiKey} ausente mantém a que existe; {@code removerApiKey} a apaga. {@code versao} é a da credencial e só falta
     * ao criar. A chave nunca volta em resposta nenhuma. {@code jurosDoParcelamento} ({@code ALUNO} ou {@code TREINADOR}):
     * ausente = {@code ALUNO} ao criar e "não muda" ao alterar; {@code TREINADOR} exige API Key (conferido no serviço).
     */
    /**
     * A chave não leva {@code @Size}: o erro do Bean Validation carrega o valor recusado, e ela nunca pode aparecer em erro
     * nem log. O limite (10 a 200) é conferido no serviço, que não repete o valor.
     */
    public record RecebimentoOnlineRequest(
            @NotBlank @Size(max = 100) String infiniteTag,
            String apiKey,
            Boolean removerApiKey,
            Long versao,
            @Size(max = 20) String jurosDoParcelamento) {

        @Override
        public String toString() {
            return "RecebimentoOnlineRequest[apiKey=" + (apiKey == null ? "ausente" : "***") + "]";
        }
    }

    /**
     * {@code jurosDoParcelamento} é nulo quando não há credencial. {@code linksDeInteressadosAbertos}: os que a InfinitePay continua
     * aceitando mesmo depois de trocar ou remover a conta, para a tela avisar antes (nulo com a trava "só os próprios alunos").
     */
    public record RecebimentoOnlineResponse(boolean habilitado, boolean configurado, String infiniteTag,
                                            boolean apiKeyConfigurada, Long versao, String jurosDoParcelamento,
                                            Long linksDeInteressadosAbertos) { }

    /**
     * O que o app lê da URL de volta da InfinitePay (order_nsu, transaction_nsu, slug, capture_method). Vale só como "consulte
     * de novo": nenhum campo vira dado de pagamento, e quem confirma é a consulta ao provedor. Os formatos são os do webhook;
     * {@code receipt_url} não entra aqui nem em lugar nenhum.
     */
    public record RetornoDoPagamentoRequest(
            @NotBlank @Pattern(regexp = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$") String orderNsu,
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9._-]{1,100}$") String transactionNsu,
            @Pattern(regexp = "^[A-Za-z0-9._-]{1,100}$") String slug,
            @Pattern(regexp = "^[A-Za-z0-9_-]{1,20}$") String captureMethod) { }

    // ---- Contratação ----

    /**
     * {@code valorCentavos} nulo = o valor do plano; valor diferente do plano exige {@code motivoValor}.
     * {@code gerarMesesAnteriores} (D10): ausente ou {@code false} grava o início como digitado, mas as cobranças começam na
     * competência do mês corrente; {@code true} gera também as dos meses anteriores, desde o início.
     *
     * <p>Contrato fechado (V098, {@code docs/planos/contrato-fechado.md}): {@code modoCobranca} ausente = {@code RECORRENTE}. Nos modos
     * {@code PARCELADO_FIXO} e {@code SALDO_ABERTO} vêm {@code valorTotalCentavos} e {@code entrada} (opcional); só no primeiro vêm as
     * {@code parcelas}, cuja soma com a entrada fecha o total. {@code valorCentavos}, {@code motivoValor},
     * {@code primeiroPeriodoPago} e {@code gerarMesesAnteriores} não valem no contrato fechado (ignorados), e {@code diaVencimento} só
     * é obrigatório no recorrente. Tudo do contrato é conferido no serviço (422 {@code CONTRATO_INVALIDO} por campo, sem repetir valor).
     */
    public record ContratarRequest(
            @NotNull UUID planoComercialId,
            @Positive @Max(VALOR_MAXIMO) Long valorCentavos,
            @Size(max = 200) String motivoValor,
            @NotNull LocalDate inicio,
            @Min(1) @Max(31) Integer diaVencimento,
            Boolean primeiroPeriodoPago,
            Boolean gerarMesesAnteriores,
            ModoDeCobranca modoCobranca,
            Long valorTotalCentavos,
            EntradaDoContrato entrada,
            List<ParcelaDoContrato> parcelas) {

        ModoDeCobranca modo() {
            return modoCobranca == null ? ModoDeCobranca.RECORRENTE : modoCobranca;
        }

        boolean comMesesAnteriores() {
            return Boolean.TRUE.equals(gerarMesesAnteriores);
        }
    }

    /** O mesmo corpo do contratar, mais o aluno (a rota não o tem no caminho). Só leitura. */
    public record PreviaDeGeracaoRequest(
            @NotNull UUID alunoId,
            @NotNull UUID planoComercialId,
            @Positive @Max(VALOR_MAXIMO) Long valorCentavos,
            @NotNull LocalDate inicio,
            @NotNull @Min(1) @Max(31) Integer diaVencimento,
            Boolean primeiroPeriodoPago,
            Boolean gerarMesesAnteriores) {

        ContratarRequest paraContratar() {
            return new ContratarRequest(planoComercialId, valorCentavos, null, inicio, diaVencimento, primeiroPeriodoPago,
                    gerarMesesAnteriores, null, null, null, null);
        }
    }

    /**
     * O que contratar geraria em aberto agora: quantidade, soma e as competências ({@code AAAA-MM}, nulas se nada nasce
     * aberto). O app só mostra; nunca calcula.
     */
    public record PreviaDeGeracao(int quantidade, long totalCentavos, String primeiraCompetencia, String ultimaCompetencia) { }

    public record AlterarContratacaoRequest(
            @NotNull @Positive @Max(VALOR_MAXIMO) Long valorCentavos,
            @Size(max = 200) String motivoValor,
            @NotNull @Min(1) @Max(31) Integer diaVencimento,
            LocalDate minimoAte,
            @NotNull Long versao) { }

    /**
     * {@code contrato} (V098) só vem no contrato fechado, para a equipe (nulo no recorrente e nas rotas do aluno, que nunca veem o
     * saldo). Toda conta é do servidor.
     */
    public record ContratacaoResponse(UUID id, UUID alunoId, UUID planoComercialId, String planoNome,
                                      PeriodoDoPlano periodicidade, long valorCentavos, String motivoValor, LocalDate inicio,
                                      int diaVencimento, ContratacaoAluno.Situacao situacao, Instant encerradaEm,
                                      Instant criadoEm, Long versao,
                                      LocalDate terminoVigencia, Long diasRestantesVigencia, String alertaRenovacao,
                                      LocalDate minimoAte, ContratoDaContratacao contrato, DescontoPendente desconto) { }

    // ---- Desconto nas próximas N mensalidades ----

    /** O que falta aplicar nas próximas a gerar; {@code valorCentavos} ou {@code percentual}, o outro nulo. */
    public record DescontoPendente(UUID pedidoId, Long valorCentavos, BigDecimal percentual, int quantidade, int restantes) { }

    /** Uma cobrança que a prévia mostrou como a descontar: a confirmação só vale se continuam as mesmas. */
    public record CobrancaVista(@NotNull UUID cobrancaId, @NotNull Long versao) { }

    /**
     * {@code pedidoId} e {@code vistas} só na confirmação. Exatamente um de {@code valorCentavos} (o desconto) ou
     * {@code percentual}; o valor final é conta do servidor. {@code motivo} é texto do treinador: nunca em log.
     */
    public record DescontoPorNRequest(@NotNull @Min(1) @Max(12) Integer quantidade, Long valorCentavos, BigDecimal percentual,
                                      @Size(max = 300) String motivo, UUID pedidoId, @NotNull Long versao,
                                      @Size(max = 100) List<@NotNull @Valid CobrancaVista> vistas) {

        @Override
        public String toString() {
            return "DescontoPorNRequest";
        }
    }

    public record CancelarDescontoRequest(@NotNull UUID pedidoId) { }

    /** Por que uma aberta a vencer não recebe o desconto (e não conta entre as N). */
    public enum MantidaSemDesconto { COM_DESCONTO, PAGA_EM_PARTE, PAGAMENTO_EM_ANDAMENTO }

    /** {@code cobrancaId} e {@code versao} nulos = ainda vai ser gerada; {@code mantida} preenchida = não muda. */
    public record ItemDoDesconto(UUID cobrancaId, Long versao, LocalDate competencia, LocalDate vencimento, long valorAntesCentavos,
                                 long valorDepoisCentavos, MantidaSemDesconto mantida, boolean pagamentoGeradoDeixaDeValer) { }

    /** {@code pendentes}: quantas das N ainda vão nascer com desconto. Na prévia {@code contratacao} é nula. */
    public record DescontoPorNResponse(ContratacaoResponse contratacao, List<ItemDoDesconto> cobrancas, int pendentes,
                                       long totalAntesCentavos, long totalDepoisCentavos, boolean repetido) { }

    // ---- Pagamento parcial ----

    public record PreviaDoParcialRequest(Long valorCentavos) { }

    public record PreviaDoParcial(long valorAtualCentavos, long recebidoCentavos, long restanteCentavos, LocalDate vencimento,
                                  long jaRecebidoCentavos, boolean linkDeixaDeValer) { }

    /** {@code pedidoId} nasce quando a tela abre: o mesmo de novo não lança outra vez. */
    public record ParcialRequest(@NotNull UUID pedidoId, @NotNull Long versao, @NotNull Long valorCentavos, @NotNull LocalDate data,
                                 @NotNull FormaDePagamento forma, @Size(max = 300) String observacao, UUID contaId) {

        @Override
        public String toString() {
            return "ParcialRequest";
        }
    }

    /** {@code cobranca} é a que segue aberta com o resto; {@code recebimento}, a linha paga. */
    public record ParcialResponse(CobrancaResponse cobranca, CobrancaResponse recebimento) { }

    // ---- Adiantar mensalidade e renovar ----

    /**
     * Corpo de {@code POST /contratacoes/{id}/adiantar} e da prévia. {@code primeiraCompetencia} é a que a prévia mostrou:
     * obrigatória na confirmação (é a idempotência, porque adiantar não muda a versão), ignorada na prévia.
     */
    public record AdiantarRequest(@NotNull @Min(1) @Max(6) Integer quantidade, @NotNull Long versao,
                                  LocalDate primeiraCompetencia) { }

    /** {@code cobrancaId} é nulo na prévia. */
    public record CobrancaGerada(UUID cobrancaId, LocalDate competencia, LocalDate vencimento, long valorCentavos) { }

    /**
     * {@code jaEmAberto}: as mensalidades abertas antes do pedido; {@code totalCentavos}: a soma das {@code novas};
     * {@code repetido}: as {@code novas} já existiam e nada foi gravado.
     */
    public record AdiantamentoResponse(List<CobrancaGerada> novas, List<CobrancaGerada> jaEmAberto, long totalCentavos,
                                       GrupoDeAbertas abertasAntes, GrupoDeAbertas abertasDepois, boolean repetido) { }

    /** {@code valorCentavos} é o que a prévia mostrou: obrigatório na confirmação, só conferido, nunca usado como valor. */
    public record RenovarRequest(@NotNull Long versao, Long valorCentavos) { }

    public record CicloDaContratacao(UUID planoComercialId, String planoNome, PeriodoDoPlano periodicidade,
                                     long valorCentavos, int diaVencimento, LocalDate inicio, LocalDate terminoVigencia) { }

    /** {@code contratacao} (a nova) é nula na prévia. */
    public record RenovacaoResponse(ContratacaoResponse contratacao, CicloDaContratacao antes, CicloDaContratacao depois,
                                    CobrancaGerada cobranca, GrupoDeAbertas abertasQueContinuam) { }

    // ---- Troca de plano ----

    /** Quando a troca de plano passa a valer nas mensalidades abertas que ainda não venceram. */
    public enum EfeitoDaTroca { PROXIMO_CICLO, IMEDIATO }

    /**
     * Corpo de {@code POST /contratacoes/{id}/trocar-plano} e da prévia. A periodicidade é a do plano novo;
     * {@code valorCentavos} ausente = o do plano novo; {@code diaVencimento} ausente = o atual; {@code motivoValor} é texto do
     * treinador (nunca em log) e só vale com valor diferente do plano.
     */
    public record TrocarPlanoRequest(
            @NotNull UUID planoComercialId,
            @Positive @Max(VALOR_MAXIMO) Long valorCentavos,
            @Size(max = 200) String motivoValor,
            @Min(1) @Max(31) Integer diaVencimento,
            @NotNull EfeitoDaTroca efeito,
            @NotNull Long versao) { }

    /** Os termos da contratação de um lado da troca; {@code incluiTreino}/{@code incluiDieta} são os do plano. */
    public record TermosDaContratacao(UUID planoComercialId, String planoNome, PeriodoDoPlano periodicidade, long valorCentavos,
                                      int diaVencimento, LocalDate minimoAte, boolean incluiTreino, boolean incluiDieta) { }

    public enum AcaoNaCobranca { REFEITA, CANCELADA, CRIADA, MANTIDA }

    public enum MotivoDeManter { CICLO_EM_CURSO, COM_DESCONTO, PAGA_EM_PARTE, SEM_MUDANCA }

    /**
     * Uma mensalidade aberta que ainda não venceu (ou a que a troca cria, sem id e sem "antes"). {@code motivo} só na MANTIDA;
     * {@code pagamentoGeradoDeixaDeValer}: havia link ou cobrança no provedor e ela sai.
     */
    public record MudancaNaCobranca(UUID cobrancaId, LocalDate competencia, AcaoNaCobranca acao, MotivoDeManter motivo,
                                    Long valorAntesCentavos, LocalDate vencimentoAntes, Long valorDepoisCentavos,
                                    LocalDate vencimentoDepois, boolean pagamentoGeradoDeixaDeValer) { }

    /** {@code contratacao} é nula na prévia. Pagas e vencidas não aparecem: não mudam. */
    public record TrocaDePlanoResponse(ContratacaoResponse contratacao, TermosDaContratacao antes, TermosDaContratacao depois,
                                       List<MudancaNaCobranca> cobrancas) { }

    // ---- Contrato fechado (V098) ----

    /**
     * A entrada do contrato: {@code valorCentavos} nulo ou zero = sem entrada; {@code data} é o vencimento da cobrança (obrigatória
     * com valor); {@code jaPaga} (padrão {@code false}) dá a baixa manual na mesma transação, com {@code forma} (padrão {@code OUTRO}).
     */
    public record EntradaDoContrato(Long valorCentavos, LocalDate data, Boolean jaPaga, FormaDePagamento forma) { }

    /** Uma parcela do contrato {@code PARCELADO_FIXO}: o valor é do corpo (4ª exceção à regra do valor do servidor), conferido na soma. */
    public record ParcelaDoContrato(LocalDate vencimento, Long valorCentavos) { }

    /** A cobrança vencida mais antiga do contrato (a que o alerta da ficha cita). */
    public record MaisAntigaVencida(UUID cobrancaId, String descricao, LocalDate vencimento, long diasDeAtraso) { }

    /**
     * O bloco {@code contrato} da contratação fechada, todo do servidor ({@link ContaDoContrato}). Cobranças do contrato = AVULSA e
     * RENEGOCIACAO ligadas à contratação (a multa de saída não entra). {@code pagoCentavos} = PAGA; {@code saldoCentavos} = total menos
     * pago, nunca negativo; {@code limiteDeLancamentoCentavos} = total menos PAGA, ABERTA e CONTESTADA, nunca negativo (o que ainda
     * cabe num novo pagamento do saldo); {@code cobrancasTotal} não conta CANCELADA nem ESTORNADA; {@code vencidas} e
     * {@code valorVencidoCentavos} são ABERTAS com vencimento antes de hoje (Brasília); {@code maisAntigaVencida} é nulo sem vencida.
     */
    public record ContratoDaContratacao(ModoDeCobranca modo, long valorTotalCentavos, long pagoCentavos, long saldoCentavos,
                                        long limiteDeLancamentoCentavos, int cobrancasPagas, int cobrancasTotal, int vencidas,
                                        long valorVencidoCentavos, MaisAntigaVencida maisAntigaVencida) { }

    /**
     * Prévia do contrato (só leitura). Sem {@code parcelas}: o servidor divide (total menos entrada) em {@code quantidade} parcelas
     * por {@code ContaDaRenegociacao}, a partir de {@code primeiroVencimento}; com {@code parcelas}: só soma e confere (ordenadas por
     * vencimento). Parcela depois do fim do contrato vale (plano de 3 meses em 6x é venda normal). Sem Bean
     * Validation de propósito (422 {@code CONTRATO_INVALIDO} por campo, sem repetir valor).
     */
    public record PreviaDoContratoRequest(ModoDeCobranca modoCobranca, Long valorTotalCentavos, EntradaDoContrato entrada,
                                          Integer quantidade, LocalDate primeiroVencimento, List<ParcelaDoContrato> parcelas) { }

    /** Uma linha da prévia: a entrada tem {@code numero} nulo e descrição "Entrada"; a parcela, "Parcela k/n". */
    public record LinhaDaPreviaDoContrato(Integer numero, LocalDate vencimento, long valorCentavos, String descricao) { }

    /**
     * {@code somaCentavos} = entrada + parcelas; {@code diferencaCentavos} = total menos soma (positivo = falta, negativo = passa);
     * {@code fecha} = diferença zero em {@code PARCELADO_FIXO} e, em {@code SALDO_ABERTO}, soma dentro do total (o resto é o saldo livre).
     * {@code restanteCentavos} = total menos entrada (sem entrada, o total), o que as parcelas ou o saldo livre cobrem; não depende das
     * parcelas editadas (01/12, R1128-C47: a tela mostra o Restante ao lado da Entrada, sem fazer conta).
     */
    public record PreviaDoContrato(List<LinhaDaPreviaDoContrato> parcelas, long somaCentavos, boolean fecha, long diferencaCentavos,
                                   long restanteCentavos) { }

    /**
     * Um pagamento do saldo de um contrato {@code SALDO_ABERTO}: AVULSA nova ligada à contratação. {@code pedidoId} (UUID) torna a
     * chamada idempotente; {@code jaPaga} dá a baixa manual na mesma transação ({@code forma} padrão {@code OUTRO}). Sem Bean
     * Validation de propósito: o 422 vai por campo e nunca repete valor.
     */
    public record PagamentoDoSaldoRequest(UUID pedidoId, Long valorCentavos, LocalDate vencimento, Boolean jaPaga,
                                          FormaDePagamento forma) { }

    /** O pagamento criado (ou o que o mesmo {@code pedidoId} já criou) e a contratação como ficou, com o bloco {@code contrato}. */
    public record PagamentoDoSaldoResponse(UUID cobrancaId, ContratacaoResponse contratacao) { }

    /**
     * {@code GET /financeiro/alunos-em-atraso}: alunos com ao menos uma cobrança ABERTA vencida; {@code truncado} se passou do teto.
     * Só para o app já instalado; sair quando não houver mais APK antigo.
     */
    public record AlunosEmAtraso(List<UUID> alunoIds, boolean truncado) { }

    // ---- Encerrar com cobrança de saída ----

    /**
     * Só {@code opcao} é obrigatória. {@code valorCentavos} é obrigatório em {@code FALTAM}, {@code VIGENTE} e {@code OUTRO}
     * (nas duas primeiras o servidor confere com a conta dele) e é a única vez que o corpo traz valor de cobrança.
     * {@code cobrancasACancelar} são os ids que a tela mostrou (só {@code FALTAM}); {@code vencimento} nulo = hoje. Os limites
     * (valor, vencimento) são conferidos no serviço, que responde 422 sem repetir o valor.
     */
    public record SaidaRequest(@NotNull OpcaoDeSaida opcao, Long valorCentavos, LocalDate vencimento,
                               List<UUID> cobrancasACancelar) { }

    /** {@code saida} ausente (ou {@code NAO_COBRAR}) encerra como sempre: as cobranças abertas ficam. */
    public record EncerrarRequest(@NotNull Long versao, @Valid SaidaRequest saida) { }

    public record GrupoDeAbertas(int quantidade, long valorCentavos) { }

    /** {@code motivo} (texto fixo) só quando indisponível; {@code valorCentavos} só nas opções que têm valor calculado. */
    public record OpcaoDaPrevia(OpcaoDeSaida opcao, boolean disponivel, Long valorCentavos, String motivo) { }

    /**
     * Cobrança do contrato fechado na prévia do encerramento (V098). No contrato fechado {@code aCancelar} são as AVULSA e RENEGOCIACAO
     * abertas com vencimento de hoje em diante (Brasília), que o encerrar cancela (e {@code cobrancasACancelar} traz os mesmos ids, que a
     * tela devolve em {@code saida.cobrancasACancelar} para o servidor conferir); {@code vencidasQueFicam} são as abertas vencidas, que
     * continuam. As pagas ficam e não aparecem. No recorrente as duas listas vêm vazias.
     */
    public record CobrancaDoContratoNaPrevia(UUID cobrancaId, String descricao, LocalDate vencimento, long valorCentavos) { }

    /**
     * O que acontece se o plano for encerrado agora. {@code vencidas} ficam em aberto; {@code aVencerNoMinimo} são canceladas
     * pela opção {@code FALTAM} (ids em {@code cobrancasACancelar}, {@code comLinkVivo} delas têm link de pagamento que ainda vale:
     * pagar depois do cancelamento cai em "para conferir"). {@code mesesQueFaltam} = a vencer dentro do mínimo + meses ainda
     * não gerados. {@code aVencerQueFicam} são as mensalidades abertas a vencer que continuam abertas (competência a partir do
     * {@code minimoAte} ou, sem mínimo, todas as a vencer): nenhuma opção as cancela. {@code regraDeSaida} é o lembrete do contrato (texto do treinador): fora do {@code toString}. A tela só
     * desenha estes números.
     */
    public record PreviaDoEncerramento(UUID contratacaoId, PeriodoDoPlano periodicidade, ContratacaoAluno.Situacao situacao,
                                       LocalDate minimoAte, int mesesQueFaltam, String regraDeSaida,
                                       GrupoDeAbertas vencidas, GrupoDeAbertas aVencerNoMinimo,
                                       GrupoDeAbertas aVencerQueFicam, List<UUID> cobrancasACancelar, int comLinkVivo, int mesesNaoGerados,
                                       long valorDosNaoGeradosCentavos, List<OpcaoDaPrevia> opcoes,
                                       List<CobrancaDoContratoNaPrevia> aCancelar,
                                       List<CobrancaDoContratoNaPrevia> vencidasQueFicam) {

        @Override
        public String toString() {
            return "PreviaDoEncerramento[contratacaoId=" + contratacaoId + "]";
        }
    }

    /**
     * O que inativar o aluno faz com o financeiro (todas as contratações, inclusive encerradas): {@code aCancelar} são as
     * mensalidades abertas que ainda não venceram; {@code emAberto} fica (vencidas e cobrança de saída).
     * {@code mesesQueFaltam} > 0 avisa que o mínimo se perde: sem cobrança de saída, inativar não cobra o que falta.
     */
    public record ResumoDaSaidaDoAluno(GrupoDeAbertas aCancelar, GrupoDeAbertas emAberto, LocalDate minimoAte,
                                       int mesesQueFaltam, ContratoFechadoVigente contratoFechadoVigente) { }

    /** A contratação ATIVA em contrato fechado: enquanto existir, inativar o aluno é recusado (409 {@code CONTRATO_FECHADO_VIGENTE}). */
    public record ContratoFechadoVigente(UUID contratacaoId) { }

    // ---- Cobrança ----

    public record BaixaManualRequest(
            @NotNull LocalDate data,
            @NotNull FormaDePagamento forma,
            @Size(max = 300) String observacao,
            @NotNull Long versao,
            /** "Entrou na conta"; nula = a padrão da forma. */
            UUID contaId) { }

    /** Desfazer a baixa e cancelar a cobrança: motivo obrigatório, versão conferida. */
    public record MotivoRequest(@NotBlank @Size(max = 300) String motivo, @NotNull Long versao) { }

    /**
     * {@code vencida} é calculada pela API (ABERTA com vencimento anterior a hoje em Brasília). {@code criadoEm} é o instante
     * em que a linha da cobrança foi gerada (a "Emissão" da tela: a API não emite documento fiscal nem boleto) e
     * {@code idExterno} a transação do provedor (nulo na baixa manual). {@code alunoCpf} só vem com
     * {@code ALUNO_SENSIVEL_LER} (senão nulo) e nunca vai a log, auditoria nem {@code toString}. Na cobrança AVULSA
     * {@code contratacaoId}, {@code planoNome} e {@code competencia} vêm nulos e {@code descricao} traz o texto do treinador
     * (nulo nas outras). {@code acordoId} (D14) vem nas originais RENEGOCIADA e nas parcelas RENEGOCIACAO, nulo nas demais e nas
     * originais reabertas ao desfazer; a parcela tem {@code descricao} fixa do servidor e o {@code motivo} da renegociação fica nas
     * originais (só a equipe vê). {@code cobrancaAutomatica} (D18) é {@code KIWIFY} na mensalidade de plano com assinatura pela
     * Kiwify, calculada na leitura e só com a chave ligada e a credencial configurada (senão nulo). {@code valorOriginalCentavos}
     * e {@code vencimentoOriginal} (V124) são os de antes do primeiro desconto ou da primeira mudança de vencimento (nulos = nunca
     * ajustada) e {@code ajuste} diz se a cobrança pode ser ajustada agora ({@link AjusteDeCobrancaService#motivoSemAjuste}).
     * {@code parcialDeSituacao}: na linha de um pagamento parcial, a situação da original; ABERTA só se desfaz, nas demais só se
     * estorna ou contesta.
     */
    public record CobrancaResponse(UUID id, UUID contratacaoId, UUID alunoId, String alunoNome, String planoNome,
                                   LocalDate competencia, LocalDate vencimento, long valorCentavos,
                                   CobrancaAluno.Situacao situacao, boolean vencida, Long diasDeAtraso,
                                   FormaDePagamento forma, String provedor, LocalDate pagoEm, UUID baixaPor,
                                   String baixaPorNome, String observacao, String motivo, Long versao,
                                   Instant criadoEm, String idExterno, String alunoCpf, CobrancaAluno.Tipo tipo,
                                   String descricao, UUID acordoId, String cobrancaAutomatica,
                                   Long valorOriginalCentavos, LocalDate vencimentoOriginal,
                                   AjusteDeCobrancaDtos.Ajuste ajuste, UUID parcialDeId, Long recebidoEmParteCentavos,
                                   CobrancaAluno.Situacao parcialDeSituacao) {

        @Override
        public String toString() {
            return "CobrancaResponse[id=" + id + "]";
        }
    }

    // ---- Baixa em lote ----

    /**
     * Os mesmos dados da baixa manual individual, valendo para todas as cobranças do lote (1 a 100, sem repetir). Sem valor: o
     * servidor decide o de cada cobrança. {@code versao} é a que a tela leu de cada uma.
     */
    public record BaixaEmLoteRequest(
            @NotNull @Size(min = 1, max = BaixaEmLote.MAXIMO_DE_ITENS) List<@NotNull @Valid ItemDoLote> itens,
            @NotNull LocalDate data,
            @NotNull FormaDePagamento forma,
            @Size(max = 300) String observacao,
            UUID contaId) { }

    public record ItemDoLote(@NotNull UUID cobrancaId, @NotNull Long versao) { }

    /** {@code codigo} nulo quando deu certo; senão o código estável da recusa (o mesmo da baixa individual). */
    public record ResultadoDoItem(UUID cobrancaId, boolean ok, String codigo) { }

    public record ResultadoDoLote(List<ResultadoDoItem> resultados) { }

    /**
     * Os totais do filtro inteiro (todas as páginas): cancelada e estornada ficam fora de tudo; {@code pagoCentavos} é só PAGA;
     * {@code emAbertoCentavos} inclui a vencida; {@code vencidoCentavos} é a aberta com vencimento antes de hoje (Brasília).
     */
    public record Totais(long totalCentavos, long pagoCentavos, long emAbertoCentavos, long vencidoCentavos, long alunosInadimplentes) { }

    /**
     * Quantas cobranças há em cada segmento da lista, com os filtros do pedido menos a situação: {@code aReceber} = abertas (a vencer
     * e vencidas); {@code inadimplentes} = só as vencidas (abertas com vencimento antes de hoje, Brasília); {@code pagas} = PAGA;
     * {@code todas} = qualquer situação, canceladas incluídas.
     */
    public record Contagens(long aReceber, long inadimplentes, long pagas, long todas) { }

    public record PaginaCobrancas(List<CobrancaResponse> itens, long total, int pagina, Totais totais, Contagens contagens) { }

    /** Um mês de vencimento ({@code AAAA-MM}) com cobrança no filtro e quantas são. */
    public record MesComCobrancas(String mes, long quantidade) { }

    // ---- Cobrança avulsa ----

    /**
     * Sem validação de Bean Validation de propósito: o erro dela carregaria o valor recusado e não traria o código; tudo é
     * conferido em {@link CobrancaAvulsaService}, que responde 422 {@code COBRANCA_AVULSA_INVALIDA} por campo sem repetir o
     * valor. {@code descricao} é texto do treinador: fora do {@code toString}.
     */
    public record CobrancaAvulsaRequest(UUID pedidoId, List<UUID> alunoIds, String descricao, Long valorCentavos,
                                        LocalDate primeiroVencimento, Integer parcelas) {

        @Override
        public String toString() {
            return "CobrancaAvulsaRequest[]";
        }
    }

    /** Contagens do que foi gerado: {@code alunos} e {@code cobrancas} (alunos x parcelas). */
    public record CobrancasAvulsasGeradas(int alunos, int cobrancas) { }

    // ---- Renegociar (D14) ----

    /** Uma original e a versão que a tela viu. Sem Bean Validation: tudo é conferido em {@link RenegociacaoService} (422 por campo). */
    public record ItemDaRenegociacao(UUID cobrancaId, Long versao) { }

    /**
     * O que a prévia confere e calcula: 1 a 100 itens do mesmo aluno, acréscimo e desconto de 0 a {@link #VALOR_MAXIMO}, 1 a 12 parcelas
     * e o primeiro vencimento (faixa PLANEJAMENTO). Sem Bean Validation de propósito: o erro dela carregaria o valor recusado e não traria
     * o código {@code RENEGOCIACAO_INVALIDA}.
     */
    public record PreviaDaRenegociacaoRequest(List<ItemDaRenegociacao> itens, Long acrescimoCentavos, Long descontoCentavos,
                                              Integer parcelas, LocalDate primeiroVencimento) { }

    /**
     * O confirmar: o corpo da prévia mais o {@code pedidoId} (idempotência) e o {@code motivo}, texto do treinador que só a equipe
     * vê: fora do {@code toString}, nunca em log, auditoria, aluno nem provedor.
     */
    public record RenegociarRequest(List<ItemDaRenegociacao> itens, Long acrescimoCentavos, Long descontoCentavos, Integer parcelas,
                                    LocalDate primeiroVencimento, UUID pedidoId, String motivo) {

        PreviaDaRenegociacaoRequest previa() {
            return new PreviaDaRenegociacaoRequest(itens, acrescimoCentavos, descontoCentavos, parcelas, primeiroVencimento);
        }

        @Override
        public String toString() {
            return "RenegociarRequest[]";
        }
    }

    /** Uma parcela como o servidor vai gravar: valor com a sobra dos centavos na última e o vencimento já preso ao fim do mês. */
    public record ParcelaDaPreviaDaRenegociacao(int numero, LocalDate vencimento, long valorCentavos, String descricao) { }

    /** A prévia, toda do servidor: a soma das originais lida no banco, o ajuste, o total (soma + acréscimo − desconto) e as parcelas. */
    public record PreviaDaRenegociacao(UUID alunoId, int quantidadeDeOriginais, long somaDosOriginaisCentavos,
                                       long acrescimoCentavos, long descontoCentavos, long totalCentavos,
                                       List<ParcelaDaPreviaDaRenegociacao> parcelas) { }

    /** 201 (200 na repetição do mesmo pedido): só contagens e o total gravado. */
    public record RenegociacaoResponse(UUID acordoId, int renegociadas, int parcelas, long totalCentavos) { }

    /** O motivo (obrigatório, até 300 depois do strip) vai às parcelas canceladas; texto do treinador, fora do {@code toString}. */
    public record DesfazerAcordoRequest(String motivo) {

        @Override
        public String toString() {
            return "DesfazerAcordoRequest[]";
        }
    }

    /** {@code reabertas} = originais que voltaram a ABERTA; {@code canceladas} = parcelas abertas que este desfazer cancelou. */
    public record AcordoDesfeito(UUID acordoId, int reabertas, int canceladas) { }

    // ---- Lote: cancelar, link e exportar as selecionadas ----

    public static final int MAXIMO_DO_LOTE = 100;

    /** {@code motivo} opcional (até 300): vale para todos os itens. */
    public record CancelarEmLoteRequest(
            @NotNull @Size(min = 1, max = MAXIMO_DO_LOTE) List<@NotNull @Valid ItemDoLote> itens,
            @Size(max = 300) String motivo) { }

    public record LinkEmLoteRequest(@NotNull @Size(min = 1, max = MAXIMO_DO_LOTE) List<@NotNull UUID> cobrancaIds) { }

    /** {@code url} só no item que deu certo (nunca vai a log). */
    public record ResultadoDoLink(UUID cobrancaId, boolean ok, String codigo, String url) {

        @Override
        public String toString() {
            return "ResultadoDoLink[cobrancaId=" + cobrancaId + ", ok=" + ok + "]";
        }
    }

    public record ResultadoDoLoteDeLinks(List<ResultadoDoLink> resultados) { }

    public record SelecionadasRequest(@NotNull @Size(min = 1, max = MAXIMO_DO_LOTE) List<@NotNull UUID> cobrancaIds) { }

    // ---- Lançamentos avulsos ----

    /**
     * {@code pedidoId}: o mesmo de novo devolve o que já foi gravado (outro conteúdo, 409); sem ele (app instalado), grava
     * sempre. {@code situacao} nula: ao criar, pago (saída com data futura, a pagar); ao editar, a que já tem, e conta, para
     * quem, forma e observação omitidos ficam como estão. {@code categoria} em texto vira a categoria cadastrada,
     * quando não vem {@code categoriaId}. {@code data}: quando saiu ou entrou; a pagar, o vencimento. {@code repeticao} e
     * {@code parcelas} só valem ao criar; {@code escopo}, ao editar um item que se repete (nulo = só este).
     */
    public record LancamentoRequest(
            @NotNull LocalDate data,
            @NotBlank @Size(max = 120) String descricao,
            @NotNull @Positive @Max(VALOR_MAXIMO) Long valorCentavos,
            @NotNull TipoDeLancamento tipo,
            @Size(max = 60) String categoria,
            Long versao,
            UUID pedidoId,
            UUID categoriaId,
            UUID contaId,
            SituacaoDeLancamento situacao,
            Repeticao repeticao,
            Integer parcelas,
            EscopoDoLancamento escopo,
            @Size(max = 120) String paraQuem,
            FormaDePagamento forma,
            @Size(max = 300) String observacao) {

        /** Descrição, fornecedor e observação nunca vão a log. */
        @Override
        public String toString() {
            return "LancamentoRequest[tipo=" + tipo + ", pedidoId=" + pedidoId + "]";
        }
    }

    /** {@code repeticao}, {@code parcela} e {@code parcelas} nulos quando o lançamento não se repete. */
    public record LancamentoResponse(UUID id, LocalDate data, String descricao, long valorCentavos, TipoDeLancamento tipo,
                                     String categoria, Instant criadoEm, Long versao, UUID categoriaId, UUID contaId,
                                     SituacaoDeLancamento situacao, LocalDate vencimento, String paraQuem, FormaDePagamento forma,
                                     String observacao, boolean temComprovante, Repeticao repeticao, Integer parcela,
                                     Integer parcelas) {

        @Override
        public String toString() {
            return "LancamentoResponse[id=" + id + "]";
        }
    }

    public record PaginaLancamentos(List<LancamentoResponse> itens, long total, int pagina) { }

    // ---- Números e painel ----

    /** 0 = o mês já ocorreu (até o corrente) e não teve pagamento registrado; {@code null} = sem dado. */
    public record MesRecebido(String mes, boolean parcial, Long recebidoCentavos) { }

    /**
     * Números do financeiro. {@code previstoCentavos}: abertas com vencimento de hoje em diante. {@code inadimplencia}:
     * entre as cobranças não canceladas que já venceram dentro da janela, a fração (0 a 100, uma casa) das que seguem
     * abertas, contada por cobrança. {@code receitaRecorrenteMensalCentavos}: contratações ativas, sem parcela única,
     * valor dividido pelos meses da periodicidade. {@code historicoFinanceiroParcial}: só informativo (a consultoria teve
     * parte do histórico removida numa limpeza); não altera valor nem declara período completo.
     */
    public record Numeros(List<MesRecebido> meses, Long previstoCentavos, BigDecimal inadimplenciaPercentual,
                          Long receitaRecorrenteMensalCentavos, boolean historicoFinanceiroParcial) { }

    public record Periodo(LocalDate de, LocalDate ate) { }

    public record ValorEQuantidade(Long valorCentavos, long cobrancas) { }

    /**
     * {@code vencidas}: ABERTA com vencimento antes de hoje, sem recorte de período (a mesma conta de
     * {@code GET /financeiro/inadimplentes/por-aluno}; nunca nula). {@code venceuNoPeriodo}: as mesmas, só com vencimento no
     * período (valor nulo quando nada do período pode ter vencido). {@code emAtraso}: o mesmo valor do {@code venceuNoPeriodo},
     * com o nome antigo.
     */
    public record Cartoes(Long recebidoCentavos, Long aReceberCentavos, ValorEQuantidade vencidas,
                          ValorEQuantidade venceuNoPeriodo,
                          // Só para o app já instalado; sair quando não houver mais APK antigo.
                          @Deprecated ValorEQuantidade emAtraso,
                          Long receitaRecorrenteMensalCentavos, Long alunosPagantes, Long valorMedioPorAlunoCentavos) { }

    /**
     * Um mês da série. {@code previstoCentavos} só do mês corrente em diante (0 sem aberta; mês encerrado é nulo); as avulsas
     * são nulas com o filtro "meus"; {@code resultadoCentavos} é nulo se faltar recebido, entradas ou saídas.
     */
    public record MesDoPainel(String mes, boolean parcial, Long recebidoCentavos, Long previstoCentavos,
                              Long entradasAvulsasCentavos, Long saidasAvulsasCentavos, Long resultadoCentavos) { }

    public record Inadimplencia(BigDecimal percentual, Long vencidoCentavos, Long cobradoCentavos) { }

    public record PorForma(FormaDePagamento forma, long cobrancas, long valorCentavos) { }

    public record PorPlano(UUID planoId, String nome, long cobrancas, long valorCentavos) { }

    public record MovimentoDeAlunos(String mes, Long contratacoesNovas, Long contratacoesEncerradas) { }

    public record ProximosRecebimentos(String fonte, ValorEQuantidade em7Dias, ValorEQuantidade em30Dias) { }

    /** Rótulo fixo: não é lucro, só o que foi registrado. Nulo com o filtro "meus" (as avulsas não têm aluno). */
    public record ResultadoDoMes(String rotulo, String mes, Long recebidoCentavos, Long entradasAvulsasCentavos,
                                 Long saidasAvulsasCentavos, Long resultadoCentavos) { }

    /**
     * Só o que tem valor informado, sem estimar: {@code liquidoCentavos} soma o líquido gravado nas cobranças pagas do período,
     * menos a retenção da plataforma (nulo sem nenhum; {@code disponivel} é sempre falso, para o app instalado) e {@code cobrancasSemLiquido} conta as pagas que ficaram de fora. {@code brutoCentavos}: o recebido.
     */
    public record Liquido(boolean disponivel, String motivo, Long brutoCentavos, Long liquidoCentavos, long cobrancasSemLiquido) { }

    /**
     * {@code historicoFinanceiroParcial}: só informativo, não muda nenhum valor nem declara período completo.
     * {@code contratosTerminamNoMes}: contratações ATIVAS cujo término ({@link VigenciaDoPlano}) cai de hoje ao fim do mês corrente,
     * sem as mensais; não depende do período pedido e respeita o "meus".
     */
    public record Painel(Periodo periodo, boolean somenteMeus, Cartoes cartoes, List<MesDoPainel> serie,
                         Inadimplencia inadimplencia, List<PorForma> porForma, List<PorPlano> porPlano,
                         List<MovimentoDeAlunos> movimentoDeAlunos, ProximosRecebimentos proximosRecebimentos,
                         ResultadoDoMes resultadoDoMes, Liquido liquido, boolean historicoFinanceiroParcial,
                         int contratosTerminamNoMes) { }

    /**
     * Um aluno com cobranças vencidas: {@code totalCentavos} e {@code cobrancasEmAberto} contam só as vencidas;
     * {@code cobrancaMaisAntigaId} é a de menor vencimento (desempate por id); {@code ultimoLembreteEm} é o último lembrete
     * ENVIADO dela (nulo se nenhum; só o instante).
     */
    public record InadimplentePorAluno(UUID alunoId, String alunoNome, long totalCentavos, long cobrancasEmAberto,
                                       long maiorAtrasoDias, UUID cobrancaMaisAntigaId, Instant ultimoLembreteEm) { }

    /** {@code total} = alunos; {@code cobrancas} e {@code valorTotalCentavos} = todas as vencidas, não só da página. */
    public record PaginaInadimplentesPorAluno(List<InadimplentePorAluno> itens, long total, long cobrancas,
                                              long valorTotalCentavos, int pagina) { }

    /** Uma cobrança vencida no formato antigo de {@code GET /financeiro/inadimplentes} (só para o app já instalado). */
    public record Inadimplente(UUID cobrancaId, UUID alunoId, String alunoNome, long valorCentavos, LocalDate vencimento,
                               long diasDeAtraso) { }

    /** Formato antigo, uma linha por COBRANÇA: {@code total} = cobranças. Só para o app já instalado; sair quando não houver mais APK antigo. */
    public record PaginaInadimplentes(List<Inadimplente> itens, long total, Long valorTotalCentavos, int pagina) { }

    /**
     * {@code encerraramSemRenovar}: grupo à parte das renovações (nunca somado a elas): parcela única ATIVA cujo término
     * passou há até 30 dias, a mais recente primeiro, até 50 itens; {@code encerraramSemRenovarCount} é o total (pode passar
     * da lista). Pausada ou encerrada à mão não entra. {@code alunoNome} é nome de pessoa: só vai a quem tem
     * {@code FINANCEIRO_LER} (que depende de {@code ALUNO_LER}).
     */
    public record VisaoGeralResponse(
            int renovacoesProximasCount,
            long renovacoesProximasCentavos,
            long projecaoAnualCentavos,
            int encerraramSemRenovarCount,
            List<EncerradoSemRenovar> encerraramSemRenovar) { }

    public record EncerradoSemRenovar(UUID contratacaoId, UUID alunoId, String alunoNome, LocalDate terminoVigencia,
                                      long valorCentavos, boolean renovavel) { }

    // ---- Aluno ----

    /**
     * O que o aluno vê do próprio plano: sem observação interna, motivo nem quem deu a baixa. {@code contratoFechado} (V098) é
     * verdadeiro no contrato com entrada e parcelas ou saldo livre: {@code valorCentavos} é o total e {@code periodicidade} não é
     * a cobrança dele (a tela não a mostra); o aluno nunca vê o saldo.
     */
    public record PlanoDoAluno(UUID contratacaoId, String planoNome, long valorCentavos, PeriodoDoPlano periodicidade,
                               ContratacaoAluno.Situacao situacao, LocalDate proximoVencimento,
                               String linkDePagamento, boolean contratoFechado,
                               // Vigência só com a contratação ativa e fora do mensal (que não tem o que renovar); senão nulos.
                               LocalDate terminoVigencia, Long diasRestantesVigencia, String alertaRenovacao) { }

    /**
     * {@code competencia} é nula na AVULSA, que traz {@code descricao}. {@code cobrancaAutomatica} é {@code KIWIFY} na mensalidade
     * de plano com assinatura pela Kiwify (só com a chave ligada e a credencial configurada; senão nulo): o aluno não a paga por
     * aqui (sem "Pagar", link, Pix nem forma). {@code doContrato} (V098) é verdadeiro na entrada, na parcela e no pagamento do saldo de
     * um contrato fechado (AVULSA ou RENEGOCIACAO ligadas à contratação): a tela não os rotula "Avulsa" nem "Acordo".
     * {@code aceitaLinkProprio}: o link do plano cobra exatamente o valor desta cobrança; falso com parcial, desconto ou valor combinado.
     */
    public record CobrancaDoAluno(UUID id, LocalDate competencia, LocalDate vencimento, long valorCentavos,
                                  CobrancaAluno.Situacao situacao, boolean vencida, FormaDePagamento forma,
                                  LocalDate pagoEm, CobrancaAluno.Tipo tipo, String descricao, String cobrancaAutomatica,
                                  boolean doContrato, boolean aceitaLinkProprio) { }

    /** {@code pagamentoOnline}: o aluno pode pedir o link de pagamento (módulo, InfinitePay e credencial do treinador). A Tag nunca vem. */
    public record FinanceiroDoAluno(PlanoDoAluno plano, List<CobrancaDoAluno> abertas, List<CobrancaDoAluno> historico,
                                    boolean pagamentoOnline, List<FormasDePagamentoDoAluno.Forma> formasDePagamento,
                                    boolean overtrainingPayDisponivel, boolean cpfPagadorCadastrado,
                                    AvisoDePausa avisoDePausa) { }

    /**
     * Aviso prévio da pausa automática por atraso ({@link RegraDaPausaAutomatica#avisoDePausa}): a data da pausa, quantos dias faltam
     * (1 a 3) e o valor da cobrança vencida mais antiga. Nulo = nada a avisar.
     */
    public record AvisoDePausa(LocalDate pausaEm, int diasRestantes, long valorCentavos) { }

    /** O link de pagamento de uma cobrança aberta. */
    public record LinkDePagamento(String url) { }

    // ---- Pagamentos para conferir ----

    /**
     * Um pagamento online confirmado que não se aplicou sozinho. Cobrança, competência, valores e aluno vêm nulos quando a
     * cobrança não existe nesta consultoria. {@code valorPagoCentavos} é o valor que o provedor confirmou (o do link).
     * {@code provedor} é {@code INFINITEPAY} ou {@code KIWIFY} e {@code idExterno} a venda nele (o {@code order_id} da Kiwify, o
     * {@code transaction_nsu} da InfinitePay), para achá-la no painel do provedor; nunca o e-mail do comprador.
     */
    public record ConferenciaDePagamento(UUID id, UUID alunoId, String alunoNome, UUID cobrancaId, LocalDate competencia,
                                         Long valorCobrancaCentavos, Long valorPagoCentavos, String motivo,
                                         Instant recebidoEm, String provedor, String idExterno) { }

    public record Conferencias(List<ConferenciaDePagamento> itens) { }

    // ---- Exportação do aluno (LGPD) ----

    public record ContratacaoExportada(UUID id, String planoNome, PeriodoDoPlano periodicidade, long valorCentavos,
                                       String motivoValor, LocalDate inicio, int diaVencimento,
                                       ContratacaoAluno.Situacao situacao, Instant encerradaEm, Instant criadoEm,
                                       LocalDate minimoAte, ModoDeCobranca modoCobranca, Long valorTotalCentavos,
                                       Long descontoValorCentavos, BigDecimal descontoPercentual, Short descontoQuantidade,
                                       Short descontoRestantes, String descontoMotivo) { }

    public record CobrancaExportada(UUID id, UUID contratacaoId, LocalDate competencia, LocalDate vencimento,
                                    long valorCentavos, CobrancaAluno.Situacao situacao, FormaDePagamento forma,
                                    String provedor, LocalDate pagoEm, String observacao, String motivo,
                                    CobrancaAluno.Tipo tipo, String descricao, UUID acordoId, UUID parcialDeId,
                                    Long recebidoEmParteCentavos) { }

    /** Lembrete de cobrança na exportação: tipo, situação e datas (a linha não guarda endereço nem texto). */
    public record LembreteExportado(UUID cobrancaId, TipoDeLembrete tipo, LembreteDeCobranca.Situacao situacao,
                                    LocalDate dataPrevista, Instant enviadoEm) { }

    /** A escolha do próprio aluno sobre os lembretes de cobrança: {@code desligadoEm} nulo = recebe. */
    public record EscolhaDeLembretesExportada(boolean receber, Instant desligadoEm) { }

    /** Um acordo de renegociação (D14): só ids, datas, contagens e total; o motivo vai no {@code motivo} das cobranças originais. */
    public record AcordoExportado(UUID id, Instant criadoEm, Instant desfeitoEm, int renegociadas, int parcelas, long totalCentavos) { }

    /**
     * {@code responsavelFinanceiro} (D15) é nulo quando o aluno não tem; o CPF dele só sai com {@code ALUNO_SENSIVEL_LER}.
     * {@code acordos} (D14) traz também os desfeitos ({@code desfeitoEm}), de que as originais reabertas já não guardam o id.
     */
    public record FinanceiroExportado(List<ContratacaoExportada> contratacoes, List<CobrancaExportada> cobrancas,
                                      List<LembreteExportado> lembretes, EscolhaDeLembretesExportada escolhaDeLembretes,
                                      ResponsavelFinanceiroDtos.ResponsavelExportado responsavelFinanceiro,
                                      List<AcordoExportado> acordos) { }

    // ---- Lembretes de cobrança por e-mail ----

    /**
     * Configuração dos lembretes. {@code versao} nula só na criação; o intervalo dos dias é conferido no serviço (422
     * {@code LEMBRETES_INVALIDOS} com o campo), não aqui, para a mensagem sair igual à das outras telas do financeiro.
     * Os quatro campos de atraso (V124: aviso ao treinador, 1 a 60 dias, e pausa automática, 3 a 60) são opcionais: o app já
     * instalado não os manda, e ausente mantém o valor gravado da consultoria (ou o padrão, se nunca configurou), em vez de
     * voltar ao padrão: senão o app antigo desligaria em silêncio uma pausa automática já ligada a cada salvar.
     */
    public record LembretesRequest(@NotNull Boolean ligado, @NotNull Integer diasAntes, @NotNull Boolean noDia,
                                   @NotNull Integer diasDepois, Long versao,
                                   Boolean atrasoAvisoLigado, Integer atrasoAvisoDias,
                                   Boolean pausaAutomaticaLigada, Integer pausaAutomaticaDias) { }

    /** {@code emailDisponivel}: o e-mail do app está ligado (sem ele nenhum lembrete sai, mesmo ligado aqui). */
    public record LembretesResponse(boolean ligado, int diasAntes, boolean noDia, int diasDepois, Long versao,
                                    boolean emailDisponivel, boolean atrasoAvisoLigado, int atrasoAvisoDias,
                                    boolean pausaAutomaticaLigada, int pausaAutomaticaDias) { }

    /** Um lembrete da cobrança, para a folha dela. {@code motivo} só no cancelado. */
    public record LembreteResponse(UUID id, TipoDeLembrete tipo, LembreteDeCobranca.Situacao situacao, String motivo,
                                   LocalDate dataPrevista, Instant enviadoEm, Instant atualizadoEm) { }

    /**
     * A mensagem pronta para o treinador mandar à mão pelo WhatsApp (o mesmo texto do e-mail, para hoje). Só na cobrança em
     * aberto (de aluno ativo; de inativo só a vencida ou a de saída); {@code telefone} nulo = o aluno não tem telefone (o app
     * explica e não oferece o botão). Telefone e mensagem nunca vão a log nem {@code toString}. Com responsável financeiro que
     * tem telefone (D15), é o dele (o texto não muda e não leva o nome dele).
     */
    public record WhatsAppDaCobranca(String telefone, String mensagem) {

        @Override
        public String toString() {
            return "WhatsAppDaCobranca[]";
        }
    }

    /**
     * {@code alunoDesligou}: o aluno desligou os lembretes por e-mail só para ele (o job não manda mais). Só informa o
     * treinador: o botão do WhatsApp manual não muda. {@code motivoSemWhatsapp} (código fixo) diz por que {@code whatsapp} veio
     * nulo, para o botão aparecer desabilitado com o porquê; nulo quando há mensagem. {@code paraResponsavel} (D15): o aluno
     * tem responsável financeiro com e-mail e/ou telefone, que recebe no lugar dele o canal que informou (sem nome).
     */
    public record LembretesDaCobranca(List<LembreteResponse> itens, WhatsAppDaCobranca whatsapp, boolean alunoDesligou,
                                      String motivoSemWhatsapp, boolean paraResponsavel) { }

    /** O pedido do aluno para receber ou não os lembretes de cobrança por e-mail; sempre vale para o aluno da sessão. */
    public record LembretesDoAlunoRequest(@NotNull Boolean receber) { }

    public record LembretesDoAlunoResponse(boolean receber) { }
}
