package br.com.treinos.api.posts;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.posts.DocumentoDoPost.Autor;
import br.com.treinos.api.posts.DocumentoDoPost.Coluna;
import br.com.treinos.api.posts.DocumentoDoPost.Fundo;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.posts.DocumentoDoPost.TipoDePagina;
import br.com.treinos.api.posts.PostDtos.PostRequest;
import br.com.treinos.api.web.ValidacaoException;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

/** Regras do rascunho: tamanhos, cores e páginas. Texto vazio é válido (rascunho); só o que quebraria a arte é recusado. */
final class ValidacaoDoPost {

    static final int PAGINAS = 10;
    static final int TITULO_DO_POST = 100;
    static final int CAMPO_CURTO = 200;
    static final int LEGENDA = 2200;
    static final int TITULO_DA_PAGINA = 120;
    static final int TEXTO_DA_PAGINA = 500;
    static final int TEXTO_ALTERNATIVO = 500;
    static final int ITENS_DA_LISTA = 6;
    static final int ITEM_DA_LISTA = 80;
    /** O que se guarda, em qualquer tipo: o balão de Feedbacks é mais comprido, e trocar o tipo da página não pode perdê-lo. */
    static final int ITEM_GUARDADO = 280;
    static final int ITENS_DA_COLUNA = 4;
    static final int ITEM_DA_COLUNA = 60;
    static final int TITULO_DA_COLUNA = 30;
    static final int HASHTAGS = 5;
    static final int HASHTAG = 50;
    static final int NOME_DO_AUTOR = 40;
    static final int ARROBA = 30;
    private static final Pattern COR = Pattern.compile("#[0-9A-Fa-f]{6}");
    private static final Pattern DE_HASHTAG = Pattern.compile("[\\p{L}\\p{M}\\p{N}_]+");
    private static final Pattern DE_ARROBA = Pattern.compile("[A-Za-z0-9._]+");

    /** O documento já aparado; {@code documentoJson} é preenchido por quem grava. */
    record Valido(String titulo, String objetivo, String publico, String legenda, DocumentoDoPost documento, String documentoJson) {
        Valido comJson(String json) {
            return new Valido(titulo, objetivo, publico, legenda, documento, json);
        }
    }

    private final List<ApiError.FieldError> erros = new ArrayList<>();
    private final List<Pagina> comOrigem;
    /** De quem é cada texto de aluno que o post já guarda; dois alunos podem ter escrito o mesmo. */
    private final Map<String, Set<UUID>> donosSalvos = new HashMap<>();

    private ValidacaoDoPost(List<Pagina> salvas) {
        this.comOrigem = salvas.stream().filter(p -> !p.origens().isEmpty()).toList();
        for (Pagina p : comOrigem) {
            for (int i = 0; p.origensDosItens().size() == p.itens().size() && i < p.itens().size(); i++) {
                if (p.origensDosItens().get(i) != null) {
                    donosSalvos.computeIfAbsent(p.itens().get(i), t -> new LinkedHashSet<>()).add(p.origensDosItens().get(i));
                }
            }
        }
    }

    static Valido validar(PostRequest r) {
        return validar(r, List.of());
    }

