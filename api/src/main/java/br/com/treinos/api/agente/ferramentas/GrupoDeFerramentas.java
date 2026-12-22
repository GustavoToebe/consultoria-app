package br.com.treinos.api.agente.ferramentas;

import java.util.List;

/** Bean que entrega um conjunto de ferramentas ao {@link CatalogoDeFerramentas}. */
public interface GrupoDeFerramentas {

    List<FerramentaDoAgente> ferramentas();
}
