package br.com.treinos.api.listadeespera;

import br.com.plataforma.comum.auth.EnviadorDeEmail;

/**
 * E-mail para quem acabou de entrar na lista de espera: confirma a inscrição e, com o link configurado, traz o botão do grupo de
 * avisos no WhatsApp. Sai pelo remetente configurado do app; as respostas vão para o contato, que é por onde se sai da lista.
 * HTML de e-mail (tabelas, estilos inline, sem imagem externa: o logo são as três barras da marca em células) mais texto puro.
 * A moldura visual é pública: as boas-vindas ao cliente usam a mesma.
 */
public final class ConfirmacaoDaListaDeEspera {

    static final String ASSUNTO = "Você está na lista do Overtraining";
    public static final String CONTATO = "contato@overtraining.app";
    static final String BOTAO = "Entrar na comunidade no WhatsApp";
    static final String GRUPO = "É o nosso grupo de avisos: só a equipe manda mensagens, e você pode sair quando quiser.";

    private static final String ABERTURA = "Avisamos por e-mail assim que o cadastro de treinador abrir.";
    private static final String SAIR = "Para sair da lista, responda este e-mail ou escreva para " + CONTATO + ".";
    // Cores da landing (site/lp/css/site.css): fundo, cartão, linha, texto, texto secundário e o vermelho da marca.
    private static final String FUNDO = "#070707";
    private static final String CARTAO = "#0F0F0F";
    private static final String LINHA = "#22221F";
    public static final String TEXTO = "#F3F2EE";
    public static final String TEXTO_2 = "#A8A69F";
    private static final String VERMELHO = "#F2050B";
    private static final String FONTE = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

    private ConfirmacaoDaListaDeEspera() { }

    /** {@code comunidadeUrl} vazio = sem o botão e sem a linha do grupo. */
    static EnviadorDeEmail.Mensagem mensagem(String para, String nome, String comunidadeUrl) {
        String saudacao = saudacao(nome);
        boolean comLink = comunidadeUrl != null && !comunidadeUrl.isEmpty();
        StringBuilder texto = new StringBuilder(saudacao).append("\n\n").append(ABERTURA).append("\n\n");
        if (comLink) {
            texto.append(BOTAO).append(": ").append(comunidadeUrl).append('\n').append(GRUPO).append("\n\n");
        }
        texto.append("--\nOvertraining · ").append(CONTATO).append('\n').append(SAIR).append('\n');
        // O destinatário pediu este e-mail; responder vai para o contato, não para o remetente de acesso do app.
        return new EnviadorDeEmail.Mensagem(para, ASSUNTO, texto.toString(), html(saudacao, comLink ? comunidadeUrl : null),
                null, CONTATO, null);
    }

    /**
     * "Oi, {primeiro nome}!": o primeiro pedaço do nome informado. O endereço não é confirmado e o nome é livre, então algo que
     * pareça link ou endereço (ou comprido demais) vira só "Oi!", para o e-mail não carregar texto clicável de terceiros.
     */
    public static String saudacao(String nome) {
        String primeiro = nome == null ? "" : nome.strip().split("\\s+", 2)[0];
        if (primeiro.isEmpty() || primeiro.length() > 30 || primeiro.chars().anyMatch(c -> ".:/@".indexOf(c) >= 0)) {
            return "Oi!";
        }
        return "Oi, " + primeiro + "!";
    }

    private static String html(String saudacao, String link) {
        String miolo = paragrafo(ABERTURA, TEXTO, 18, link == null ? 0 : 28)
                + (link == null ? "" : botao(link, BOTAO) + paragrafo(GRUPO, TEXTO_2, 16, 0));
        return moldura(ASSUNTO, saudacao, miolo, SAIR);
    }

    /** Fundo escuro, logo, cartão com o título e o miolo, e o rodapé com o contato e o aviso. */
    public static String moldura(String assunto, String titulo, String miolo, String aviso) {
        StringBuilder h = new StringBuilder(4096)
                .append("<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">")
                .append("<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">")
                .append("<meta name=\"color-scheme\" content=\"dark\"><meta name=\"supported-color-schemes\" content=\"dark\">")
                .append("<title>").append(assunto).append("</title></head>")
                .append("<body style=\"margin:0;padding:0;background:").append(FUNDO).append(";color:").append(TEXTO).append(';').append(FONTE)
                .append("\"><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" bgcolor=\"").append(FUNDO)
                .append("\" style=\"background:").append(FUNDO).append("\"><tr><td align=\"center\" style=\"padding:32px 16px\">")
                .append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"max-width:560px\">");
        logo(h);
        h.append("<tr><td bgcolor=\"").append(CARTAO).append("\" style=\"background:").append(CARTAO).append(";border:1px solid ").append(LINHA)
                .append(";border-radius:16px;padding:32px 28px\">")
                .append("<h1 style=\"margin:0 0 16px;font-size:28px;line-height:1.2;font-weight:700;color:").append(TEXTO).append("\">")
                .append(escapar(titulo)).append("</h1>")
                .append(miolo);
        h.append("</td></tr><tr><td style=\"padding:24px 4px 0;font-size:14px;line-height:1.5;color:").append(TEXTO_2).append("\">")
                .append("<p style=\"margin:0 0 8px\">Overtraining · <a href=\"mailto:").append(CONTATO).append("\" style=\"color:")
                .append(TEXTO).append(";text-decoration:underline\">").append(CONTATO).append("</a></p>")
                .append("<p style=\"margin:0\">").append(escapar(aviso)).append("</p>")
                .append("</td></tr></table></td></tr></table></body></html>");
        return h.toString();
    }

    public static String botao(String link, String rotulo) {
        return "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"margin:0 0 16px\"><tr>"
                + "<td align=\"center\" bgcolor=\"" + VERMELHO + "\" style=\"background:" + VERMELHO + ";border-radius:14px\"><a href=\""
                + escapar(link) + "\" target=\"_blank\" rel=\"noopener\" style=\"display:inline-block;padding:18px 28px;font-size:20px;"
                + "line-height:1.2;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:14px;background:" + VERMELHO + ';' + FONTE
                + "\">" + rotulo + "</a></td></tr></table>";
    }

    /** As três barras vermelhas do ícone da marca (site/lp/icones/favicon.svg) desenhadas em células, ao lado do nome. */
    private static void logo(StringBuilder h) {
        h.append("<tr><td style=\"padding:0 4px 20px\"><table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr>")
                .append("<td valign=\"middle\" style=\"padding-right:12px\"><table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">");
        for (int i = 0; i < 3; i++) {
            h.append("<tr><td bgcolor=\"").append(VERMELHO).append("\" width=\"28\" height=\"7\" style=\"width:28px;height:7px;line-height:7px;")
                    .append("font-size:0;background:").append(VERMELHO).append(";border-radius:2px\">&nbsp;</td></tr>");
            if (i < 2) {
                h.append("<tr><td height=\"5\" style=\"height:5px;line-height:5px;font-size:0\">&nbsp;</td></tr>");
            }
        }
        h.append("</table></td><td valign=\"middle\" style=\"font-size:22px;font-weight:700;letter-spacing:-0.02em;color:").append(TEXTO)
                .append("\">Overtraining</td></tr></table></td></tr>");
    }

    public static String paragrafo(String texto, String cor, int tamanho, int margem) {
        return "<p style=\"margin:0 0 " + margem + "px;font-size:" + tamanho + "px;line-height:1.5;color:" + cor + "\">" + escapar(texto) + "</p>";
    }

    private static String escapar(String valor) {
        return valor.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }
}