    /** {@code salvas}: as páginas que o post tem hoje, de onde o texto de aluno que volta igual herda a origem. */
    static Valido validar(PostRequest r, List<Pagina> salvas) {
        return new ValidacaoDoPost(salvas).conferir(r);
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
            Pagina limpa = new Pagina(p.tipo(), vazioSeNulo(texto(campo + ".titulo", p.titulo(), TITULO_DA_PAGINA)),
                    vazioSeNulo(texto(campo + ".texto", p.texto(), TEXTO_DA_PAGINA)),
                    itens(campo + ".itens", p.itens(), ITENS_DA_LISTA, ITEM_GUARDADO), colunas(campo + ".colunas", p.colunas()),
                    vazioSeNulo(texto(campo + ".textoAlternativo", p.textoAlternativo(), TEXTO_ALTERNATIVO)),
                    p.fundo(), p.fundo() == Fundo.IMAGEM ? p.imagemId() : null, p.foco(), p.posicao(), p.origens(),
                    donos(p.itens(), p.origensDosItens()));
            paginas.add(new Pagina(limpa.tipo(), limpa.titulo(), limpa.texto(), limpa.itens(), limpa.colunas(),
                    limpa.textoAlternativo(), limpa.fundo(), limpa.imagemId(), limpa.foco(), limpa.posicao(),
                    origens(campo + ".origens", Stream.of(limpa.origens().stream(), herdadas(limpa), limpa.origensDosItens().stream())
                            .flatMap(o -> o).toList()), limpa.origensDosItens()));
        }
        return new DocumentoDoPost(d.estilo(), d.formato(), d.fonte(), d.cores(), d.comMarca(), d.tamanhoDaMarca(), autor(d.autor()),
                hashtags(d.hashtags()), List.copyOf(paginas));
    }

    /**
     * O dono de cada item que fica (o em branco sai com o dele). Texto salvo com dono continua dele, diga o app o que disser.
     * Lista que não bate com a dos itens não vale: sem saber de quem é cada um.
     */
    private List<UUID> donos(List<String> itens, List<UUID> enviados) {
        if (enviados.size() != itens.size()) {
            return List.of();
        }
        return IntStream.range(0, itens.size()).filter(i -> itens.get(i) != null && !itens.get(i).isBlank())
                .mapToObj(i -> dono(itens.get(i).strip(), enviados.get(i))).toList();
    }

    private UUID dono(String texto, UUID enviado) {
        Set<UUID> salvos = donosSalvos.get(texto);
        return salvos == null || salvos.contains(enviado) ? enviado : salvos.iterator().next();
    }

    /**
     * O texto de uma página salva com origem que reaparece igual, em qualquer campo ou página, leva a origem junto: mandar sem
     * {@code origens} não o libera. Não provam o que se repete de página em página e passaria a origem de uma para outra: o título
     * salvo de página {@code FEEDBACKS} (ou o "Feedbacks" que o app põe) e o título de coluna salvo.
     */
    private Stream<UUID> herdadas(Pagina nova) {
        Set<String> escritos = Stream.concat(Stream.concat(Stream.of(nova.titulo()), nova.colunas().stream().map(Coluna::titulo)),
                corpo(nova)).collect(Collectors.toSet());
        return comOrigem.stream().filter(salva -> provas(salva).anyMatch(t -> !t.isEmpty() && escritos.contains(t)))
                .flatMap(salva -> salva.origens().stream());
    }

    private static Stream<String> provas(Pagina salva) {
        boolean proprio = salva.tipo() != TipoDePagina.FEEDBACKS && !"Feedbacks".equals(salva.titulo());
        return proprio ? Stream.concat(Stream.of(salva.titulo()), corpo(salva)) : corpo(salva);
    }

    /** Os textos da página, fora os títulos. */
    private static Stream<String> corpo(Pagina p) {
        return Stream.of(Stream.of(p.texto(), p.textoAlternativo()), p.itens().stream(),
                p.colunas().stream().flatMap(c -> c.itens().stream())).flatMap(t -> t);
    }

    private List<UUID> origens(String campo, List<UUID> origens) {
        List<UUID> limpas = origens.stream().filter(Objects::nonNull).distinct().toList();
        if (limpas.size() > ITENS_DA_LISTA) {
            erro(campo, "Junte até " + ITENS_DA_LISTA + " atualizações por página.");
        }
        return limpas;
    }

    /** Item em branco sai. */
    private List<String> itens(String campo, List<String> itens, int quantos, int maximo) {
        List<String> limpos = new ArrayList<>();
        for (int i = 0; i < itens.size(); i++) {
            String item = texto(campo + "[" + i + "]", itens.get(i), maximo);
            if (item != null) {
                limpos.add(item);
            }
        }
        if (limpos.size() > quantos) {
            erro(campo, "Use até " + quantos + " itens.");
        }
        return List.copyOf(limpos);
    }

    private List<Coluna> colunas(String campo, List<Coluna> colunas) {
        if (!colunas.isEmpty() && (colunas.size() != 2 || colunas.contains(null))) {
            erro(campo, "Informe as duas colunas.");
            return List.of();
        }
        List<Coluna> limpas = new ArrayList<>();
        for (int i = 0; i < colunas.size(); i++) {
            Coluna c = colunas.get(i);
            String da = campo + "[" + i + "]";
            limpas.add(new Coluna(vazioSeNulo(texto(da + ".titulo", c.titulo(), TITULO_DA_COLUNA)),
                    itens(da + ".itens", c.itens() == null ? List.of() : c.itens(), ITENS_DA_COLUNA, ITEM_DA_COLUNA)));
        }
        return List.copyOf(limpas);
    }

    private Autor autor(Autor a) {
        String nome = texto("documento.autor.nome", a.nome(), NOME_DO_AUTOR);
        String arroba = semPrefixo("documento.autor.arroba", a.arroba(), "@", ARROBA, DE_ARROBA,
                "Use só letras, números, ponto e sublinhado.");
        return new Autor(vazioSeNulo(nome), arroba, a.imagemId());
    }

    private List<String> hashtags(List<String> hashtags) {
        List<String> limpas = new ArrayList<>();
        for (int i = 0; i < hashtags.size(); i++) {
            String tag = semPrefixo("documento.hashtags[" + i + "]", hashtags.get(i), "#", HASHTAG, DE_HASHTAG,
                    "Use uma palavra só, sem espaço nem pontuação.");
            if (!tag.isEmpty()) {
                limpas.add(tag);
            }
        }
        if (limpas.size() > HASHTAGS) {
            erro("documento.hashtags", "Use até " + HASHTAGS + " hashtags.");
        }
        return List.copyOf(limpas);
    }

    /** Guarda sem o "@" ou o "#" que a pessoa digitar. */
    private String semPrefixo(String campo, String valor, String prefixo, int maximo, Pattern formato, String recusa) {
        String limpo = vazioSeNulo(valor).strip();
        if (limpo.startsWith(prefixo)) {
            limpo = limpo.substring(1);
        }
        if (limpo.length() > maximo) {
            erro(campo, "Use até " + maximo + " caracteres.");
        } else if (!limpo.isEmpty() && !formato.matcher(limpo).matches()) {
            erro(campo, recusa);
        }
        return limpo;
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
