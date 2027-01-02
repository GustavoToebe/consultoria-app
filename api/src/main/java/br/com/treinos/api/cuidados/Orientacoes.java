package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
import br.com.treinos.api.cuidados.CuidadoSaude.Regiao;
import br.com.treinos.api.cuidados.OrientacaoDeCuidado.Alvo;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** As orientações da consultoria vistas por um cuidado: a que vale, o nível padrão e o que evitar. Regra pura. */
final class Orientacoes {

    static final Orientacoes NENHUMA = new Orientacoes(List.of());

    private final Map<String, OrientacaoDeCuidado> porAlvo;

    Orientacoes(List<OrientacaoDeCuidado> todas) {
        porAlvo = todas.stream().collect(Collectors.toMap(o -> o.getAlvoTipo() + ":" + o.getAlvoCodigo(), o -> o));
    }

    /** O alvo do cuidado: o alérgeno, a região (lesão e dor) ou o tipo. Alimento ou grupo escolhido não tem alvo. */
    OrientacaoDeCuidado para(DadosDoCuidado d) {
        if (d.codigo() != null) {
            return porAlvo.get(Alvo.ALERGENO + ":" + d.codigo());
        }
        if (d.regiao() != null) {
            return d.regiao() == Regiao.OUTRA ? null : porAlvo.get(Alvo.REGIAO + ":" + d.regiao());
        }
        return porAlvo.get(Alvo.CONDICAO + ":" + d.tipo());
    }

    /** O nível do aluno vence o padrão da consultoria; sem os dois, nulo. */
    Nivel nivel(DadosDoCuidado d) {
        if (d.nivel() != null) {
            return d.nivel();
        }
        OrientacaoDeCuidado o = para(d);
        return o == null ? null : o.getNivelPadrao();
    }

    Set<UUID> evitarExercicios(DadosDoCuidado d) {
        OrientacaoDeCuidado o = para(d);
        return o == null ? Set.of() : Set.copyOf(ids(o.getEvitarExercicios()));
    }

    List<UUID> preferirExercicios(DadosDoCuidado d) {
        OrientacaoDeCuidado o = para(d);
        return o == null ? List.of() : ids(o.getPreferirExercicios());
    }

    static List<UUID> ids(String separadosPorVirgula) {
        return separadosPorVirgula == null ? List.of()
                : Arrays.stream(separadosPorVirgula.split(",")).map(UUID::fromString).toList();
    }

    Set<String> evitarMarcas(DadosDoCuidado d) {
        OrientacaoDeCuidado o = para(d);
        return o == null || o.getEvitarMarcas() == null ? Set.of()
                : Arrays.stream(o.getEvitarMarcas().split(",")).filter(Objects::nonNull).collect(Collectors.toSet());
    }
}
