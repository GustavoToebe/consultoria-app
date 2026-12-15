package br.com.treinos.api.importacao.assistida.ia;

import br.com.treinos.api.importacao.completa.CasamentoDeNomes;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Nota de confiança (0 a 1) de que o candidato da biblioteca é o item que o termo do documento quer dizer. A partir de
 * {@link #SEGURA} a sugestão aparece; abaixo dela a tela diz "Sem sugestão segura" e a decisão fica com a pessoa.
 *
 * <p>Exercício: o movimento manda ("remada", "supino", "bíceps"/"rosca", "abdução"...). Termo que diz o movimento nunca
 * recebe candidato de outro movimento (nota 0). Com o mesmo movimento, é seguro quando o candidato não traz uma variante
 * que o termo não diz ("curvada", "inclinado", "unilateral") e o equipamento não briga (polia × barra). Equipamento e
 * detalhe só desempatam. Termo sem movimento conhecido: seguro só se o candidato tem todas as palavras principais dele.
 *
 * <p>Alimento: seguro quando o candidato tem todas as palavras do termo, fora as de preparo ("cozido", "grelhado") e o
 * que está entre parênteses. "Iogurte zero lactose" nunca vira "Iogurte natural".
 */
public final class ConfiancaDaSugestao {

    /** Nota mínima de uma sugestão que a tela mostra e o "Aceitar sugestões seguras" aceita (espelho no app). */
    public static final double SEGURA = 0.8;

    private ConfiancaDaSugestao() {
    }

    // ------------------------------------------------------------------------------------------------ exercício

    /**
     * Frases de movimento na ordem de busca: as específicas antes ("rosca testa" é tríceps, "remada alta" não é remada,
     * "crucifixo inverso" é posterior de ombro). Cada frase achada sai do texto antes da próxima.
     */
    private static final List<String[]> MOVIMENTOS = List.of(
            new String[] {"rosca testa", "TRICEPS"}, new String[] {"triceps testa", "TRICEPS"},
            new String[] {"triceps coice", "TRICEPS"}, new String[] {"coice triceps", "TRICEPS"},
            new String[] {"rosca punho", "ANTEBRACO"}, new String[] {"flexao punho", "ANTEBRACO"},
            new String[] {"extensao punho", "ANTEBRACO"},
            new String[] {"remada alta", "REMADA_ALTA"},
            new String[] {"crucifixo inverso", "POSTERIOR_OMBRO"}, new String[] {"voador inverso", "POSTERIOR_OMBRO"},
            new String[] {"peck deck inverso", "POSTERIOR_OMBRO"}, new String[] {"face pull", "POSTERIOR_OMBRO"},
            new String[] {"elevacao lateral", "ELEVACAO_LATERAL"}, new String[] {"elevacao frontal", "ELEVACAO_FRONTAL"},
            new String[] {"elevacao pelvica", "ELEVACAO_PELVICA"}, new String[] {"elevacao quadril", "ELEVACAO_PELVICA"},
            new String[] {"hip thrust", "ELEVACAO_PELVICA"}, new String[] {"ponte", "ELEVACAO_PELVICA"},
            new String[] {"agachamento bulgaro", "AFUNDO"}, new String[] {"leg press", "LEG_PRESS"},
            new String[] {"extensao joelho", "EXTENSORA"}, new String[] {"flexao joelho", "FLEXORA"},
            new String[] {"levantamento terra romeno", "STIFF"}, new String[] {"terra romeno", "STIFF"},
            new String[] {"levantamento terra", "TERRA"}, new String[] {"barra fixa", "PUXADA"},
            new String[] {"pull down", "PUXADA"}, new String[] {"pull up", "PUXADA"}, new String[] {"chin up", "PUXADA"},
            new String[] {"peck deck", "CRUCIFIXO"}, new String[] {"flexao braco", "FLEXAO_BRACO"},
            new String[] {"extensao lombar", "LOMBAR"}, new String[] {"bom dia", "BOM_DIA"},
            new String[] {"good morning", "BOM_DIA"}, new String[] {"quatro apoio", "GLUTEO"},
            new String[] {"triceps", "TRICEPS"}, new String[] {"frances", "TRICEPS"}, new String[] {"testa", "TRICEPS"},
            new String[] {"rosca", "BICEPS"}, new String[] {"biceps", "BICEPS"},
            new String[] {"remada", "REMADA"}, new String[] {"puxada", "PUXADA"}, new String[] {"pulldown", "PUXADA"},
            new String[] {"pullover", "PULLOVER"}, new String[] {"supino", "SUPINO"},
            new String[] {"crucifixo", "CRUCIFIXO"}, new String[] {"voador", "CRUCIFIXO"}, new String[] {"fly", "CRUCIFIXO"},
            new String[] {"crossover", "CRUCIFIXO"}, new String[] {"desenvolvimento", "DESENVOLVIMENTO"},
            new String[] {"militar", "DESENVOLVIMENTO"}, new String[] {"arnold", "DESENVOLVIMENTO"},
            new String[] {"encolhimento", "ENCOLHIMENTO"}, new String[] {"agachamento", "AGACHAMENTO"},
            new String[] {"squat", "AGACHAMENTO"}, new String[] {"hack", "AGACHAMENTO"},
            new String[] {"afundo", "AFUNDO"}, new String[] {"passada", "AFUNDO"}, new String[] {"avanco", "AFUNDO"},
            new String[] {"lunge", "AFUNDO"}, new String[] {"bulgaro", "AFUNDO"},
            new String[] {"extensora", "EXTENSORA"}, new String[] {"flexora", "FLEXORA"},
            new String[] {"stiff", "STIFF"}, new String[] {"terra", "TERRA"}, new String[] {"deadlift", "TERRA"},
            new String[] {"abducao", "ABDUCAO"}, new String[] {"abdutora", "ABDUCAO"},
            new String[] {"aducao", "ADUCAO"}, new String[] {"adutora", "ADUCAO"},
            new String[] {"panturrilha", "PANTURRILHA"}, new String[] {"gemeos", "PANTURRILHA"},
            new String[] {"soleo", "PANTURRILHA"}, new String[] {"abdominal", "ABDOMINAL"},
            new String[] {"abdomen", "ABDOMINAL"}, new String[] {"crunch", "ABDOMINAL"}, new String[] {"infra", "ABDOMINAL"},
            new String[] {"prancha", "PRANCHA"}, new String[] {"coice", "GLUTEO"}, new String[] {"gluteo", "GLUTEO"},
            new String[] {"mergulho", "MERGULHO"}, new String[] {"paralela", "MERGULHO"},
            new String[] {"hiperextensao", "LOMBAR"}, new String[] {"lombar", "LOMBAR"},
            new String[] {"flexao", "FLEXAO_BRACO"}, new String[] {"esteira", "ESTEIRA"},
            new String[] {"bicicleta", "BICICLETA"}, new String[] {"bike", "BICICLETA"},
            new String[] {"eliptico", "ELIPTICO"}, new String[] {"escada", "ESCADA"});

    /** As frases de {@link #MOVIMENTOS} já na chave da {@link CasamentoDeNomes} (singular, sem acento). */
    private static final List<String[]> MOVIMENTOS_NA_CHAVE = MOVIMENTOS.stream()
            .map(m -> new String[] {CasamentoDeNomes.chave(m[0]), m[1]}).toList();

    /** Equipamento, no grupo que conta como o mesmo: máquina, cadeira e mesa são a mesma coisa para brigar ou não. */
    private static final Map<String, String> EQUIPAMENTOS = Map.ofEntries(
            Map.entry("maquina", "MAQUINA"), Map.entry("cadeira", "MAQUINA"), Map.entry("mesa", "MAQUINA"),
            Map.entry("aparelho", "MAQUINA"), Map.entry("articulado", "MAQUINA"), Map.entry("articulada", "MAQUINA"),
            Map.entry("graviton", "MAQUINA"), Map.entry("polia", "POLIA"), Map.entry("crossover", "POLIA"), Map.entry("cabo", "POLIA"),
            Map.entry("corda", "POLIA"), Map.entry("triangulo", "POLIA"), Map.entry("pulley", "POLIA"),
            Map.entry("halter", "HALTER"), Map.entry("haltere", "HALTER"), Map.entry("dumbbell", "HALTER"),
            Map.entry("barra", "BARRA"), Map.entry("smith", "SMITH"), Map.entry("elastico", "ELASTICO"),
            Map.entry("kettlebell", "KETTLEBELL"), Map.entry("anilha", "ANILHA"));

    /** Palavras que dizem a mesma variante: "puxada frente" = "puxada frontal". */
    private static final Map<String, String> SINONIMOS = Map.of("frente", "frontal");

    /** Palavras que não identificam variante nem equipamento: "banco" e "peso" acompanham quase tudo. */
    private static final Set<String> NEUTRAS_DO_EXERCICIO = Set.of("banco", "livre", "peso", "exercicio");

    /**
     * O nome do movimento em si: não diz variante. As outras palavras das frases ("testa", "francês", "alta", "inverso",
     * "búlgaro") continuam dizendo a variante: "Tríceps francês" não é seguro para "Tríceps testa".
     */
    private static final Set<String> GENERICAS = Set.of("remada", "supino", "rosca", "biceps", "triceps", "puxada",
            "pulldown", "pullover", "crucifixo", "voador", "fly", "crossover", "desenvolvimento", "encolhimento",
            "agachamento", "squat", "afundo", "passada", "avanco", "lunge", "extensora", "flexora", "stiff", "terra",
            "deadlift", "levantamento", "abducao", "abdutora", "aducao", "adutora", "panturrilha", "gemeos", "abdominal",
            "abdomen", "crunch", "prancha", "gluteo", "mergulho", "hiperextensao", "lombar", "esteira", "bicicleta", "bike",
            "eliptico", "escada", "leg", "press", "elevacao").stream().map(CasamentoDeNomes::chave)
            .collect(java.util.stream.Collectors.toUnmodifiableSet());

    /** Nota de {@code candidato} (nome na biblioteca) para o termo de exercício do documento. */
    public static double exercicio(String termo, String candidato) {
        Nome t = new Nome(termo);
        Nome c = new Nome(candidato);
        if (t.palavras.isEmpty() || c.palavras.isEmpty()) {
            return 0;
        }
        double parecido = jaccard(t.palavras, c.palavras);
        if (t.movimentos.isEmpty()) {
            // Sem movimento conhecido: só as palavras principais (sem equipamento) decidem.
            Set<String> principaisT = t.principais();
            if (principaisT.isEmpty()) {
                return 0;
            }
            long cobertas = principaisT.stream().filter(c.palavras::contains).count();
            boolean variante = c.principais().stream().allMatch(t.palavras::contains);
            if (cobertas == principaisT.size() && variante && t.equipamentoCombina(c) && !c.temMovimentoForaDe(t)) {
                return seguro(parecido);
            }
            return 0.5 * cobertas / principaisT.size();
        }
        if (c.movimentos.stream().noneMatch(t.movimentos::contains)) {
            return 0; // outro movimento: nunca
        }
        boolean semVarianteEstranha = c.principais().stream().allMatch(t.palavras::contains);
        if (semVarianteEstranha && t.equipamentoCombina(c)) {
            return seguro(parecido);
        }
        return 0.5 + 0.2 * parecido; // mesmo movimento, outra variante: não é seguro
    }

    private static double seguro(double parecido) {
        return Math.round((SEGURA + (1 - SEGURA) * parecido) * 100) / 100.0;
    }

    /** O nome partido: movimentos achados, equipamentos (agrupados) e o resto das palavras. */
    private static final class Nome {
        final Set<String> palavras = new HashSet<>();
        final Set<String> movimentos = new LinkedHashSet<>();
        final Set<String> equipamentos = new HashSet<>();
        final Set<String> resto = new HashSet<>();

        Nome(String nome) {
            String chave = " " + Arrays.stream(CasamentoDeNomes.chave(nome == null ? "" : nome).split(" "))
                    .map(p -> SINONIMOS.getOrDefault(p, p)).collect(java.util.stream.Collectors.joining(" ")) + " ";
            palavras.addAll(palavrasDe(chave));
            String sobra = chave;
            for (String[] m : MOVIMENTOS_NA_CHAVE) {
                String frase = " " + m[0] + " ";
                if (sobra.contains(frase)) {
                    movimentos.add(m[1]);
                    sobra = sobra.replace(frase, " ");
                }
            }
            for (String p : palavras) {
                String equip = EQUIPAMENTOS.get(p);
                if (equip != null) {
                    equipamentos.add(equip);
                } else if (!NEUTRAS_DO_EXERCICIO.contains(p) && !GENERICAS.contains(p)) {
                    resto.add(p);
                }
            }
        }

        /** As palavras que dizem a variante: tudo menos o movimento, o equipamento e as neutras. */
        Set<String> principais() {
            return resto;
        }

        boolean equipamentoCombina(Nome outro) {
            if (equipamentos.isEmpty() || outro.equipamentos.isEmpty()) {
                return true;
            }
            return outro.equipamentos.stream().anyMatch(equipamentos::contains);
        }

        boolean temMovimentoForaDe(Nome termo) {
            return movimentos.stream().anyMatch(m -> !termo.movimentos.contains(m));
        }
    }

    // ------------------------------------------------------------------------------------------------ alimento

    private static final Pattern PARENTESES = Pattern.compile("\\([^)]*(?:\\)|$)");

    /** Palavras de preparo ou de forma que não mudam o alimento: só desempatam. */
    private static final Set<String> PREPARO = Set.of("cozido", "cozida", "cru", "crua", "grelhado", "grelhada", "assado",
            "assada", "frito", "frita", "refogado", "refogada", "picado", "picada", "ralado", "ralada", "fatiado",
            "fatiada", "fatia", "po", "protein", "caseiro", "caseira", "pronto", "pronta", "fresco", "fresca", "tipo",
            "unidade", "porcao", "colher", "xicara", "copo", "grama");

    /** Nota de {@code candidato} (nome na biblioteca ou no catálogo) para o termo de alimento do documento. */
    public static double alimento(String termo, String candidato) {
        Set<String> t = principaisDoAlimento(termo);
        Set<String> c = palavrasDe(CasamentoDeNomes.chave(PARENTESES.matcher(candidato == null ? "" : candidato)
                .replaceAll(" ")));
        if (t.isEmpty() || c.isEmpty()) {
            return 0;
        }
        long cobertas = t.stream().filter(c::contains).count();
        if (cobertas < t.size()) {
            return 0.5 * cobertas / t.size();
        }
        Set<String> principaisC = new HashSet<>(c);
        principaisC.removeAll(PREPARO);
        return seguro(principaisC.isEmpty() ? 1 : (double) t.size() / Math.max(t.size(), principaisC.size()));
    }

    private static Set<String> principaisDoAlimento(String termo) {
        Set<String> t = palavrasDe(CasamentoDeNomes.chave(PARENTESES.matcher(termo == null ? "" : termo).replaceAll(" ")));
        t.removeAll(PREPARO);
        return t;
    }

    // ------------------------------------------------------------------------------------------------ comum

    private static Set<String> palavrasDe(String chave) {
        return new HashSet<>(Arrays.stream(chave.strip().split("\\s+")).filter(p -> !p.isEmpty()).toList());
    }

    private static double jaccard(Set<String> a, Set<String> b) {
        Set<String> uniao = new HashSet<>(a);
        uniao.addAll(b);
        if (uniao.isEmpty()) {
            return 0;
        }
        List<String> comum = new ArrayList<>(a);
        comum.retainAll(b);
        return (double) comum.size() / uniao.size();
    }
}
