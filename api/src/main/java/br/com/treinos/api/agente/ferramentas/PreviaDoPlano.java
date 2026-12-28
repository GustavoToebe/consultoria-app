package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.RascunhosDoAgente;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoDetalhe;
import br.com.treinos.api.treino.ConteudoTreino;
import jakarta.validation.Validator;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.UUID;
import java.util.function.BiFunction;
import java.util.function.Consumer;

/**
 * Onde as ferramentas de proposta mexem: uma cópia em memória do rascunho de UM plano do aluno da conversa, guardada no
 * {@link ContextoDoAgente} até o fim da mensagem. Nada daqui vai ao banco; quem grava é a confirmação da pessoa. Mensagem que leu
 * anamnese, exame ou foto (ela mesma ou o histórico reenviado) não propõe: texto escondido ali não pode virar alteração.
 */
@Component
class PreviaDoPlano {

    private final RascunhosDoAgente rascunhos;
    private final JsonMapper json;
    private final Validator validador;

    PreviaDoPlano(RascunhosDoAgente rascunhos, JsonMapper json, Validator validador) {
        this.rascunhos = rascunhos;
        this.json = json;
        this.validador = validador;
    }

    JsonNode treino(ContextoDoAgente ctx, JsonNode entrada, Consumer<ObjectNode> mudanca) {
        return alterar(ctx, entrada, "TREINO", ConteudoTreino.class, rascunhos::lerTreino, mudanca);
    }

    JsonNode dieta(ContextoDoAgente ctx, JsonNode entrada, Consumer<ObjectNode> mudanca) {
        return alterar(ctx, entrada, "DIETA", ConteudoDieta.class, rascunhos::lerDieta, mudanca);
    }

    private <C> JsonNode alterar(ContextoDoAgente ctx, JsonNode entrada, String tipo, Class<C> classe,
                                 BiFunction<UUID, UUID, PlanoDetalhe<C>> ler, Consumer<ObjectNode> mudanca) {
        if (ctx.leuSaude()) {
            throw new ErroDaFerramenta("Esta conversa leu anamnese, exame ou foto: não preparo alteração nela. Peça em uma conversa nova "
                    + "do aluno. Nada foi preparado.");
        }
        UUID alunoId = ctx.alunoContextoId();
        UUID planoId = Dados.uuid(entrada, "planoId");
        ContextoDoAgente.Previa p = ctx.previa();
        if (p != null && !p.planoId().equals(planoId)) {
            throw new ErroDaFerramenta("Preparo alteração de um plano por mensagem. Este ficou de fora: peça em outra mensagem.");
        }
        if (p == null) {
            PlanoDetalhe<C> d = ler.apply(alunoId, planoId); // confere a permissão e que o plano é do aluno
            ObjectNode rascunho = json.valueToTree(d.rascunho());
            p = new ContextoDoAgente.Previa(tipo, alunoId, planoId, d.plano().versao(), rascunho, rascunho);
        }
        ObjectNode depois = p.depois().deepCopy();
        mudanca.accept(depois);
        // o corpo não passa pelo controller: os tetos do conteúdo (@Size, @DecimalMax) são conferidos aqui
        if (!validador.validate(json.treeToValue(depois, classe)).isEmpty()) {
            throw new ErroDaFerramenta("A alteração passa dos limites do plano. Nada foi preparado.");
        }
        ctx.previa(new ContextoDoAgente.Previa(p.tipo(), p.alunoId(), p.planoId(), p.versaoBase(), p.antes(), depois));
        ObjectNode r = Dados.objeto();
        r.put("preparado", true).put("observacao", "Entrou na prévia. NADA foi gravado: a pessoa confere o antes e depois no cartão "
                + "da conversa e é ela quem aplica no rascunho.");
        return r;
    }
}
