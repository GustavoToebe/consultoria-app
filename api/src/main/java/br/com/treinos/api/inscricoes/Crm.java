package br.com.treinos.api.inscricoes;

/**
 * Listas fechadas do CRM de interessados (V045). Os nomes são os códigos gravados no banco e trocados com o app
 * ({@code app/src/api/inscricoesTipos.ts}); os rótulos ficam no app.
 */
public final class Crm {

    private Crm() { }

    /** Como a inscrição entrou (V200): pela página do link ou cadastrada à mão pela equipe. Nunca muda. */
    public enum OrigemCadastro { LINK_PUBLICO, MANUAL }

    /** Motivo de perda ou desistência. Nulo nas inscrições antigas ("Não informado"). */
    public enum MotivoEncerramento { PRECO, SEM_RETORNO, MOMENTO, OUTRO_SERVICO, SERVICO_INCOMPATIVEL, OUTRO }

    /** Modalidade negociada na proposta. */
    public enum Modalidade { ONLINE, PRESENCIAL, HIBRIDO }

    /** Periodicidade da proposta (os mesmos códigos do plano comercial do Financeiro). */
    public enum Periodicidade { MENSAL, TRIMESTRAL, SEMESTRAL, ANUAL, PARCELA_UNICA }

    /** O que a pessoa procura (formulário público). */
    public enum Interesse { TREINO, DIETA, TREINO_E_DIETA, NAO_SEI }

    /** Como a pessoa prefere o acompanhamento (formulário público). */
    public enum ModalidadeDesejada { ONLINE, PRESENCIAL, HIBRIDO, NAO_SEI }

    /** Quando a pessoa quer começar (formulário público). */
    public enum PrevisaoInicio { AGORA, ESTE_MES, PROXIMO_MES, SO_DE_PASSAGEM, NAO_SEI }

    /** "Como conheceu a consultoria", respondido no formulário (V057 trouxe YOUTUBE, TIKTOK, INFLUENCIADOR e ALUNO_DO_TIME). */
    public enum OrigemInformada { INDICACAO, INSTAGRAM, GOOGLE, YOUTUBE, TIKTOK, INFLUENCIADOR, ALUNO_DO_TIME, OUTRA }

    /**
     * Origem da equipe: começa pela respondida (ou pelo link) e pode ser corrigida. Tem todos os valores de
     * {@link OrigemInformada} (a inscrição copia pelo nome) e mais CAMPANHA, que só vem do link.
     */
    public enum Origem { INDICACAO, INSTAGRAM, GOOGLE, YOUTUBE, TIKTOK, INFLUENCIADOR, ALUNO_DO_TIME, CAMPANHA, OUTRA }

    /** Tipos de evento do histórico. */
    public enum TipoEvento {
        CRIADA, ETAPA, RESPONSAVEL, PAGAMENTO, ENCERRADA, REABERTA, ACEITA, PROPOSTA, MENSAGEM_PREPARADA,
        RETORNO_MARCADO, RETORNO_ALTERADO, RETORNO_CONCLUIDO, RELACIONADA, RELACAO_DESFEITA, ORIGEM,
        COBRANCA_ONLINE_GERADA, COBRANCA_ONLINE_CANCELADA, PAGAMENTO_ONLINE_CONFIRMADO,
        /**
         * Resultado de um contato: só no detalhe, vindo de {@code inscricao_contato} ({@code de} = canal, {@code para} =
         * resultado). Nunca gravado em {@code inscricao_evento} (o CHECK de lá não o tem).
         */
        CONTATO
    }

    /** Por onde se tentou o contato (V421). */
    public enum CanalDoContato { WHATSAPP, LIGACAO, PRESENCIAL }

    public enum ResultadoDoContato { RESPONDEU, NAO_RESPONDEU }

    /** O que se fez com a mensagem preparada. Nunca "enviada": o app não sabe. */
    public enum AcaoDaMensagem { COPIADA, WHATSAPP_ABERTO }

    /** Origem a partir do parâmetro do link (já validado): os nomes conhecidos; qualquer outro é campanha. */
    static Origem origemDoLink(String link) {
        if (link == null) return null;
        return switch (link) {
            case "instagram", "ig" -> Origem.INSTAGRAM;
            case "youtube", "yt" -> Origem.YOUTUBE;
            case "tiktok", "tt" -> Origem.TIKTOK;
            case "google" -> Origem.GOOGLE;
            case "indicacao" -> Origem.INDICACAO;
            default -> Origem.CAMPANHA;
        };
    }

    /** O parâmetro {@code ?origem=} do link só vale com até 40 de {@code [a-z0-9_-]}; outro valor é ignorado. */
    static String origemLinkValida(String valor) {
        if (valor == null) return null;
        String limpo = valor.trim().toLowerCase(java.util.Locale.ROOT);
        // A da reserva é do servidor: vinda de fora, fugiria do teto diário do link público.
        return limpo.matches("[a-z0-9_-]{1,40}") && !limpo.equals(ORIGEM_DA_RESERVA) ? limpo : null;
    }

    /** {@code origem_link} do interessado criado por uma reserva online. */
    static final String ORIGEM_DA_RESERVA = "reserva-online";

    /** {@code R$ 1.234,56} (texto do histórico da proposta). */
    static String reais(long centavos) {
        long abs = Math.abs(centavos);
        String inteiros = String.format(java.util.Locale.ROOT, "%,d", abs / 100).replace(',', '.');
        return (centavos < 0 ? "-" : "") + "R$ " + inteiros + "," + String.format(java.util.Locale.ROOT, "%02d", abs % 100);
    }
}
