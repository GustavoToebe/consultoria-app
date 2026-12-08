package br.com.treinos.api.comunicacao.layouts;

import br.com.treinos.api.comunicacao.tags.TipoEnvio;
import br.com.treinos.api.comunicacao.tags.TipoLayout;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** DTOs de layouts de comunicação. {@code toString()} nunca repete conteúdo nem assunto. */
public final class LayoutDtos {

    private LayoutDtos() {
    }

    public record LayoutResponse(UUID id, String nome, TipoLayout tipoLayout, TipoEnvio tipoEnvio, String assunto,
                                 String conteudo, String metaModeloNome, String metaModeloIdioma,
                                 List<String> metaVariaveis, boolean ativo, boolean padrao, Long versao,
                                 Instant atualizadoEm) {

        @Override
        public String toString() {
            return "LayoutResponse[" + id + "]";
        }
    }

    public record LayoutRequest(String nome, TipoLayout tipoLayout, TipoEnvio tipoEnvio, String assunto, String conteudo,
                                String metaModeloNome, String metaModeloIdioma, List<String> metaVariaveis,
                                boolean ativo, boolean padrao, Long versao) {

        @Override
        public String toString() {
            return "LayoutRequest[...]";
        }
    }

    public record TagLayoutResponse(String codigo, String descricao) {
    }

    public record PreVisualizarLayoutRequest(TipoLayout tipoLayout, TipoEnvio tipoEnvio, String assunto, String conteudo,
                                             List<String> metaVariaveis) {

        @Override
        public String toString() {
            return "PreVisualizarLayoutRequest[...]";
        }
    }

    public record PreVisualizarLayoutResponse(String assunto, String conteudo) {

        @Override
        public String toString() {
            return "PreVisualizarLayoutResponse[...]";
        }
    }
}
