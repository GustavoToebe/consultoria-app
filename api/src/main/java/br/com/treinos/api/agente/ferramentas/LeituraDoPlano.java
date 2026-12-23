package br.com.treinos.api.agente.ferramentas;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;

/**
 * Entrega o plano ao modelo dentro do teto de uma ferramenta ({@link CatalogoDeFerramentas#RESULTADO_MAXIMO_CARACTERES}): inteiro se
 * couber; senão um resumo com os uids, e a parte pedida (sessão ou refeição, exercício ou opção) completa. O que nem assim cabe vai em
 * páginas. Três níveis nos dois planos: sessão, exercício e série; refeição, opção e item.
 */
final class LeituraDoPlano {

    record Niveis(String partes, String filhos, String netos, String uidDaParte, String uidDoFilho, String parteNaoAchada,
                  String filhoNaoAchado) {
    }

    static final Niveis TREINO = new Niveis("sessoes", "exercicios", "series", "sessaoUid", "exercicioUid",
            "Sessão não encontrada neste plano.", "Exercício não encontrado neste plano.");
    static final Niveis DIETA = new Niveis("refeicoes", "opcoes", "itens", "refeicaoUid", "opcaoUid",
            "Refeição não encontrada neste plano.", "Opção não encontrada neste plano.");

    private static final String[] CAMPOS_DO_RESUMO = {"uid", "nome", "rotulo", "diaSemana", "horario", "semana", "variacao"};
    private static final int PARTES_POR_PAGINA = 40;
    private static final int NETOS_POR_PAGINA = 20;

    private LeituraDoPlano() {
    }

    static ObjectNode responder(Niveis n, ObjectNode cabecalho, List<ObjectNode> partes, JsonNode entrada) {
        String filhoUid = Dados.texto(entrada, n.uidDoFilho());
        String parteUid = Dados.texto(entrada, n.uidDaParte());
        Integer pagina = Dados.inteiroNaFaixa(entrada, "pagina", 1, 1000);
        if (filhoUid != null) {
            JsonNode filho = porUid(partes.stream().flatMap(p -> p.path(n.filhos()).valueStream()).toList(), filhoUid, n.filhoNaoAchado());
            ObjectNode inteiro = com(cabecalho, n.filhos(), List.of(filho));
            if (cabe(inteiro)) return inteiro;
            ObjectNode umaPagina = (ObjectNode) filho.deepCopy();
            ObjectNode r = com(cabecalho, n.filhos(), List.of(umaPagina));
            paginar(r, umaPagina, n.netos(), filho.path(n.netos()).valueStream().toList(), NETOS_POR_PAGINA, pagina);
            return r.put("orientacao", "Em páginas: chame de novo com pagina para ver o resto.");
        }
        if (parteUid != null) {
            JsonNode parte = porUid(partes, parteUid, n.parteNaoAchada());
            ObjectNode inteiro = com(cabecalho, n.partes(), List.of(parte));
            if (cabe(inteiro)) return inteiro;
            return com(cabecalho, n.partes(), List.of(resumido(parte, n)))
                    .put("orientacao", "Parte grande, veio em resumo. Para ver " + n.netos() + ", chame de novo com " + n.uidDoFilho() + ".");
        }
        ObjectNode inteiro = com(cabecalho, n.partes(), partes);
        if (cabe(inteiro)) return inteiro;
        ObjectNode resumo = com(cabecalho, n.partes(), partes.stream().map(p -> resumido(p, n)).toList())
                .put("orientacao", "Plano grande, veio em resumo. Para ver " + n.netos() + ", chame de novo com " + n.uidDaParte()
                        + " (várias partes podem ser pedidas na mesma rodada). Os uids daqui já servem para editar.");
        if (cabe(resumo)) return resumo;
        ObjectNode r = cabecalho.deepCopy();
        paginar(r, r, n.partes(), partes.stream().map(p -> (JsonNode) contado(p, n.filhos())).toList(), PARTES_POR_PAGINA, pagina);
        return r.put("orientacao", "Plano muito grande, em páginas (pagina). Para ver " + n.filhos() + ", chame de novo com "
                + n.uidDaParte() + ".");
    }

    private static boolean cabe(ObjectNode r) {
        return r.toString().length() <= CatalogoDeFerramentas.RESULTADO_MAXIMO_CARACTERES;
    }

    private static ObjectNode com(ObjectNode cabecalho, String chave, List<? extends JsonNode> nos) {
        ObjectNode r = cabecalho.deepCopy();
        r.putArray(chave).addAll(nos);
        return r;
    }

    private static JsonNode porUid(List<? extends JsonNode> nos, String uid, String naoAchado) {
        return nos.stream().filter(no -> uid.equals(no.path("uid").asText(""))).findFirst()
                .orElseThrow(() -> new ErroDaFerramenta(naoAchado));
    }

    /** Só o que identifica o nó e quantos elementos {@code lista} tem. */
    private static ObjectNode contado(JsonNode no, String lista) {
        ObjectNode o = identificacao(no);
        o.put(lista, no.path(lista).size());
        return o;
    }

    private static ObjectNode resumido(JsonNode parte, Niveis n) {
        ObjectNode o = identificacao(parte);
        if (parte.has(n.filhos())) {
            o.putArray(n.filhos()).addAll(parte.path(n.filhos()).valueStream().map(f -> contado(f, n.netos())).toList());
        }
        return o;
    }

    private static ObjectNode identificacao(JsonNode no) {
        ObjectNode o = Dados.objeto();
        for (String c : CAMPOS_DO_RESUMO) {
            if (no.has(c)) o.set(c, no.get(c));
        }
        return o;
    }

    /** Põe em {@code alvo.chave} a página pedida de {@code todos}, e em {@code resposta} o número dela e o total. */
    private static void paginar(ObjectNode resposta, ObjectNode alvo, String chave, List<JsonNode> todos, int porPagina, Integer pedida) {
        int paginas = Math.max(1, (todos.size() + porPagina - 1) / porPagina);
        int p = pedida == null ? 1 : Math.min(pedida, paginas);
        alvo.putArray(chave).addAll(todos.subList((p - 1) * porPagina, Math.min(p * porPagina, todos.size())));
        resposta.put("pagina", p).put("paginas", paginas);
    }
}
