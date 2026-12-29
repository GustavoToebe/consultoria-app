package br.com.treinos.api.profissionais;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.util.UUID;

/** Foto do profissional (V291). */
@Entity
@Table(name = "perfil_profissional_foto")
public class PerfilProfissionalFoto extends ImagemDoPerfil {

    protected PerfilProfissionalFoto() {
    }

    PerfilProfissionalFoto(UUID perfilId) {
        super(perfilId);
    }
}
