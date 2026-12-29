package br.com.treinos.api.vitrine;

import br.com.treinos.api.vitrine.AvaliacaoDaConsultoria.Exibicao;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Como o aluno aparece na página da consultoria, a partir do nome do cadastro (função pura): "Ana M.", "A. M." ou "Aluno". O nome
 * completo nunca sai daqui.
 */
final class NomeNaPagina {

    static final String ANONIMO = "Aluno";
    private static final Set<String> LIGACOES = Set.of("de", "da", "do", "das", "dos", "e", "di", "del");

    private NomeNaPagina() { }

    static String de(String nome, Exibicao exibicao) {
        List<String> partes = partes(nome);
        if (exibicao == Exibicao.ANONIMO || partes.isEmpty()) {
            return ANONIMO;
        }
        String ultimo = partes.size() > 1 ? " " + inicial(partes.getLast()) + "." : "";
        return (exibicao == Exibicao.INICIAIS ? inicial(partes.getFirst()) + "." : partes.getFirst()) + ultimo;
    }

    /** As letras do avatar; vazio no anônimo. */
    static String iniciais(String nome, Exibicao exibicao) {
        List<String> partes = partes(nome);
        if (exibicao == Exibicao.ANONIMO || partes.isEmpty()) {
            return "";
        }
        return inicial(partes.getFirst()) + (partes.size() > 1 ? inicial(partes.getLast()) : "");
    }

    private static List<String> partes(String nome) {
        return nome == null ? List.of() : Arrays.stream(nome.trim().split("\\s+"))
                .filter(p -> !p.isEmpty() && !LIGACOES.contains(p.toLowerCase(Locale.ROOT))).toList();
    }

    private static String inicial(String parte) {
        return parte.substring(0, parte.offsetByCodePoints(0, 1)).toUpperCase(Locale.ROOT);
    }
}
