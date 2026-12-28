package br.com.treinos.api.comunidade;

import br.com.treinos.api.alunos.Sexo;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static br.com.treinos.api.comunidade.RegrasDoCampeonato.Criterio.CARGA;
import static br.com.treinos.api.comunidade.RegrasDoCampeonato.Criterio.REPETICOES;
import static org.assertj.core.api.Assertions.assertThat;

class RegrasDoCampeonatoTest {

    private static RegrasDoCampeonato.Marca marca(String carga, int repeticoes) {
        return new RegrasDoCampeonato.Marca(UUID.randomUUID(), new BigDecimal(carga), repeticoes);
    }

    @Test
    void envioValeAteOUltimoInstanteDoDiaEmBrasilia() {
        LocalDate inicio = LocalDate.of(2026, 3, 1);
        LocalDate fim = LocalDate.of(2026, 3, 10);
        // 23:59:59 do dia 10 em Brasília já é dia 11 em UTC.
        assertThat(RegrasDoCampeonato.aceitaEnvio(Instant.parse("2026-03-11T02:59:59Z"), inicio, fim)).isTrue();
        assertThat(RegrasDoCampeonato.aceitaEnvio(Instant.parse("2026-03-11T03:00:00Z"), inicio, fim)).isFalse();
        assertThat(RegrasDoCampeonato.aceitaEnvio(Instant.parse("2026-03-01T03:00:00Z"), inicio, fim)).isTrue();
        assertThat(RegrasDoCampeonato.aceitaEnvio(Instant.parse("2026-03-01T02:59:59Z"), inicio, fim)).isFalse();
    }

    @Test
    void encerrarEsperaAlgunsMinutosDepoisDoPrazo() {
        LocalDate fim = LocalDate.of(2026, 3, 10);
        assertThat(RegrasDoCampeonato.podeEncerrar(Instant.parse("2026-03-11T03:04:59Z"), fim)).isFalse();
        assertThat(RegrasDoCampeonato.podeEncerrar(Instant.parse("2026-03-11T03:05:00Z"), fim)).isTrue();
    }

    @Test
    void cargaPrecisaSerValidaEAtenderAoCriterio() {
        assertThat(List.of("0", "999.99", "102.50")).allMatch(c -> RegrasDoCampeonato.cargaValida(new BigDecimal(c)));
        assertThat(List.of("-1", "1000", "10.005")).noneMatch(c -> RegrasDoCampeonato.cargaValida(new BigDecimal(c)));
        assertThat(RegrasDoCampeonato.cargaValida(null)).isFalse();
        assertThat(RegrasDoCampeonato.atendeACarga(CARGA, null, BigDecimal.ZERO)).isFalse();
        assertThat(RegrasDoCampeonato.atendeACarga(REPETICOES, new BigDecimal("80"), new BigDecimal("79.5"))).isFalse();
        assertThat(RegrasDoCampeonato.atendeACarga(REPETICOES, new BigDecimal("80"), new BigDecimal("80.00"))).isTrue();
    }

    @Test
    void melhorMarcaEEmpateDividemAColocacao() {
        var pesada = marca("100", 1);
        var repetida = marca("80", 12);
        assertThat(RegrasDoCampeonato.melhor(CARGA, List.of(pesada, repetida))).contains(pesada);
        assertThat(RegrasDoCampeonato.melhor(REPETICOES, List.of(pesada, repetida))).contains(repetida);
        assertThat(RegrasDoCampeonato.melhor(CARGA, List.of())).isEmpty();
        // Na maior carga, a repetição a mais não desempata; 100 e 100.00 são a mesma marca.
        assertThat(RegrasDoCampeonato.posicoes(CARGA, Map.of("a", marca("100", 1), "b", marca("100.00", 3), "c", marca("90", 9))))
                .containsOnly(Map.entry("a", 1), Map.entry("b", 1), Map.entry("c", 3));
        assertThat(RegrasDoCampeonato.posicoes(REPETICOES, Map.of("a", marca("80", 10), "b", marca("90", 8))))
                .containsOnly(Map.entry("a", 1), Map.entry("b", 2));
    }

    @Test
    void semSexoNoCadastroSoAGeral() {
        assertThat(RegrasDoCampeonato.categoria(Sexo.FEMININO)).isEqualTo("FEMININO");
        assertThat(RegrasDoCampeonato.categoria(null)).isNull();
    }
}
