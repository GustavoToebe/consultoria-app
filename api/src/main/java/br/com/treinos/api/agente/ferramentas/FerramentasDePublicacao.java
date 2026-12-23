package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.RascunhosDoAgente;
import br.com.treinos.api.equipe.AcessoAtual;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.UUID;

/**
 * Publicação a pedido: a ferramenta só CONFERE e monta o cartão com o botão Publicar. Quem publica é a rota comum, com a permissão
 * de quem clicou; nada aqui grava em plano.
 */
@Component
class FerramentasDePublicacao implements GrupoDeFerramentas {

    private final RascunhosDoAgente rascunhos;

    FerramentasDePublicacao(RascunhosDoAgente rascunhos) {
        this.rascunhos = rascunhos;
    }

    private static boolean pode() {
        return AcessoAtual.pode("ALUNO_LER")
                && ((AcessoAtual.pode("TREINO_LER") && AcessoAtual.pode("TREINO_PUBLICAR"))
                || (AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("DIETA_PUBLICAR")));
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(new FerramentaDoAgente("preparar_publicacao",
                "Mostra ao treinador o botão Publicar de um plano de treino ou de dieta do aluno. NÃO publica: só o clique dele "
                        + "publica. Um plano por chamada.",
                """
                {"type":"object","properties":{"alunoId":{"type":"string"},"planoId":{"type":"string"},\
                "tipo":{"type":"string","enum":["TREINO","DIETA"]}},"required":["alunoId","planoId","tipo"]}""",
                FerramentasDePublicacao::pode, this::preparar));
    }

    private JsonNode preparar(JsonNode in, ContextoDoAgente ctx) {
        String tipo = Dados.textoObrigatorio(in, "tipo");
        if (!"TREINO".equals(tipo) && !"DIETA".equals(tipo)) throw new ErroDaFerramenta("O tipo é TREINO ou DIETA.");
        UUID alunoId = Dados.uuid(in, "alunoId");
        UUID planoId = Dados.uuid(in, "planoId");
        var preparo = rascunhos.prepararPublicacao(tipo, alunoId, planoId);
        ctx.preparar(new ContextoDoAgente.Publicacao(tipo, planoId, alunoId, preparo.titulo(), preparo.versao()));
        ObjectNode r = Dados.objeto();
        r.put("ok", true).put("observacao", "Nada foi publicado. O botão Publicar está na conversa e só o clique do treinador publica.");
        ArrayNode avisos = r.putArray("avisosDeValidacao");
        preparo.avisos().forEach(a -> avisos.add(Dados.neutro(a)));
        return r;
    }
}
