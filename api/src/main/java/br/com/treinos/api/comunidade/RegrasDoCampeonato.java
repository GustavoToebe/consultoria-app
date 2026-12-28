package br.com.treinos.api.comunidade;

import br.com.treinos.api.alunos.Sexo;
import br.com.treinos.api.web.Fuso;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Comparator;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/** Regras puras do campeonato de marca (docs/planos/campeonatos.md). Sem estado e sem relógio. */
public final class RegrasDoCampeonato {

    /** O que vale: a maior carga, ou mais repetições com uma carga definida. */
    public enum Criterio { CARGA, REPETICOES }

    private static final Duration FOLGA_PARA_ENCERRAR = Duration.ofMinutes(5);
    public static final int TENTATIVAS_PADRAO = 3;
    public static final int TENTATIVAS_MAXIMO = 10;
    public static final int REPETICOES_MAXIMO = 999;
    public static final BigDecimal CARGA_MAXIMA = new BigDecimal("999.99");

    private RegrasDoCampeonato() {
    }

    /** A marca de uma tentativa validada. */
    public record Marca(UUID tentativaId, BigDecimal cargaKg, int repeticoes) {}

    /** Os envios fecham na virada do último dia em Brasília (exclusivo). */
    public static Instant prazo(LocalDate fim) {
        return fim.plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant();
    }

    /** Vale a chegada no servidor: do começo do primeiro dia até o fim do último, em Brasília. */
    public static boolean aceitaEnvio(Instant agora, LocalDate inicio, LocalDate fim) {
        return !agora.isBefore(inicio.atStartOfDay(Fuso.BRASILIA).toInstant()) && agora.isBefore(prazo(fim));
    }

    /** Encerrar espera alguns minutos depois do prazo: a confirmação que chegou na virada ainda pode estar gravando. */
    public static boolean podeEncerrar(Instant agora, LocalDate fim) {
        return !agora.isBefore(prazo(fim).plus(FOLGA_PARA_ENCERRAR));
    }

    /** De 0 a 999,99 kg, com até duas casas. */
    public static boolean cargaValida(BigDecimal carga) {
        return carga != null && carga.signum() >= 0 && carga.compareTo(CARGA_MAXIMA) <= 0 && carga.stripTrailingZeros().scale() <= 2;
    }

    /** Na maior carga, precisa haver carga; nas repetições, pelo menos a carga definida do campeonato. */
    public static boolean atendeACarga(Criterio criterio, BigDecimal definida, BigDecimal carga) {
        return criterio == Criterio.CARGA ? carga.signum() > 0 : carga.compareTo(definida) >= 0;
    }

    /** A melhor marca de quem tem mais de uma: pelo que vale e, no empate, pela outra medida. */
    public static Optional<Marca> melhor(Criterio criterio, Collection<Marca> validadas) {
        Comparator<Marca> carga = Comparator.comparing(Marca::cargaKg);
        Comparator<Marca> repeticoes = Comparator.comparingInt(Marca::repeticoes);
        return validadas.stream().max(criterio == Criterio.CARGA ? carga.thenComparing(repeticoes) : repeticoes.thenComparing(carga));
    }

    /** Empate (só no que vale) divide a colocação: 1, 1, 3. */
    public static <K> Map<K, Integer> posicoes(Criterio criterio, Map<K, Marca> marcas) {
        Comparator<Marca> vale = criterio == Criterio.CARGA ? Comparator.comparing(Marca::cargaKg)
                : Comparator.comparingInt(Marca::repeticoes);
        return marcas.entrySet().stream().collect(Collectors.toMap(Map.Entry::getKey,
                e -> 1 + (int) marcas.values().stream().filter(m -> vale.compare(m, e.getValue()) > 0).count()));
    }

    /** Categoria da classificação separada; sem sexo (ou outro) no cadastro, só a geral (nulo). */
    public static String categoria(Sexo sexo) {
        return sexo == Sexo.MASCULINO || sexo == Sexo.FEMININO ? sexo.name() : null;
    }
}
