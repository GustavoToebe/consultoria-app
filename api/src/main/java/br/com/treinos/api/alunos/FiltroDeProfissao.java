package br.com.treinos.api.alunos;

import br.com.treinos.api.alunos.dto.AlunoDtos.OpcaoDeProfissao;
import br.com.treinos.api.alunos.dto.AlunoDtos.Profissoes;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.FiltrosDeLista;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * O filtro "Profissão" de Alunos e de Interessados: várias = OU, {@code NAO_INFORMADA} = quem não tem, acento e caixa ignorados.
 * {@code profissao} é parâmetro repetido e o valor vai inteiro (os controllers o leem como veio: a vírgula faz parte do nome).
 *
 * @param nomes já sem acento e em minúsculas ({@link Buscas#semAcento})
 */
public record FiltroDeProfissao(Set<String> nomes, boolean naoInformada) {

    public static final String NAO_INFORMADA = "NAO_INFORMADA";

    public static FiltroDeProfissao ler(List<String> crus) {
        Set<String> nomes = new LinkedHashSet<>();
        boolean naoInformada = false;
        for (String v : FiltrosDeLista.valores(crus, "profissao")) {
            if (NAO_INFORMADA.equalsIgnoreCase(v)) naoInformada = true;
            else nomes.add(Buscas.semAcento(v));
        }
        return new FiltroDeProfissao(Set.copyOf(nomes), naoInformada);
    }

    public boolean filtra() {
        return naoInformada || !nomes.isEmpty();
    }

    /** Se a profissão (nula = não informada) passa; só faz sentido com {@link #filtra}. */
    public boolean passa(String profissao) {
        return profissao == null ? naoInformada : nomes.contains(Buscas.semAcento(profissao));
    }

    /** Agrupa o que está gravado (nulo = não informada): a grafia mais usada de cada profissão, em ordem de nome. */
    public static Profissoes contar(Collection<String> gravadas) {
        Map<String, Map<String, Long>> porChave = new TreeMap<>();
        long naoInformada = 0;
        for (String p : gravadas) {
            if (p == null) naoInformada++;
            else porChave.computeIfAbsent(Buscas.semAcento(p), k -> new TreeMap<>()).merge(p, 1L, Long::sum);
        }
        return new Profissoes(porChave.values().stream().map(grafias -> new OpcaoDeProfissao(
                grafias.entrySet().stream().max(Map.Entry.comparingByValue()).orElseThrow().getKey(),
                grafias.values().stream().mapToLong(Long::longValue).sum())).toList(), naoInformada);
    }
}
