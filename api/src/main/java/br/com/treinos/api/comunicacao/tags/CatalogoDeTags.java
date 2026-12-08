// STUB TEMPORARIO - DESCARTAR NO MERGE EM FAVOR DE feat/api-base-tags
package br.com.treinos.api.comunicacao.tags;

import java.util.List;

public final class CatalogoDeTags {

    private static final List<Tag> UNIVERSAIS = List.of(
            new Tag("#CONSULTORIA.NOME#", "Nome da consultoria"),
            new Tag("#CONSULTORIA.TELEFONE#", "Telefone da consultoria"),
            new Tag("#CONSULTORIA.EMAIL#", "E-mail da consultoria"),
            new Tag("#DATA.HOJE#", "Data de hoje"),
            new Tag("#PESSOA.NOME#", "Nome completo"),
            new Tag("#PESSOA.PRIMEIRO_NOME#", "Primeiro nome"),
            new Tag("#PESSOA.EMAIL#", "E-mail")
    );

    private CatalogoDeTags() {
    }

    public record Tag(String codigo, String descricao) {
    }

    public static List<Tag> tagsDo(TipoLayout tipo) {
        return UNIVERSAIS;
    }
}
