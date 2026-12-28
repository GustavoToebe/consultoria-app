package br.com.treinos.api.treino;

import br.com.treinos.api.treino.ConteudoTreino.Cardio;
import br.com.treinos.api.treino.ConteudoTreino.ModoDeCardio;

import java.math.RoundingMode;
import java.util.Objects;

/**
 * O que o plano pediu no bloco de cardio, na versão executada (o "Pedido" do treinador, D6 do plano cardio-evolucao). O tempo é o
 * de {@code tempoTotalDoBloco} em {@code app/src/dominio/cardio.ts} (intervalado: a soma das fases): mude os dois juntos.
 */
public record PedidoDoCardio(Integer duracaoSeg, Integer distanciaM) {

    /** Nulo quando o bloco não diz nem tempo nem distância. */
    public static PedidoDoCardio de(Cardio c) {
        if (c == null) {
            return null;
        }
        Integer tempo = tempoTotalSeg(c);
        Integer distancia = c.distanciaKm() == null ? null
                : c.distanciaKm().movePointRight(3).setScale(0, RoundingMode.HALF_UP).intValue();
        return tempo == null && distancia == null ? null : new PedidoDoCardio(tempo, distancia);
    }

    private static Integer tempoTotalSeg(Cardio c) {
        boolean intervalado = c.modo() == null ? c.intervalos() != null : c.modo() == ModoDeCardio.INTERVALADO;
        // Dado antigo (sem modo) que trazia duração junto dos intervalos usa a duração.
        if (!intervalado || (c.modo() == null && c.duracaoMin() != null)) {
            return c.duracaoMin() == null ? null : c.duracaoMin() * 60;
        }
        Cardio.Intervalos i = c.intervalos();
        if (i == null || Objects.requireNonNullElse(i.trabalhoSeg(), 0) == 0 || Objects.requireNonNullElse(i.voltas(), 0) == 0) {
            return null;
        }
        // Sem recuperação depois do último estímulo.
        return Objects.requireNonNullElse(c.aquecimentoSeg(), 0) + i.voltas() * i.trabalhoSeg()
                + (i.voltas() - 1) * Objects.requireNonNullElse(i.descansoSeg(), 0)
                + Objects.requireNonNullElse(c.desaquecimentoSeg(), 0);
    }
}
