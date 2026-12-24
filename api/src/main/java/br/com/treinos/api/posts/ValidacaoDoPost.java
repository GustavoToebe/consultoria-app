package br.com.treinos.api.posts;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.posts.DocumentoDoPost.Fundo;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.posts.PostDtos.PostRequest;
import br.com.treinos.api.web.ValidacaoException;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** Regras do rascunho: tamanhos, cores e páginas. Texto vazio é válido (rascunho); só o que quebraria a arte é recusado. */
final class ValidacaoDoPost {

    static final int PAGINAS = 10;
    static final int TITULO_DO_POST = 100;
    static final int CAMPO_CURTO = 200;
    static final int LEGENDA = 2200;
    static final int TITULO_DA_PAGINA = 120;
    static final int TEXTO_DA_PAGINA = 500;
    static final int TEXTO_ALTERNATIVO = 500;
    private static final Pattern COR = Pattern.compile("#[0-9A-Fa-f]{6}");

    /** O documento já aparado; {@code documentoJson} é preenchido por quem grava. */
    record Valido(String titulo, String objetivo, String publico, String legenda, DocumentoDoPost documento, String documentoJson) {
        Valido comJson(String json) {
            return new Valido(titulo, objetivo, publico, legenda, documento, json);
        }
    }

    private final List<ApiError.FieldError> erros = new ArrayList<>();

    private ValidacaoDoPost() {
    }

    static Valido validar(PostRequest r) {
        return new ValidacaoDoPost().conferir(r);
    }

    private Valido conferir(PostRequest r) {
        String titulo = texto("titulo", r.titulo(), TITULO_DO_POST);
        if (titulo == null) {
            erro("titulo", "Dê um nome ao post.");
        }
        String objetivo = texto("objetivo", r.objetivo(), CAMPO_CURTO);
        String publico = texto("publico", r.publico(), CAMPO_CURTO);
        String legenda = texto("legenda", r.legenda(), LEGENDA);
        DocumentoDoPost documento = documento(r.documento());
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os campos do post.", "POST_INVALIDO", erros);
        }
        return new Valido(titulo, objetivo, publico, legenda, documento, null);
    }

    private DocumentoDoPost documento(DocumentoDoPost d) {
        if (d == null || d.formato() == null || d.fonte() == null || d.cores() == null || d.paginas() == null) {
            erro("documento", "Informe formato, letra, cores e páginas.");
            return null;
        }
        cor("documento.cores.fundo", d.cores().fundo());
        cor("documento.cores.texto", d.cores().texto());
        cor("documento.cores.destaque", d.cores().destaque());
        if (d.paginas().isEmpty() || d.paginas().size() > PAGINAS) {
            erro("documento.paginas", "O post tem de 1 a " + PAGINAS + " páginas.");
            return null;
        }
        List<Pagina> paginas = new ArrayList<>();
        for (int i = 0; i < d.paginas().size(); i++) {
            String campo = "documento.paginas[" + i + "]";
            Pagina p = d.paginas().get(i);
            if (p == null || p.fundo() == null || p.foco() == null || p.posicao() == null) {
                erro(campo, "Informe fundo, foco e posição da página.");
                continue;
            }
            paginas.add(new Pagina(vazioSeNulo(texto(campo + ".titulo", p.titulo(), TITULO_DA_PAGINA)),
                    vazioSeNulo(texto(campo + ".texto", p.texto(), TEXTO_DA_PAGINA)),
                    vazioSeNulo(texto(campo + ".textoAlternativo", p.textoAlternativo(), TEXTO_ALTERNATIVO)),
                    p.fundo(), p.fundo() == Fundo.IMAGEM ? p.imagemId() : null, p.foco(), p.posicao()));
        }
        return new DocumentoDoPost(d.formato(), d.fonte(), d.cores(), d.comMarca(), List.copyOf(paginas));
    }

    private String texto(String campo, String valor, int maximo) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        String limpo = valor.strip();
        if (limpo.length() > maximo) {
            erro(campo, "Use até " + maximo + " caracteres.");
        }
        // O jsonb e o texto do Postgres não guardam o caractere nulo.
        if (limpo.indexOf('\0') >= 0) {
            erro(campo, "O texto tem um caractere inválido.");
        }
        return limpo;
    }

    private void cor(String campo, String valor) {
        if (valor == null || !COR.matcher(valor).matches()) {
            erro(campo, "Use uma cor no formato #RRGGBB.");
        }
    }

    private void erro(String campo, String mensagem) {
        erros.add(new ApiError.FieldError(campo, mensagem));
    }

    private static String vazioSeNulo(String texto) {
        return texto == null ? "" : texto;
    }
}
