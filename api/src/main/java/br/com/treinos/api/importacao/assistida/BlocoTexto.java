package br.com.treinos.api.importacao.assistida;

import java.util.List;

/**
 * Um bloco delimitado de texto extraído de um arquivo ou planilha. {@code grupos} só vem no PDF de formato conhecido
 * ({@link FormatoDoPdf}): um número por linha de {@code conteudo} (0 = fora de grupo; linhas seguidas com o mesmo número
 * estão na mesma borda laranja, única no documento inteiro). Nulo = a borda não foi lida.
 */
public record BlocoTexto(String titulo, String conteudo, String identificadorOrigem, int linhaOuPagina,
                         List<Integer> grupos) {

    public BlocoTexto(String titulo, String conteudo, String identificadorOrigem, int linhaOuPagina) {
        this(titulo, conteudo, identificadorOrigem, linhaOuPagina, null);
    }

    @Override
    public String toString() {
        return "BlocoTexto[titulo=" + titulo + ", origem=" + identificadorOrigem + ", pos=" + linhaOuPagina + "]";
    }
}
