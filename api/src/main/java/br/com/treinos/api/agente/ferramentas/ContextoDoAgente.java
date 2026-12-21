package br.com.treinos.api.agente.ferramentas;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Estado de uma chamada ao assistente (uma mensagem do treinador), na thread da requisição. */
public final class ContextoDoAgente {

    /** Preferência que o assistente guardou nesta mensagem (id e texto, para o app mostrar "Guardei isto"). */
    public record PreferenciaSalva(UUID id, String texto) {
    }

    private final UUID mensagemId;
    private final UUID alunoContextoId;
    private final List<String> etapas = new ArrayList<>();
    private PreferenciaSalva preferenciaSalva;

    public ContextoDoAgente(UUID mensagemId, UUID alunoContextoId) {
        this.mensagemId = mensagemId;
        this.alunoContextoId = alunoContextoId;
    }

    public UUID mensagemId() {
        return mensagemId;
    }

    public UUID alunoContextoId() {
        return alunoContextoId;
    }

    public List<String> etapas() {
        return etapas;
    }

    public PreferenciaSalva preferenciaSalva() {
        return preferenciaSalva;
    }

    public void preferenciaSalva(PreferenciaSalva p) {
        this.preferenciaSalva = p;
    }
}
