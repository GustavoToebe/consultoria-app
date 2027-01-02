package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.cardio.CardioDtos;
import br.com.treinos.api.cardio.CardioService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Só dados inventados. */
class FerramentasDeCardioTest {

    private final AlunosDoEscopo escopo = mock(AlunosDoEscopo.class);
    private final CardioService cardios = mock(CardioService.class);
    private final FerramentaDoAgente ferramenta = new FerramentasDeCardio(escopo, cardios).ferramentas().getFirst();

    @AfterEach
    void sair() {
        SecurityContextHolder.clearContext();
    }

    private static void entrar(String... permissoes) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("fictício", null,
                Stream.of(permissoes).map(p -> new SimpleGrantedAuthority("PERM_" + p)).toList()));
    }

    @Test
    void soComRegistroLer() {
        entrar("ALUNO_LER", "ALUNO_SENSIVEL_LER");
        assertThat(ferramenta.permitida().getAsBoolean()).isFalse();
        entrar("ALUNO_LER", "REGISTRO_LER");
        assertThat(ferramenta.permitida().getAsBoolean()).isTrue();
    }

    @Test
    void naoDevolveBatimentoCaloriasNemEsforcoMesmoComAPermissaoSensivel() {
        entrar("ALUNO_LER", "REGISTRO_LER", "ALUNO_SENSIVEL_LER");
        UUID aluno = UUID.randomUUID();
        var registro = new CardioDtos.Registro(UUID.randomUUID(), LocalDate.of(2026, 12, 21), "ESTEIRA", null, null, null, null,
                null, 1800, 5000, new BigDecimal("2.5"), new BigDecimal("7"), 33, 151, 420, 8, false, Instant.now());
        when(cardios.paraTreinador(any(), any(), any()))
                .thenReturn(List.of(new CardioDtos.DoTreinador(registro, false, null, false, null, false)));

        JsonNode r = ferramenta.executor().executar(Dados.objeto().put("alunoId", aluno.toString()), new ContextoDoAgente(null, ""));

        verify(escopo).exigir(aluno);
        assertThat(r.path("cardios").get(0).propertyNames())
                .containsExactlyInAnyOrder("data", "tipo", "tempo", "doPlano", "distanciaMetros", "ritmo");
        assertThat(r.path("cardios").get(0).path("tempo").asString()).isEqualTo("30:00");
        assertThat(r.path("cardios").get(0).path("ritmo").asString()).isEqualTo("6:00 min/km");
    }

    @Test
    void ritmoNasUnidadesDoApp() {
        assertThat(FerramentasDeCardio.ritmo("BIKE", 3600, 24500)).isEqualTo("24,5 km/h");
        assertThat(FerramentasDeCardio.ritmo("REMO", 500, 2000)).isEqualTo("2:05 /500 m");
        assertThat(FerramentasDeCardio.ritmo("NATACAO", 1800, 1500)).isEqualTo("2:00 /100 m");
        assertThat(FerramentasDeCardio.ritmo("ELIPTICO", 1800, 5000)).isNull();
    }
}
