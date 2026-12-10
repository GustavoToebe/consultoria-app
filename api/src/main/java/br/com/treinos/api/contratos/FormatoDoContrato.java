package br.com.treinos.api.contratos;

/**
 * HTML ou texto simples, decidido pelo texto do MODELO (nunca pelo preenchido: um nome como "Ana &lt;b&gt;" num modelo de texto
 * simples faria o preenchido parecer HTML). O preenchimento escapa os valores no HTML; a prévia do app desenha por este campo.
 */
public enum FormatoDoContrato {
    HTML,
    TEXTO;

    static FormatoDoContrato doModelo(String textoDoModelo) {
        return SanitizadorHtmlContrato.pareceHtml(textoDoModelo) ? HTML : TEXTO;
    }
}
