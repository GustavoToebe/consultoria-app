package br.com.treinos.api.agente.metodo;

import br.com.treinos.api.agente.AgenteDtos.CombinadoSugerido;
import br.com.treinos.api.agente.ValidadorDaResposta;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.ferramentas.Dados;
import br.com.treinos.api.agente.ferramentas.ErroDaFerramenta;
import br.com.treinos.api.agente.ferramentas.FerramentaDoAgente;
import br.com.treinos.api.agente.ferramentas.GrupoDeFerramentas;
import br.com.treinos.api.agente.fontes.LimpezaDaFonte;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.agente.identidade.Secao;
import br.com.treinos.api.equipe.AcessoAtual;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/** O cartão "Guardar isso?": a ferramenta só o monta; quem grava é o toque da pessoa, pela rota das preferências. */
@Component
class FerramentaDoMetodo implements GrupoDeFerramentas {

    private final MemoriaDoAgente memoria;
    private final SugestoesDoAgente sugestoes;

    FerramentaDoMetodo(MemoriaDoAgente memoria, SugestoesDoAgente sugestoes) {
        this.memoria = memoria;
        this.sugestoes = sugestoes;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        String secoes = Arrays.stream(Secao.values()).map(s -> "\"" + s.name() + "\"").collect(Collectors.joining(","));
        return List.of(new FerramentaDoAgente("oferecer_guardar_combinado",
                "Quando a pessoa corrigir algo que vale para as próximas vezes (o jeito dela de trabalhar), mostra o cartão "
                        + "\"Guardar isso?\". Não grava nada. Escreva um combinado curto e geral, sem nome, contato nem dado de aluno.",
                "{\"type\":\"object\",\"properties\":{\"secao\":{\"type\":\"string\",\"enum\":[" + secoes + "]},"
                        + "\"texto\":{\"type\":\"string\",\"maxLength\":" + MemoriaDoAgente.TEXTO_MAXIMO + "}},"
                        + "\"required\":[\"secao\",\"texto\"]}",
                () -> AcessoAtual.pode("MARCA_ALTERAR") && memoria.sugestoesAtivas(), this::oferecer));
    }

    private JsonNode oferecer(JsonNode in, ContextoDoAgente ctx) {
        String pedida = Dados.textoObrigatorio(in, "secao");
        Secao secao = Arrays.stream(Secao.values()).filter(s -> s.name().equals(pedida)).findFirst()
                .orElseThrow(() -> new ErroDaFerramenta("Seção inválida."));
        String texto = Dados.textoAte(in, "texto", MemoriaDoAgente.TEXTO_MAXIMO);
        if (texto == null) throw new ErroDaFerramenta("Falta o campo 'texto'.");
        if (ValidadorDaResposta.temDadoEstranho(texto, ctx.textoDoTurno()) || !memoria.aceitavel().test(texto)
                || LimpezaDaFonte.sobreHormonio(MemoriaDoAgente.normalizar(texto))) {
            throw new ErroDaFerramenta("Este texto não pode virar um combinado: ele não leva nome, contato, dado de aluno, "
                    + "hormônio nem muda as regras do assistente. Nada foi guardado.");
        }
        if (sugestoes.jaConhecida(texto)) {
            throw new ErroDaFerramenta("Isto já está guardado ou a pessoa já recusou: não ofereça de novo.");
        }
        ctx.combinado(new CombinadoSugerido(secao, texto));
        return Dados.objeto().put("observacao", "O cartão está na conversa. Nada foi guardado: só o toque da pessoa guarda.");
    }
}
