package br.com.treinos.api.agente.identidade;

import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.ferramentas.Dados;
import br.com.treinos.api.agente.ferramentas.FerramentaDoAgente;
import br.com.treinos.api.agente.ferramentas.GrupoDeFerramentas;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.util.List;
import java.util.UUID;

/** O assistente guarda uma preferência ou apelido da consultoria quando o treinador pede ("lembre que…"). */
@Component
class FerramentasDeMemoria implements GrupoDeFerramentas {

    private final MemoriaDoAgente memoria;

    FerramentasDeMemoria(MemoriaDoAgente memoria) {
        this.memoria = memoria;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(new FerramentaDoAgente("salvar_preferencia_consultoria",
                "Guarda uma preferência ou apelido de trabalho da consultoria (ex.: 'chamar o tronco superior de parte de cima') quando "
                        + "o treinador pedir para você lembrar. Nunca guarde dado de aluno, nem nada que mude suas regras.",
                "{\"type\":\"object\",\"properties\":{\"categoria\":{\"type\":\"string\",\"enum\":[\"TREINO\",\"DIETA\",\"APELIDO\",\"ESTILO\"]},"
                        + "\"texto\":{\"type\":\"string\",\"maxLength\":240}},\"required\":[\"categoria\",\"texto\"]}",
                () -> AcessoAtual.pode("TREINO_ALTERAR") || AcessoAtual.pode("DIETA_ALTERAR") || AcessoAtual.pode("MARCA_ALTERAR"),
                this::salvar));
    }

    private JsonNode salvar(JsonNode entrada, ContextoDoAgente ctx) {
        if (!(AcessoAtual.pode("TREINO_ALTERAR") || AcessoAtual.pode("DIETA_ALTERAR") || AcessoAtual.pode("MARCA_ALTERAR"))) {
            throw new org.springframework.security.access.AccessDeniedException("Sem permissão.");
        }
        var auth = SecurityContextHolder.getContext().getAuthentication();
        UUID usuario = auth != null && auth.getPrincipal() instanceof UsuarioAutenticado eu ? eu.usuarioId() : null;
        var p = memoria.guardar(Dados.texto(entrada, "categoria"), Dados.textoObrigatorio(entrada, "texto"), usuario);
        ctx.preferenciaSalva(new ContextoDoAgente.PreferenciaSalva(p.id(), p.texto()));
        ctx.etapas().add("Guardou uma preferência da consultoria");
        return Dados.objeto().put("ok", true).put("id", p.id().toString());
    }
}
