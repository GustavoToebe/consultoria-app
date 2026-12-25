package br.com.treinos.api.agente.fontes;

import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.importacao.assistida.RedatorLgpdImportacao;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Formatos;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.UnaryOperator;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * O que acontece com o texto de uma fonte antes de guardar e antes de ir ao provedor (D3 e D5): CPF, e-mail, telefone, CEP e nome
 * completo de aluno somem; o primeiro nome sozinho fica e é só marcado para conferir ("Clara" x "clara de ovo"); o trecho sobre
 * hormônio ou ergogênico é reconhecido para ficar bloqueado. Também divide o texto em trechos. Sem estado além dos nomes.
 */
public final class LimpezaDaFonte {

    static final int TRECHO_MAXIMO = 4000;
    static final int TITULO_MAXIMO = 200;
    private static final String NOME_OCULTO = "[nome de aluno]";

    /** Um pedaço lido do arquivo (página, parágrafo ou aba). */
    record Parte(Integer pagina, String titulo, String texto) {
        @Override
        public String toString() {
            return "Parte[pagina=" + pagina + "]";
        }
    }

    // faixa de valores ("2000-2500 kcal") e de anos ("2024-2025") não é telefone: o hífen vira travessão antes da redação.
    // Depois de um DDD, "(21) 2023-2045" é telefone, não anos
    private static final Pattern FAIXA = Pattern.compile(
            "\\b(\\d{4}) ?- ?(\\d{4})(?=\\s*(?:kcal|cal\\b|calorias|g\\b|ml\\b|mg\\b|metros|passos))"
                    + "|(?<!(?:\\([1-9]{2}\\)|(?<!\\d)[1-9]{2})[ \\t-]{0,3})\\b((?:19|20)\\d{2})-((?:19|20)\\d{2})\\b",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern TRACO = Pattern.compile("[\\p{Pd}\\x{2212}]");
    private static final Pattern ESPACO = Pattern.compile("\\p{Zs}");
    // e CEP pede hífen ou os 8 dígitos juntos ("10000 300" é número de tabela)
    private static final Pattern CEP = Pattern.compile("\\b\\d{5}-?\\d{3}\\b");
    private static final Pattern CPF_SEPARADO = Pattern.compile("(?<!\\d)\\d{3}[ .]\\d{3}[ .]\\d{3}[ .-]?\\d{2}(?!\\d)");
    // nas fontes há tabela de números ("2100 2300"): telefone pede DDD, hífen ou o 9 inicial e não atravessa linha
    private static final Pattern TELEFONE = Pattern.compile("(?<!\\d)(?:\\+?55[ \\t]?)?(?:"
            + "(?:\\(0?[1-9]{2}\\)|[1-9]{2})[ \\t-]{0,3}(?:9[ \\t]?\\d{4}|[2-8]\\d{3})[ \\t-]?\\d{4}"
            + "|9\\d{4}[ \\t]?\\d{4}"
            + "|(?:9[ \\t]?\\d{4}|[2-8]\\d{3})-\\d{4})(?!\\d)");
    private static final Pattern CONTROLE = Pattern.compile("[\\p{Cntrl}&&[^\\n\\t]]");
    private static final Pattern HORMONIO = Pattern.compile("anabolizant|esteroid|\\bhormoni[oa]s?\\b|ergogenic|testosterona|durateston"
            + "|trembolona|nandrolona|deca[- ]?durabolin|oxandrolona|stanozolol|estanozolol|winstrol|dianabol|metandrostenolona|boldenona"
            + "|primobolan|metenolona|masteron|drostanolona|oximetolona|hemogenin|turinabol|halotestin|mesterolona|proviron|cipionato"
            + "|enantato|decanoato|somatropina|\\bhgh\\b|\\bgh\\b|clembuterol|efedrina|\\bsarms?\\b|ostarin|ligandrol|ibutamoren"
            + "|mk[- ]?677|cardarine|gestrinona|\\bdhea\\b|tamoxifeno|clomifeno|anastrozol|letrozol|\\bhcg\\b|\\btpc\\b|pos[- ]ciclo");

    private final List<Pattern> nomesCompletos = new ArrayList<>();
    private final List<String> ancoras = new ArrayList<>();
    private final Map<String, String> primeirosNomes;
    private final List<Pattern> padroesDosPrimeiros = new ArrayList<>();
    private final List<String> nomesDosPrimeiros = new ArrayList<>();

    LimpezaDaFonte(Collection<String> nomesDeAlunos) {
        primeirosNomes = new java.util.TreeMap<>();
        for (String nome : nomesDeAlunos) {
            if (nome == null) continue;
            List<String> partes = Arrays.stream(base(nome).split("[^\\p{L}\\p{N}]+")).filter(p -> !p.isEmpty()).toList();
            if (partes.isEmpty()) continue;
            List<String> semPreposicao = partes.stream().filter(p -> !Set.of("de", "da", "do", "dos", "das", "e").contains(p)).toList();
            if (semPreposicao.size() >= 2) {
                nomeCompleto(partes);
                // "Maria da Silva Souza" também aparece como "Maria Souza"
                nomeCompleto(List.of(semPreposicao.getFirst(), semPreposicao.getLast()));
            }
            String primeiro = partes.getFirst();
            if (primeiro.length() > 2 && !MemoriaDoAgente.NAO_SAO_NOME.contains(Buscas.semAcento(primeiro))) {
                primeirosNomes.putIfAbsent(primeiro, nome.strip().split("\\s+")[0]);
            }
        }
        primeirosNomes.forEach((chave, nome) -> {
            padroesDosPrimeiros.add(palavra(Pattern.quote(chave)));
            nomesDosPrimeiros.add(nome);
        });
    }

    private void nomeCompleto(List<String> partes) {
        nomesCompletos.add(palavra(partes.stream().map(Pattern::quote).collect(Collectors.joining("[\\s._-]+"))));
        ancoras.add(partes.getFirst());
    }

    private static Pattern palavra(String miolo) {
        return Pattern.compile("(?<![\\p{L}\\p{N}])(?:" + miolo + ")(?![\\p{L}\\p{N}])");
    }

    /** Tira só o nome completo desta pessoa de um texto já limpo (anonimização do aluno). */
    public static UnaryOperator<String> semONome(String nome) {
        LimpezaDaFonte limpeza = new LimpezaDaFonte(List.of(nome));
        return texto -> texto == null ? null : limpeza.tirarNomes(texto, new HashMap<>());
    }

    /** O texto limpo; o que saiu é somado em {@code ocultado} (só a quantidade por tipo, nunca o valor). */
    String limpar(String bruto, Map<String, Integer> ocultado) {
        if (bruto == null) return "";
        String texto = Normalizer.normalize(bruto, Normalizer.Form.NFC).replace("\r\n", "\n").replace('\r', '\n');
        texto = ESPACO.matcher(TRACO.matcher(texto).replaceAll("-")).replaceAll(" ");
        texto = CONTROLE.matcher(texto).replaceAll(" ");
        texto = FAIXA.matcher(texto).replaceAll(m -> m.group(1) != null ? m.group(1) + "–" + m.group(2) : m.group(3) + "–" + m.group(4));
        // separado por espaço, só com os verificadores certos: "150 200 180 50" de uma tabela fica
        int[] separados = {0};
        texto = CPF_SEPARADO.matcher(texto).replaceAll(m -> {
            if (!Formatos.cpfValido(m.group().replaceAll("\\D", ""))) return m.group();
            separados[0]++;
            return "[CPF_EXTRAIDO]";
        });
        var redigido = RedatorLgpdImportacao.redigir(texto, TELEFONE, CEP);
        somar(ocultado, "CPF", separados[0] + redigido.cpfs().size());
        somar(ocultado, "EMAIL", redigido.emails().size());
        somar(ocultado, "TELEFONE", redigido.telefones().size());
        somar(ocultado, "CEP", redigido.ceps().size());
        return tirarNomes(redigido.textoRedigido(), ocultado).strip();
    }

    private String tirarNomes(String texto, Map<String, Integer> ocultado) {
        String semAcento = base(texto);
        // marca os caracteres dos nomes achados (o texto sem acento tem o mesmo tamanho), depois troca de uma vez
        boolean[] some = new boolean[texto.length()];
        boolean achou = false;
        for (int i = 0; i < nomesCompletos.size(); i++) {
            if (!semAcento.contains(ancoras.get(i))) continue;
            var m = nomesCompletos.get(i).matcher(semAcento);
            while (m.find()) {
                Arrays.fill(some, m.start(), m.end(), true);
                achou = true;
            }
        }
        if (!achou) return texto;
        StringBuilder sb = new StringBuilder();
        int total = 0;
        for (int i = 0; i < texto.length(); i++) {
            if (!some[i]) {
                sb.append(texto.charAt(i));
            } else if (i == 0 || !some[i - 1]) {
                sb.append(NOME_OCULTO);
                total++;
            }
        }
        somar(ocultado, "NOME_DE_ALUNO", total);
        return sb.toString();
    }

    /** Primeiros nomes de aluno que ficaram no texto, para a pessoa conferir. */
    void marcarPrimeirosNomes(String texto, Set<String> aConferir) {
        String semAcento = base(texto);
        for (int i = 0; i < padroesDosPrimeiros.size(); i++) {
            if (padroesDosPrimeiros.get(i).matcher(semAcento).find()) aConferir.add(nomesDosPrimeiros.get(i));
        }
    }

    private static void somar(Map<String, Integer> ocultado, String tipo, int quantos) {
        if (quantos > 0) ocultado.merge(tipo, quantos, Integer::sum);
    }

    /** Sem acento e minúsculo, caractere a caractere: as posições continuam as do texto. */
    private static String base(String s) {
        char[] c = s.toCharArray();
        for (int i = 0; i < c.length; i++) {
            if (c[i] > 127 && !Character.isSurrogate(c[i])) c[i] = Normalizer.normalize(String.valueOf(c[i]), Normalizer.Form.NFD).charAt(0);
            c[i] = Character.toLowerCase(c[i]);
        }
        return new String(c);
    }

    /** {@code semAcento}: texto já sem acento e minúsculo ({@link Buscas#semAcento}). */
    public static boolean sobreHormonio(String semAcento) {
        return HORMONIO.matcher(semAcento).find();
    }

    /**
     * Trechos de até {@value #TRECHO_MAXIMO} caracteres. Página e aba ficam separadas; parágrafos ({@code juntar}) são reunidos,
     * e uma linha curta com cara de título começa outro trecho quando o atual já tem corpo.
     */
    static List<Parte> dividir(List<Parte> partes, boolean juntar) {
        List<Parte> trechos = new ArrayList<>();
        StringBuilder atual = new StringBuilder();
        String titulo = null;
        for (Parte p : partes) {
            if (p.texto().isBlank()) continue;
            if (!juntar) {
                String t = p.titulo() != null ? p.titulo() : primeiraLinha(p.texto());
                cortar(trechos, p.pagina(), t, p.texto());
                continue;
            }
            for (String paragrafo : p.texto().split("\\n\\s*\\n")) {
                String linha = paragrafo.strip();
                if (linha.isEmpty()) continue;
                boolean cabecalho = pareceTitulo(linha);
                if (atual.length() > 0 && ((cabecalho && atual.length() >= 600) ||atual.length() + linha.length() + 1 > TRECHO_MAXIMO)) {
                    cortar(trechos, null, titulo, atual.toString());
                    atual.setLength(0);
                    titulo = null;
                }
                if (cabecalho && atual.length() == 0) titulo = linha;
                atual.append(atual.length() == 0 ? "" : "\n").append(linha);
            }
        }
        if (atual.length() > 0) cortar(trechos, null, titulo, atual.toString());
        return trechos;
    }

    private static String primeiraLinha(String texto) {
        String linha = texto.strip().lines().findFirst().orElse("").strip();
        return pareceTitulo(linha) ? linha : null;
    }

    private static boolean pareceTitulo(String linha) {
        return !linha.isEmpty() && linha.length() <= 60 && linha.indexOf('\n') < 0 && !linha.matches(".*[\\d|.,;!?].*")
                && Character.isLetter(linha.charAt(0));
    }

    private static void cortar(List<Parte> destino, Integer pagina, String titulo, String texto) {
        String t = titulo == null || titulo.length() <= TITULO_MAXIMO ? titulo : titulo.substring(0, TITULO_MAXIMO);
        String resto = texto.strip();
        while (resto.length() > TRECHO_MAXIMO) {
            int em = resto.lastIndexOf('\n', TRECHO_MAXIMO);
            if (em < TRECHO_MAXIMO / 2) em = resto.lastIndexOf(' ', TRECHO_MAXIMO);
            if (em < TRECHO_MAXIMO / 2) em = TRECHO_MAXIMO;
            destino.add(new Parte(pagina, t, resto.substring(0, em).strip()));
            resto = resto.substring(em).strip();
        }
        if (!resto.isEmpty()) destino.add(new Parte(pagina, t, resto));
    }
}
