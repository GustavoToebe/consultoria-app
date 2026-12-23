package br.com.treinos.api.exames;

import br.com.treinos.api.importacao.assistida.ChaveDoTermo;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Sinônimos de fábrica dos marcadores, mais os que a consultoria ensinou no Dicionário. É só NOME (TGO = AST): nada de faixa,
 * alto ou baixo. A união é feita na hora de ler, sem gravar no exame, então um sinônimo novo junta também os exames antigos.
 */
public final class MarcadoresConhecidos {

    private static final List<List<String>> FABRICA = List.of(
            List.of("AST", "TGO", "AST (TGO)", "TGO (AST)", "Aspartato aminotransferase", "Transaminase oxalacética",
                    "Transaminase glutâmico oxalacética"),
            List.of("ALT", "TGP", "ALT (TGP)", "TGP (ALT)", "Alanina aminotransferase", "Transaminase pirúvica",
                    "Transaminase glutâmico pirúvica"),
            List.of("Hemoglobina", "Hb"),
            List.of("Hematócrito", "Ht"),
            List.of("Hemácias", "Eritrócitos"),
            List.of("Leucócitos"),
            List.of("Plaquetas"),
            List.of("Glicose", "Glicemia", "Glicemia de jejum", "Glicose em jejum", "Glicose de jejum"),
            List.of("Hemoglobina glicada", "HbA1c", "Hemoglobina A1c"),
            List.of("Insulina"),
            List.of("Colesterol total", "Colesterol"),
            List.of("HDL", "Colesterol HDL", "HDL colesterol"),
            List.of("LDL", "Colesterol LDL", "LDL colesterol"),
            List.of("VLDL", "Colesterol VLDL", "VLDL colesterol"),
            List.of("Triglicerídeos", "Triglicérides", "Triglicerídeo"),
            List.of("Creatinina"),
            List.of("Ureia"),
            List.of("Ácido úrico"),
            List.of("Sódio"),
            List.of("Potássio"),
            List.of("Cálcio"),
            List.of("Magnésio"),
            List.of("Zinco"),
            List.of("Ferro", "Ferro sérico"),
            List.of("Ferritina"),
            List.of("GGT", "Gama GT", "Gama glutamil transferase"),
            List.of("Fosfatase alcalina"),
            List.of("Bilirrubina total"),
            List.of("Albumina"),
            List.of("CPK", "CK", "Creatinofosfoquinase", "Creatina quinase"),
            List.of("PCR", "Proteína C reativa"),
            List.of("TSH", "Hormônio tireoestimulante"),
            List.of("T4 livre", "Tiroxina livre"),
            List.of("Testosterona total", "Testosterona"),
            List.of("Testosterona livre"),
            List.of("Estradiol"),
            List.of("Progesterona"),
            List.of("Prolactina"),
            List.of("LH"),
            List.of("FSH"),
            List.of("Cortisol"),
            List.of("PSA", "PSA total"),
            List.of("Vitamina D", "25 hidroxivitamina D", "25 OH vitamina D", "Vitamina D 25 OH"),
            List.of("Vitamina B12", "B12"));

    private static final Map<String, String> CANONICA = new HashMap<>();

    static {
        FABRICA.forEach(grupo -> grupo.forEach(nome -> CANONICA.put(chave(nome), chave(grupo.getFirst()))));
    }

    /** Dicionário da consultoria: chave do termo para o nome ensinado. */
    private final Map<String, String> ensinados;

    MarcadoresConhecidos(Map<String, String> ensinados) {
        this.ensinados = ensinados;
    }

    private static String chave(String nome) {
        return ChaveDoTermo.de(ChaveDoTermo.MARCADOR, nome);
    }

    /** A chave que une os sinônimos: a do Dicionário da consultoria e depois a de fábrica. */
    String canonica(String nome) {
        String k = chave(nome);
        String ensinado = ensinados.get(k);
        if (ensinado != null) {
            k = chave(ensinado);
        }
        return CANONICA.getOrDefault(k, k);
    }

    /** As chaves que o leitor em código aceita como nome de marcador. */
    Set<String> nomes() {
        Set<String> todos = new HashSet<>(CANONICA.keySet());
        todos.addAll(ensinados.keySet());
        return todos;
    }
}
