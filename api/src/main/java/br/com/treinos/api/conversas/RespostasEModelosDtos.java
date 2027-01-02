package br.com.treinos.api.conversas;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/** Respostas prontas e modelos aprovados das conversas. */
public final class RespostasEModelosDtos {

    private RespostasEModelosDtos() {
    }

    /** {@code versao}: só na edição. */
    public record RespostaProntaRequest(@NotBlank @Size(max = 60) String titulo, @NotBlank @Size(max = 4096) String texto,
                                        Long versao) {
    }

    public record RespostaProntaResponse(UUID id, String titulo, String texto, Long versao) {
    }

    /** Um modelo aprovado que o app consegue preencher inteiro: só {@code variaveis} textos do corpo. */
    public record ModeloResponse(String nome, String idioma, String categoria, String cabecalho, String corpo, String rodape,
                                 int variaveis) {
    }

    public record EnviarModeloRequest(@NotNull UUID idDoAparelho, @NotBlank @Size(max = 512) String nome,
                                      @NotBlank @Size(max = 20) String idioma,
                                      @NotNull @Size(max = 20) List<@NotNull @Size(max = 1024) String> variaveis) {
        @Override
        public String toString() {
            return "EnviarModeloRequest[...]";
        }
    }
}
