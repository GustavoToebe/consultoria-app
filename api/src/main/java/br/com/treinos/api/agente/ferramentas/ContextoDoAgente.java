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
    private final String textoDoTurno;
    private final List<String> etapas = new ArrayList<>();
    private PreferenciaSalva preferenciaSalva;

    /** {@code textoDoTurno}: o que o treinador escreveu NESTA mensagem (não o histórico nem o que o modelo leu de volta). */
    public ContextoDoAgente(UUID mensagemId, UUID alunoContextoId, String textoDoTurno) {
        this.mensagemId = mensagemId;
        this.alunoContextoId = alunoContextoId;
        this.textoDoTurno = textoDoTurno == null ? "" : textoDoTurno;
    }

    public String textoDoTurno() {
        return textoDoTurno;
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
