package br.com.treinos.api.posts;

import br.com.treinos.api.posts.DocumentoDoPost.Coluna;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.posts.DocumentoDoPost.TipoDePagina;
import br.com.treinos.api.posts.PostDtos.Alerta;
import br.com.treinos.api.posts.PostDtos.TipoDeAlerta;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * O que conferir num post escrito pela IA antes de baixar: números e afirmações de saúde. Ninguém diz de onde o número veio, então
 * todo número que a IA escreveu (mesmo o que está numa fonte) bloqueia enquanto o campo estiver como ela deixou; o campo que a pessoa editou passa a ser dela. Contagem
 * da própria lista ("3 erros", "1. ...") não é número a conferir.
 * <p>
 * shortcut: só número em algarismos ("setenta por cento" passa) e saúde por lista de palavras; quando a tela mostrar de qual
 * fonte veio cada número, o número com fonte deixa de bloquear.
 */
final class RevisaoDoPost {

    record Campo(Integer pagina, String campo, String valor) {
    }

    private static final Pattern NUMERO = Pattern.compile("\\d+(?:[.,]\\d+)*(?:\\s?%)?");
    /** Numeração no começo do texto: "1. ", "2)", "Erro 3:". */
    private static final Pattern NUMERACAO = Pattern.compile(
            "^(?:#|(?:passo|erro|dica|mito|motivo|sinal|parte|item|etapa)\\s+)?(\\d{1,2})(?=(?:[.):](?:\\s|$))|$)",
            Pattern.CASE_INSENSITIVE);
    /**
     * O que uma lista de post conta. Só com um destes nomes logo depois o número é contagem; "3 cápsulas", "3 estudos" ou "3 ovos"
     * são número a conferir.
     */
    private static final Pattern DA_LISTA = Pattern.compile("^(?:erros?|dicas?|mitos?|motivos?|sina(?:l|is)|passos?|habitos?|"
            + "ite(?:m|ns)|pontos?|razao|razoes|atitudes?|cuidados?|perguntas?|duvidas?|verdades?|ideias?|coisas?|etapas?|licao|"
            + "licoes|maneiras?|formas?|jeitos?|regras?|exemplos?|detalhes?)\\b");
    private static final Pattern SAUDE = Pattern.compile("\\b(?:saude|doenc|lesao|lesoes|dor\\b|dores|emagrec|gordura|metaboli|"
            + "hormon|imunidade|sono\\b|ansiedade|depress|pressao|diabet|colesterol|coracao|inflama|preven|previn|cura\\b|curar|trata|"
            + "queima|hipertrof|massa muscular|calori|proteina|carboidrat|suplement|hidrata|recupera|estresse|postura|articula)\\p{L}*");

    private RevisaoDoPost() {
    }

    /** Os textos que saem na página (os que o tipo desenha) e o texto alternativo, que vai no arquivo de legenda. */
    static List<Campo> campos(Integer pagina, Pagina p) {
        List<Campo> campos = new ArrayList<>();
        campos.add(new Campo(pagina, "titulo", p.titulo()));
        if (p.tipo() == TipoDePagina.LISTA || p.tipo() == TipoDePagina.FEEDBACKS) {
            for (int i = 0; i < p.itens().size(); i++) {
                campos.add(new Campo(pagina, "itens[" + i + "]", p.itens().get(i)));
            }
        } else if (p.tipo() == TipoDePagina.MITO_REALIDADE || p.tipo() == TipoDePagina.COMPARACAO) {
            for (int c = 0; c < p.colunas().size(); c++) {
                Coluna coluna = p.colunas().get(c);
                campos.add(new Campo(pagina, "colunas[" + c + "].titulo", coluna.titulo()));
                for (int i = 0; i < coluna.itens().size(); i++) {
                    campos.add(new Campo(pagina, "colunas[" + c + "].itens[" + i + "]", coluna.itens().get(i)));
                }
            }
        } else {
            campos.add(new Campo(pagina, "texto", p.texto()));
        }
        campos.add(new Campo(pagina, "textoAlternativo", p.textoAlternativo()));
        return campos;
    }

    static List<Alerta> alertas(DocumentoDoPost d, String legenda, Set<String> textosDaIa) {
        Set<Integer> contagens = contagens(d);
        List<Campo> campos = new ArrayList<>();
        for (int i = 0; i < d.paginas().size(); i++) {
            campos.addAll(campos(i, d.paginas().get(i)));
        }
        if (legenda != null) {
            campos.add(new Campo(null, "legenda", legenda));
        }
        for (int i = 0; i < d.hashtags().size(); i++) {
            campos.add(new Campo(null, "hashtags[" + i + "]", d.hashtags().get(i)));
        }
        List<Alerta> alertas = new ArrayList<>();
        for (Campo c : campos) {
            Matcher numeracao = NUMERACAO.matcher(c.valor());
            int numerado = numeracao.find() && Integer.parseInt(numeracao.group(1)) <= 10 ? numeracao.start(1) : -1;
            Matcher numero = NUMERO.matcher(c.valor());
            while (numero.find()) {
                if (numero.start() != numerado && !contagemDaLista(c.valor(), numero.start(), numero.group(), contagens)) {
                    alertas.add(new Alerta(c.pagina(), c.campo(), TipoDeAlerta.NUMERO, numero.group(),
                            textosDaIa.contains(c.valor())));
                }
            }
            Matcher saude = SAUDE.matcher(plano(c.valor()));
            while (saude.find()) {
                alertas.add(new Alerta(c.pagina(), c.campo(), TipoDeAlerta.SAUDE, c.valor().substring(saude.start(), saude.end()),
                        false));
            }
        }
        return alertas;
    }

    /** Quantos itens cada lista ou coluna tem, e quantas páginas há entre a capa e a chamada. */
    private static Set<Integer> contagens(DocumentoDoPost d) {
        Set<Integer> contagens = new HashSet<>();
        int conteudo = 0;
        for (Pagina p : d.paginas()) {
            if (p.tipo() == TipoDePagina.LISTA) {
                contagens.add(p.itens().size());
            }
            p.colunas().forEach(c -> contagens.add(c.itens().size()));
            if (p.tipo() != TipoDePagina.CAPA && p.tipo() != TipoDePagina.CHAMADA_FINAL) {
                conteudo++;
            }
        }
        contagens.add(conteudo);
        contagens.remove(0);
        return contagens;
    }

    /** "3 erros" com três erros no post: inteiro pequeno, igual a uma contagem, seguido do nome do que a lista conta. */
    private static boolean contagemDaLista(String valor, int inicio, String n, Set<Integer> contagens) {
        if (n.length() > 2 || !n.chars().allMatch(Character::isDigit) || !contagens.contains(Integer.parseInt(n))) {
            return false;
        }
        String resto = valor.substring(inicio + n.length());
        if (resto.isEmpty() || !Character.isWhitespace(resto.charAt(0))) {
            return false;
        }
        return DA_LISTA.matcher(plano(resto.strip())).find();
    }

    /** Sem acento e em minúsculas, letra por letra: as posições continuam valendo no texto original. */
    private static String plano(String texto) {
        StringBuilder plano = new StringBuilder(texto.length());
        for (int i = 0; i < texto.length(); i++) {
            plano.append(Character.toLowerCase(Normalizer.normalize(texto.substring(i, i + 1), Normalizer.Form.NFD).charAt(0)));
        }
        return plano.toString();
    }
}
