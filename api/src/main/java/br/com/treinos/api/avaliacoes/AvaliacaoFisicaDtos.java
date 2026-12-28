package br.com.treinos.api.avaliacoes;

import br.com.treinos.api.fotos.FotosDaAvaliacaoService;
import br.com.treinos.api.fotos.VistaDaFoto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contratos HTTP da avaliação física. Os perímetros são todos opcionais; a validação mora no serviço
 * ({@link ValidacaoDaAvaliacao}) para responder 422 {@code AVALIACAO_INVALIDA} com o campo certo, em vez do 400 genérico da
 * Bean Validation.
 */
public final class AvaliacaoFisicaDtos {

    private AvaliacaoFisicaDtos() { }

    /**
     * {@code versao} só vale no PUT (lock otimista; ausente ou diferente = 409 {@code CONFLITO_EDICAO}). {@code unidade} ausente
     * = CM; {@code responsavelId} ausente = quem está gravando (no PUT, o que já estava). A origem não vem do cliente.
     */
    public record AvaliacaoRequest(LocalDate data, Medidas medidas, String observacao, Long versao, Unidade unidade,
                                   UUID responsavelId) { }

    /** A foto da vista; os bytes saem da rota própria. */
    public record Foto(UUID id, VistaDaFoto vista) {
        static Foto de(FotosDaAvaliacaoService.Referencia r) {
            return new Foto(r.id(), r.vista());
        }
    }

    /**
     * {@code pesoKg} é o registro de peso da mesma data, quando existe (o peso não é guardado de novo na avaliação);
     * nulo = sem peso naquela data.
     */
    public record AvaliacaoResponse(UUID id, LocalDate data, Medidas medidas, String observacao, BigDecimal pesoKg,
                                    Long versao, Instant criadoEm, Instant alteradoEm, Unidade unidade, Origem origem,
                                    UUID responsavelId, String responsavelNome, List<Foto> fotos) { }
}
