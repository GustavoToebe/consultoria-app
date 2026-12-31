package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.gamificacao.GamificacaoDtos.DoAluno;
import br.com.treinos.api.gamificacao.GamificacaoDtos.EmblemaDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Historico;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Modo;
import br.com.treinos.api.gamificacao.GamificacaoDtos.PatenteDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Resumo;
import br.com.treinos.api.gamificacao.GamificacaoDtos.SequenciaDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.TemporadaDto;
import br.com.treinos.api.gamificacao.GamificacaoService;
import br.com.treinos.api.gamificacao.regras.EstiloDoElo;
import br.com.treinos.api.retorno.RetornoProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class FerramentasDeModulosTest {

    @AfterEach
    void limpar() {
        SecurityContextHolder.clearContext();
    }

    private static boolean concluidos(boolean retornoLigado) {
        return new FerramentasDeModulos(null, null, null, null, null, null, null, null, null, null, null, null,
                new RetornoProperties(retornoLigado)).ferramentas().stream()
                .filter(f -> f.nome().equals("ver_treinos_concluidos")).findFirst().orElseThrow().permitida().getAsBoolean();
    }

    @Test
    void gamificacaoDizQuandoXpEPatenteSaoDaTemporada() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("fictício", null,
                List.of(new SimpleGrantedAuthority("PERM_ALUNO_LER"))));
        var temporada = new TemporadaDto(20271, "Temporada fictícia", LocalDate.of(2027, 1, 4), LocalDate.of(2027, 4, 4), 30);

        var naTemporada = gamificacaoCom(temporada);

        assertThat(naTemporada.path("temporada").asString()).isEqualTo("Temporada fictícia (2027-01-04 a 2027-04-04)");
        assertThat(naTemporada.path("xpEEloSao").asString()).contains("desta temporada");
        var antes = gamificacaoCom(null);
        assertThat(antes.has("temporada")).isFalse();
        assertThat(antes.has("xpEEloSao")).isFalse();
    }

    @Test
    void gamificacaoNaoListaEmblemaDeCardio() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("fictício", null,
                List.of(new SimpleGrantedAuthority("PERM_ALUNO_LER"))));

        var r = gamificacaoCom(null, emblema("CARDIO", "Cinco de uma vez"), emblema("TREINO", "Emblema de treino"));

        assertThat(r.toString()).contains("Emblema de treino").doesNotContain("Cinco de uma vez");
    }

    private static EmblemaDto emblema(String familia, String titulo) {
        return new EmblemaDto(titulo, familia, 1, "COMUM", titulo, "", 0, Instant.parse("2027-01-10T12:00:00Z"), 1, 1);
    }

    private static JsonNode gamificacaoCom(TemporadaDto temporada, EmblemaDto... emblemas) {
        var gamificacao = mock(GamificacaoService.class);
        var patente = new PatenteDto("PRATA", "Prata", 1, 150, 325L);
        when(gamificacao.doAluno(any(), eq(false))).thenReturn(new DoAluno(new Resumo(true, false, 200, patente, null,
                new SequenciaDto(1, 2, 0), false, true, true, temporada == null ? Modo.PERMANENTE : Modo.TEMPORADA, temporada, null, null, false, EstiloDoElo.LAPIDADO, List.of(EstiloDoElo.LAPIDADO)),
                List.of(emblemas), new Historico(null, List.of())));
        var ferramenta = new FerramentasDeModulos(mock(AlunosDoEscopo.class), gamificacao, null, null, null, null, null, null, null,
                null, null, null, new RetornoProperties(false)).ferramentas().stream()
                .filter(f -> f.nome().equals("ver_gamificacao_aluno")).findFirst().orElseThrow();
        return ferramenta.executor().executar(Dados.objeto().put("alunoId", UUID.randomUUID().toString()),
                new ContextoDoAgente(null, ""));
    }

    @Test
    void treinosConcluidosSomemComOConcluirTreinoDesligado() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("fictício", null,
                List.of(new SimpleGrantedAuthority("PERM_REGISTRO_LER"), new SimpleGrantedAuthority("PERM_ALUNO_LER"))));
        assertThat(concluidos(true)).isTrue();
        assertThat(concluidos(false)).isFalse();
    }
}
