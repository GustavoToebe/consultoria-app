package br.com.treinos.api.cardio;

import br.com.treinos.api.treino.PedidoDoCardio;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contrato do registro de cardio ({@code RegistroCardio} e {@code CardioDoTreinador} em {@code app/src/api/tipos.ts}). */
public final class CardioDtos {

    private CardioDtos() { }

    /**
     * Envio e leitura. Sem Bean Validation por campo de propósito: registro ruim vira {@code RECUSADO} com motivo, sem derrubar o
     * lote ({@code tipo} é texto pelo mesmo motivo). Do plano = os quatro uids; avulso = nenhum.
     */
    public record Registro(UUID id, LocalDate data, String tipo, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid,
                           UUID serieUid, UUID exercicioId, Integer duracaoSeg, Integer distanciaM, BigDecimal inclinacao,
                           BigDecimal nivel, Integer andares, Integer batimentoMedio, Integer calorias, Integer esforco,
                           Boolean removido, Instant alteradoNoAparelhoEm) {

        /** Dado de saúde nunca em log. */
        @Override
        public String toString() {
            return "Registro[id=" + id + "]";
        }
    }

    public record LoteRequest(@NotNull @Size(max = 100) List<@NotNull Registro> registros) {
    }

    /**
     * {@code restrito} = sem {@code ALUNO_SENSIVEL_LER}: batimento, calorias e esforço vêm nulos. {@code pedido}: o que a versão
     * executada pedia na série; nulo no avulso ou se o bloco não diz tempo nem distância.
     */
    public record DoTreinador(@JsonUnwrapped Registro registro, boolean doPlano, String exercicioNome, boolean restrito,
                              PedidoDoCardio pedido, boolean planoAnterior) {
    }
}
