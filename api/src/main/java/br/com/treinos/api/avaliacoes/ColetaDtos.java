package br.com.treinos.api.avaliacoes;

import br.com.treinos.api.consultoria.MarcaPublica;
import br.com.treinos.api.fotos.VistaDaFoto;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contratos dos blocos do formulário e da coleta. Os records com dado do aluno escondem o {@code toString}. */
public final class ColetaDtos {

    private ColetaDtos() { }

    /** {@code versao} só no PUT; nula enquanto a consultoria usa os padrões. */
    public record Configuracao(List<String> medidas, List<VistaDaFoto> vistas, Unidade unidade, String videoUrl,
                               String instrucoes, Long versao, boolean fotosHabilitadas) { }

    /** {@code disponivelEm} futuro = reavaliação programada (o aluno só vê a partir do dia). */
    public record PedidoRequest(List<String> medidas, List<VistaDaFoto> vistas, Unidade unidade, String instrucoes,
                                String videoUrl, LocalDate disponivelEm, UUID questionarioId) { }

    public record VersaoRequest(Long versao) { }

    public record IncorporarRequest(Long versao, LocalDate data) { }

    public record EnvioRequest(LocalDate data, Medidas medidas, String observacao) {
        @Override
        public String toString() {
            return "EnvioRequest[...]";
        }
    }

    public record Coleta(UUID id, ColetaDeAvaliacao.Situacao situacao, List<String> medidas, List<VistaDaFoto> vistas,
                         Unidade unidade, String instrucoes, String videoUrl, LocalDate disponivelEm, UUID anamneseId,
                         LocalDate data, Medidas valores, String observacao, List<AvaliacaoFisicaDtos.Foto> fotos,
                         Instant conviteExpiraEm, Instant criadoEm, Instant enviadoEm, UUID avaliacaoId, Long versao,
                         boolean fotosHabilitadas) {
        @Override
        public String toString() {
            return "Coleta[" + id + "]";
        }
    }

    /** O link bruto só existe nesta resposta. */
    public record Link(String link, Instant expiraEm) {
        @Override
        public String toString() {
            return "Link[...]";
        }
    }

    // ---- Convite externo ----

    public enum Confirmacao { DATA_DE_NASCIMENTO, EMAIL }

    public record CodigoRequest(@NotBlank @Size(max = 100) String codigo) {
        @Override
        public String toString() {
            return "CodigoRequest[...]";
        }
    }

    public record AcessoRequest(@NotBlank @Size(max = 100) String codigo, @NotBlank @Size(max = 200) String confirmacao) {
        @Override
        public String toString() {
            return "AcessoRequest[...]";
        }
    }

    public record EnvioPublicoRequest(@NotBlank @Size(max = 100) String codigo, @NotBlank @Size(max = 200) String confirmacao,
                                      LocalDate data, Medidas medidas, String observacao) {
        @Override
        public String toString() {
            return "EnvioPublicoRequest[...]";
        }
    }

    /** Antes da confirmação: só a marca e o que confirmar. */
    public record Convite(MarcaPublica consultoria, Confirmacao confirmacao) { }

    /** Depois da confirmação: o primeiro nome e o formulário; nunca avaliação anterior nem dado do cadastro. */
    public record FormularioExterno(String primeiroNome, Coleta coleta) {
        @Override
        public String toString() {
            return "FormularioExterno[...]";
        }
    }

    public record FotoCriada(UUID id) { }
}
