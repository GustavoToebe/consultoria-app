package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.treino.ConteudoTreino;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * O que um plano novo pode usar da biblioteca e como o item entra no plano: nome, vídeo e valores são os do cadastro, nunca os do
 * modelo. Também aplica a escolha da pessoa para um item não encontrado.
 */
public final class ItemDaBiblioteca {

    private ItemDaBiblioteca() {
    }

    /** Força, ativo: cardio e mobilidade têm prescrição própria e se incluem no editor. */
    public static boolean serve(Exercicio e) {
        return e.isAtivo() && e.getModalidade() != Exercicio.Modalidade.CARDIO
                && (e.getFinalidade() == null || e.getFinalidade() == Exercicio.Finalidade.MUSCULACAO);
    }

    public static boolean serve(Alimento a) {
        return a.isAtivo() && a.getTipo() == Alimento.Tipo.ALIMENTO;
    }

    static ConteudoTreino.ExercicioPlano exercicio(UUID uid, Exercicio e, List<ConteudoTreino.Serie> series) {
        return new ConteudoTreino.ExercicioPlano(uid, e.getId(), e.getNome(), e.getModalidade().name(), e.getVideoUrl(), null, null,
                null, series);
    }

    /** Sem conversão para a unidade do alimento, lança {@link ErroDaFerramenta}. */
    static ConteudoDieta.Item alimento(UUID uid, Alimento a, BigDecimal quantidade, String unidade) {
        var v = EquivalenciaNutricional.valores(a, quantidade, unidade);
        return new ConteudoDieta.Item(uid, a.getId(), a.getNome(), quantidade, unidade, v.kcal(), v.proteina(), v.carboidrato(),
                v.gordura(), false, null, null, null, v.fibra(), null);
    }

    /** A escolha da pessoa no exercício {@code uid} do treino; {@code escolhido} nulo tira o exercício. */
    public static void escolher(ObjectNode treino, UUID uid, Exercicio escolhido) {
        var achado = ArvoreDoPlano.exercicio(treino, uid.toString());
        if (escolhido == null) {
            achado.lista().remove(achado.posicao());
            return;
        }
        achado.no().put("exercicioId", escolhido.getId().toString()).put("nome", escolhido.getNome())
                .put("modalidade", escolhido.getModalidade().name()).put("videoUrl", escolhido.getVideoUrl());
    }

    /**
     * A escolha da pessoa no item {@code uid} da dieta; {@code escolhido} nulo tira o item. A quantidade fica a proposta quando dá
     * para converter para o alimento escolhido; senão fica em branco, sem valor inventado.
     */
    public static void escolher(ObjectNode dieta, UUID uid, Alimento escolhido) {
        var achado = ArvoreDoPlano.item(dieta, uid.toString());
        if (escolhido == null) {
            achado.lista().remove(achado.posicao());
            return;
        }
        ObjectNode item = achado.no();
        BigDecimal quantidade = item.hasNonNull("quantidade") ? item.get("quantidade").decimalValue() : null;
        String unidade = item.path("unidade").asText(escolhido.getBaseUnidade());
        item.put("alimentoId", escolhido.getId().toString()).put("nome", escolhido.getNome()).put("manual", false);
        EquivalenciaNutricional.Valores v;
        try {
            v = EquivalenciaNutricional.valores(escolhido, quantidade, unidade);
        } catch (ErroDaFerramenta semConversao) {
            item.putNull("quantidade");
            item.put("unidade", escolhido.getBaseUnidade());
            v = new EquivalenciaNutricional.Valores(null, null, null, null, null);
        }
        item.put("kcal", v.kcal()).put("proteina", v.proteina()).put("carboidrato", v.carboidrato()).put("gordura", v.gordura())
                .put("fibra", v.fibra());
    }
}
