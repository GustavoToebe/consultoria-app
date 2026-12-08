// STUB TEMPORARIO - DESCARTAR NO MERGE EM FAVOR DE feat/api-base-tags
package br.com.treinos.api.comunicacao.tags;

import java.util.Map;

public record ContextoDeEnvio(Map<String, String> valores) {

    public static ContextoDeEnvio exemplo(String consultoriaNome, String consultoriaTelefone, String consultoriaEmail) {
        return new ContextoDeEnvio(Map.of(
                "#CONSULTORIA.NOME#", consultoriaNome == null || consultoriaNome.isBlank() ? "Consultoria Exemplo" : consultoriaNome,
                "#CONSULTORIA.TELEFONE#", consultoriaTelefone == null ? "(11) 99999-0000" : consultoriaTelefone,
                "#CONSULTORIA.EMAIL#", consultoriaEmail == null ? "contato@exemplo.local" : consultoriaEmail,
                "#PESSOA.NOME#", "Maria Exemplo",
                "#PESSOA.PRIMEIRO_NOME#", "Maria",
                "#PESSOA.EMAIL#", "maria@exemplo.local",
                "#DATA.HOJE#", "08/12/2026"
        ));
    }
}
