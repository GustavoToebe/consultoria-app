package br.com.treinos.api.execucao;

import br.com.treinos.api.execucao.dto.ExecucaoDtos.AjusteDoAparelho;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.AnilhaNoSuporte;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.EtapaRegistrada;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.MontagemDoAparelho;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.PerfilDeResistencia;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.SuporteDeAnilhas;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Mesmos casos de {@code app/src/dominio/aparelho.test.ts}. */
class RegrasDeMontagemTest {

    private static SuporteDeAnilhas suporte(String kg, int quantidade) {
        return new SuporteDeAnilhas("Superior", List.of(new AnilhaNoSuporte(new BigDecimal(kg), quantidade)));
    }

    private static final List<SuporteDeAnilhas> LADO = List.of(suporte("20", 1), suporte("20", 1), suporte("17.5", 1));

    private static MontagemDoAparelho montagem(List<SuporteDeAnilhas> esquerdo, List<SuporteDeAnilhas> direito) {
        return new MontagemDoAparelho("a1", "Inclinado A", List.of(new AjusteDoAparelho("Banco", 4, 8)), esquerdo, direito, null);
    }

    @Test
    void comOsDoisLadosACargaEhOTotal() {
        MontagemDoAparelho m = montagem(LADO, LADO);
        assertThat(RegrasDeMontagem.valida(m)).isTrue();
        assertThat(RegrasDeMontagem.temAnilhas(m)).isTrue();
        assertThat(RegrasDeMontagem.cargaConfere(new BigDecimal("115.00"), m)).isTrue();
        assertThat(RegrasDeMontagem.cargaConfere(new BigDecimal("57.5"), m)).isFalse();
        assertThat(RegrasDeMontagem.cargaConfere(null, m)).isFalse();
    }

    @Test
    void comUmLadoSoOuSemAnilhasNaoHaTotalParaConferir() {
        assertThat(RegrasDeMontagem.cargaConfere(null, montagem(LADO, List.of()))).isTrue();
        assertThat(RegrasDeMontagem.temAnilhas(montagem(List.of(), List.of()))).isFalse();
        assertThat(RegrasDeMontagem.cargaConfere(new BigDecimal("60"), montagem(List.of(), List.of()))).isTrue();
    }

    /** Mesmos casos de {@code montagemDasEtapas} em {@code app/src/dominio/montagemNasEtapas.test.ts}. */
    @Test
    void nasEtapasAsAnilhasValemEnquantoHaPorFazerOuAlgumaFeitaUsaOTotal() {
        MontagemDoAparelho m = montagem(LADO, LADO);
        assertThat(RegrasDeMontagem.etapasConferem(List.of(), 2, m)).isTrue();
        assertThat(RegrasDeMontagem.etapasConferem(List.of(feita(1, "100")), 2, m)).isTrue();
        assertThat(RegrasDeMontagem.etapasConferem(List.of(feita(1, "100"), feita(2, "115.00")), 2, m)).isTrue();
        assertThat(RegrasDeMontagem.etapasConferem(List.of(feita(1, "100"), feita(2, "100")), 2, m)).isFalse();
        assertThat(RegrasDeMontagem.etapasConferem(List.of(feita(1, null), feita(2, null)), 2, m)).isFalse();
        assertThat(RegrasDeMontagem.etapasConferem(List.of(feita(1, "1"), feita(2, "1")), 2, montagem(LADO, List.of()))).isTrue();
    }

    private static EtapaRegistrada feita(int posicao, String carga) {
        return new EtapaRegistrada(posicao, 3, carga == null ? null : new BigDecimal(carga), "FEITA");
    }

    @Test
    void perfilDeResistenciaPedeIdentificadorENomeCurto() {
        assertThat(RegrasDeMontagem.valida(comPerfil(new PerfilDeResistencia("p5", "5")))).isTrue();
        assertThat(RegrasDeMontagem.valida(comPerfil(new PerfilDeResistencia(null, "5")))).isFalse();
        assertThat(RegrasDeMontagem.valida(comPerfil(new PerfilDeResistencia("p5", " ")))).isFalse();
        assertThat(RegrasDeMontagem.valida(comPerfil(new PerfilDeResistencia("p5", "x".repeat(21))))).isFalse();
    }

    private static MontagemDoAparelho comPerfil(PerfilDeResistencia perfil) {
        return new MontagemDoAparelho("a1", "A", List.of(), List.of(), List.of(), perfil);
    }

    @Test
    void foraDosLimitesNaoVale() {
        assertThat(RegrasDeMontagem.valida(null)).isFalse();
        assertThat(RegrasDeMontagem.valida(new MontagemDoAparelho("a1", " ", List.of(), List.of(), List.of(), null))).isFalse();
        assertThat(RegrasDeMontagem.valida(new MontagemDoAparelho("a1", "A", null, List.of(), List.of(), null))).isFalse();
        assertThat(RegrasDeMontagem.valida(new MontagemDoAparelho("a1", "A", List.of(new AjusteDoAparelho("Banco", 9, 8)), List.of(), List.of(), null))).isFalse();
        assertThat(RegrasDeMontagem.valida(montagem(List.of(suporte("0", 1)), List.of()))).isFalse();
        assertThat(RegrasDeMontagem.valida(montagem(List.of(suporte("20", 21)), List.of()))).isFalse();
        assertThat(RegrasDeMontagem.valida(montagem(List.of(suporte("1000", 3)), List.of()))).isFalse();
    }
}
