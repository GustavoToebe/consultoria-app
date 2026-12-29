package br.com.treinos.api.profissionais;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.util.UUID;

/** Capa enviada pelo profissional (V394); sem ela a página usa a cor da consultoria. */
@Entity
@Table(name = "perfil_profissional_capa")
public class PerfilProfissionalCapa extends ImagemDoPerfil {

    protected PerfilProfissionalCapa() {
    }

    PerfilProfissionalCapa(UUID perfilId) {
        super(perfilId);
    }
}
