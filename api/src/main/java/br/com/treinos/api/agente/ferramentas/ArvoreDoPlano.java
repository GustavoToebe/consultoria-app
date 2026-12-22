package br.com.treinos.api.agente.ferramentas;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;

/**
 * Navegação pelo JSON do conteúdo do plano, sempre por {@code uid} (nunca por posição ou nome). Mexer na árvore em vez de refazer
 * os records preserva tudo o que a ferramenta não toca: os outros uids, variações da dieta, semanas, fibra, ergogênicos.
 */
final class ArvoreDoPlano {

    /** Um elemento achado por uid, com a lista que o contém (para remover) e a posição. */
    record Achado(ArrayNode lista, int posicao, ObjectNode no) {
    }

    private ArvoreDoPlano() {
    }

    /** Sessões do treino: as da raiz (uma semana) ou as de cada semana. */
    static List<ArrayNode> listasDeSessoes(ObjectNode raiz) {
        List<ArrayNode> r = new ArrayList<>();
        if (raiz.get("sessoes") instanceof ArrayNode a) r.add(a);
        if (raiz.get("semanas") instanceof ArrayNode semanas) {
            for (JsonNode s : semanas) if (s.get("sessoes") instanceof ArrayNode a) r.add(a);
        }
        return r;
    }

    /** Refeições da dieta: as da raiz (sem variação) ou as de cada variação. */
    static List<ArrayNode> listasDeRefeicoes(ObjectNode raiz) {
        List<ArrayNode> r = new ArrayList<>();
        if (raiz.get("refeicoes") instanceof ArrayNode a) r.add(a);
        if (raiz.get("variacoes") instanceof ArrayNode vs) {
            for (JsonNode v : vs) if (v.get("refeicoes") instanceof ArrayNode a) r.add(a);
        }
        return r;
    }

    static Achado sessao(ObjectNode raiz, String uid) {
        for (ArrayNode lista : listasDeSessoes(raiz)) {
            Achado a = porUid(lista, uid);
            if (a != null) return a;
        }
        throw new ErroDaFerramenta("Sessão não encontrada neste plano.");
    }

    static Achado exercicio(ObjectNode raiz, String uid) {
        for (ArrayNode sessoes : listasDeSessoes(raiz)) {
            for (JsonNode s : sessoes) {
                if (s.get("exercicios") instanceof ArrayNode exs) {
                    Achado a = porUid(exs, uid);
                    if (a != null) return a;
                }
            }
        }
        throw new ErroDaFerramenta("Exercício não encontrado neste plano.");
    }

    static Achado refeicao(ObjectNode raiz, String uid) {
        for (ArrayNode lista : listasDeRefeicoes(raiz)) {
            Achado a = porUid(lista, uid);
            if (a != null) return a;
        }
        throw new ErroDaFerramenta("Refeição não encontrada neste plano.");
    }

    /** Item da dieta (em qualquer refeição, opção ou variação). */
    static Achado item(ObjectNode raiz, String uid) {
        for (ArrayNode refeicoes : listasDeRefeicoes(raiz)) {
            for (JsonNode r : refeicoes) {
                if (r.get("opcoes") instanceof ArrayNode opcoes) {
                    for (JsonNode o : opcoes) {
                        if (o.get("itens") instanceof ArrayNode itens) {
                            Achado a = porUid(itens, uid);
                            if (a != null) return a;
                        }
                    }
                }
            }
        }
        throw new ErroDaFerramenta("Item não encontrado neste plano.");
    }

    /** Lista de itens da opção {@code opcaoUid} da refeição (ou da primeira opção se {@code opcaoUid} for nulo). */
    static ArrayNode itensDaOpcao(ObjectNode refeicao, String opcaoUid) {
        if (refeicao.get("opcoes") instanceof ArrayNode opcoes) {
            for (JsonNode o : opcoes) {
                if (o instanceof ObjectNode on && (opcaoUid == null || opcaoUid.equals(on.path("uid").asText("")))
                        && on.get("itens") instanceof ArrayNode itens) {
                    return itens;
                }
            }
        }
        throw new ErroDaFerramenta("Opção da refeição não encontrada.");
    }

    private static Achado porUid(ArrayNode lista, String uid) {
        for (int i = 0; i < lista.size(); i++) {
            if (lista.get(i) instanceof ObjectNode o && uid.equals(o.path("uid").asText(""))) return new Achado(lista, i, o);
        }
        return null;
    }
}
