package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.ClassificacaoDeExercicios.Regioes;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Cuidado;
import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
import br.com.treinos.api.cuidados.CuidadoSaude.Regiao;
import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** O que conferir em um exercício, dado o que está registrado. Regra pura: não diz o que fazer, só por que apareceu. */
final class CruzamentoDeExercicios {

    enum Como { PRINCIPAL, APOIO, MARCA, ITEM }

    /** {@code detalhe}: a região, a marca ou a lista de evitar. {@code naoUsar} nunca vale para região de apoio. */
    record Motivo(UUID cuidadoId, Como como, String detalhe, boolean naoUsar) {
        @Override
        public String toString() {
            return "Motivo[***]";
        }
    }

    private CruzamentoDeExercicios() {
    }

    /**
     * Confirmado que possa marcar exercício: lesão e dor com região, ou o que tem marca ou exercício a evitar na orientação. Informado
     * fica só em "Falta confirmar"; "Só informar" não marca. Sem nível, alerta como "Com cuidado".
     */
    static boolean entra(DadosDoCuidado d, Orientacoes orientacoes) {
        return d.situacao() == Situacao.CONFIRMADO && orientacoes.nivel(d) != Nivel.SO_INFORMAR
                && (noCorpo(d) || !orientacoes.evitarMarcas(d).isEmpty() || !orientacoes.evitarExercicios(d).isEmpty());
    }

    static boolean noCorpo(DadosDoCuidado d) {
        return d.tipo() == Tipo.LESAO || d.tipo() == Tipo.DOR;
    }

    static List<Motivo> motivos(Regioes regioes, List<Cuidado> cuidados, Orientacoes orientacoes) {
        return motivos(null, regioes, cuidados, orientacoes);
    }

    /**
     * {@code regioes} nulo = sem classificação: só vale o exercício que a orientação manda evitar ({@code exercicioId}, nulo na
     * mobilidade). Os cuidados já passaram por {@link #entra}.
     */
    static List<Motivo> motivos(UUID exercicioId, Regioes regioes, List<Cuidado> cuidados, Orientacoes orientacoes) {
        List<Motivo> saida = new ArrayList<>();
        for (Cuidado c : cuidados) {
            DadosDoCuidado d = c.dados();
            boolean naoUsar = orientacoes.nivel(d) == Nivel.NAO_USAR;
            if (exercicioId != null && orientacoes.evitarExercicios(d).contains(exercicioId)) {
                saida.add(new Motivo(c.id(), Como.ITEM, "Na lista de evitar", naoUsar));
            }
            if (regioes == null) {
                continue;
            }
            if (noCorpo(d) && d.regiao() != null && d.regiao() != Regiao.OUTRA) {
                if (regioes.principais().contains(d.regiao())) {
                    saida.add(new Motivo(c.id(), Como.PRINCIPAL, d.regiao().rotulo(), naoUsar));
                } else if (regioes.apoio().contains(d.regiao())) {
                    saida.add(new Motivo(c.id(), Como.APOIO, d.regiao().rotulo(), false));
                }
            }
            Set<String> evitar = orientacoes.evitarMarcas(d);
            regioes.marcas().stream().filter(evitar::contains).sorted()
                    .forEach(m -> saida.add(new Motivo(c.id(), Como.MARCA, rotuloDaMarca(m), naoUsar)));
        }
        return saida;
    }

    private static String rotuloDaMarca(String marca) {
        return switch (marca) {
            case "IMPACTO" -> "Impacto";
            case "ACIMA_DA_CABECA" -> "Acima da cabeça";
            default -> "Carga na coluna";
        };
    }
}
