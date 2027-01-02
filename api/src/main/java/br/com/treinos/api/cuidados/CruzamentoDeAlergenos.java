package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoSaude.Alergeno;
import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

/**
 * O cruzamento dos cuidados com um alimento, sem banco ({@code docs/planos/alergenos-na-dieta.md}). Só responde o que o
 * alimento <b>contém</b>: o que não sai daqui é "não conferido", nunca "não contém". Nada é deduzido pelo nome do alimento:
 * a classificação é do alimento do sistema, e leite não vira lactose nem trigo vira glúten.
 */
final class CruzamentoDeAlergenos {

    private CruzamentoDeAlergenos() {
    }

    /** {@code doSistema}: item do catálogo, cópia dele ou suplemento do sistema (o resto o treinador criou: não conferido). */
    record Comida(UUID id, String nome, String grupo, boolean doSistema) {
    }

    record Cuidado(UUID id, int revisao, DadosDoCuidado dados) {
    }

    /** {@code peloNome}: veio da classificação, então item renomeado no plano deixa de estar conferido. */
    record Motivo(UUID cuidadoId, int revisao, String rotulo, boolean peloNome, boolean naoUsar) {
        @Override
        public String toString() {
            return "Motivo[***]";
        }
    }

    /** Alergia e intolerância informada ou confirmada; "Só informar" não marca alimento. */
    static boolean entra(DadosDoCuidado d) {
        return (d.tipo() == Tipo.ALERGIA_ALIMENTAR || d.tipo() == Tipo.INTOLERANCIA)
                && (d.situacao() == Situacao.INFORMADO || d.situacao() == Situacao.CONFIRMADO)
                && d.nivel() != Nivel.SO_INFORMAR;
    }

    /** Só texto escrito: não há com o que cruzar, e a tela diz isso. */
    static boolean semAlerta(DadosDoCuidado d) {
        return d.codigo() == null && d.alimentoId() == null && d.catalogoAlimentoId() == null && d.grupoDoAlimento() == null;
    }

    /** Os cuidados (já filtrados por {@link #entra}) que este alimento atinge. */
    static List<Motivo> motivos(Comida comida, List<Cuidado> cuidados, Function<String, Set<Alergeno>> classificacao) {
        Set<Alergeno> contem = comida.doSistema() ? classificacao.apply(comida.nome()) : Set.of();
        List<Motivo> saida = new ArrayList<>();
        for (Cuidado c : cuidados) {
            DadosDoCuidado d = c.dados();
            if (d.codigo() != null) {
                if (contem.contains(d.codigo())) {
                    saida.add(new Motivo(c.id(), c.revisao(), d.codigo().rotulo(), true, naoUsar(d)));
                }
                continue;
            }
            // Alergia a um alimento ou a um grupo: vale o item em si, mesmo renomeado no plano. O mesmo nome com outro id
            // (cópia, cadastro do treinador) também marca.
            boolean temAlimento = d.alimentoId() != null || d.catalogoAlimentoId() != null;
            boolean oAlimento = comida.id().equals(d.alimentoId()) || comida.id().equals(d.catalogoAlimentoId())
                    || (temAlimento && mesmoNome(comida.nome(), d.nomeDoAlimento()));
            boolean doGrupo = mesmoNome(d.grupoDoAlimento(), comida.grupo());
            if (oAlimento || doGrupo) {
                saida.add(new Motivo(c.id(), c.revisao(), rotulo(d), false, naoUsar(d)));
            }
        }
        return saida;
    }

    /** Como o cuidado aparece no aviso: o alérgeno, ou o nome do alimento ou do grupo escolhido. */
    static String rotulo(DadosDoCuidado d) {
        if (d.codigo() != null) {
            return d.codigo().rotulo();
        }
        return d.nomeDoAlimento() != null ? d.nomeDoAlimento() : d.grupoDoAlimento();
    }

    /** Sem nível definido, alergia é "Não usar" e intolerância "Com cuidado" (decisão 2 dos cuidados). */
    static boolean naoUsar(DadosDoCuidado d) {
        return d.nivel() == null ? d.tipo() == Tipo.ALERGIA_ALIMENTAR : d.nivel() == Nivel.NAO_USAR;
    }

    static boolean mesmoNome(String a, String b) {
        return a != null && b != null && chave(a).equals(chave(b));
    }

    /** A linha da suplementação leva a marca ("Nome (Marca)"): continua sendo o mesmo produto. */
    static boolean mesmoSuplemento(String naLinha, String nome) {
        return mesmoNome(naLinha, nome) || (naLinha != null && nome != null && chave(naLinha).startsWith(chave(nome) + " ("));
    }

    static String chave(String nome) {
        return nome.strip().toLowerCase(Locale.ROOT);
    }
}
