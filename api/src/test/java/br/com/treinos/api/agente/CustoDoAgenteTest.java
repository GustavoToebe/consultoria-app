package br.com.treinos.api.agente;

import br.com.treinos.api.agente.ferramentas.CatalogoDeFerramentas;
import br.com.treinos.api.web.ValidacaoException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CustoDoAgenteTest {

    private static AgenteProperties props(String base) {
        AgenteProperties p = new AgenteProperties();
        p.setCustoBaseCreditoUsd(new BigDecimal(base));
        return p;
    }

    @Test
    void usoPequenoCustaUmCredito() {
        assertThat(CustoDoAgente.creditos(new UsoDoProvedor(100, 10, 0, 0), props("0.001"))).isEqualTo(1);
        assertThat(CustoDoAgente.creditos(UsoDoProvedor.ZERO, props("0.001"))).isEqualTo(1);
    }

    @Test
    void usoGrandeArredondaParaCima() {
        // 100 mil de entrada = 0,01 USD e 1 milhão de saída = 0,50 USD: 0,51 / 0,25 = 2,04, que sobe para 3
        var uso = new UsoDoProvedor(100_000, 1_000_000, 0, 0);
        assertThat(CustoDoAgente.creditos(uso, props("0.25"))).isEqualTo(3);
    }

    @Test
    void cadaChamadaEhCobradaNoPrecoDoModeloQueRodou() {
        AgenteProperties p = props("0.001");
        var uso = new UsoDoProvedor(1000, 200, 0, 0);
        // 0,0002 USD na conversa + 0,004 no plano (2 e 10 por milhão) = 4,2 créditos, um arredondamento só
        var soma = CustoDoAgente.usd(uso, ModeloDoOver.HAIKU).add(CustoDoAgente.usd(uso, ModeloDoOver.SONNET));
        assertThat(CustoDoAgente.creditos(soma, p)).isEqualTo(5);
        assertThat(CustoDoAgente.usd(uso, ModeloDoOver.OPUS)).isEqualByComparingTo("0.008");
        var cache = new UsoDoProvedor(0, 0, 1_000_000, 1_000_000);
        assertThat(CustoDoAgente.usd(cache, ModeloDoOver.SONNET)).isEqualByComparingTo("2.60");
        assertThat(CustoDoAgente.usd(cache, ModeloDoOver.OPUS)).isEqualByComparingTo("5.20");
    }

    @Test
    void haikuAcimaDeCemMilTokensDePromptCustaCincoVezesMais() {
        assertThat(CustoDoAgente.usd(new UsoDoProvedor(100_000, 0, 0, 0), ModeloDoOver.HAIKU)).isEqualByComparingTo("0.01");
        // o que veio do cache também conta no tamanho do prompt
        assertThat(CustoDoAgente.usd(new UsoDoProvedor(1, 1000, 60_000, 40_000), ModeloDoOver.HAIKU)).isEqualByComparingTo("0.0305005");
        // só o Haiku tem a faixa de prompt longo
        assertThat(CustoDoAgente.usd(new UsoDoProvedor(200_000, 0, 0, 0), ModeloDoOver.SONNET)).isEqualByComparingTo("0.40");
    }

    @Test
    void cadaForcaTemOModeloEOEsforcoDela() {
        var motores = new MotoresDoOver();
        var rapido = ForcaDoOver.RAPIDO;
        var equilibrado = ForcaDoOver.EQUILIBRADO;
        var forte = ForcaDoOver.FORTE;
        var haiku = new MotoresDoOver.Motor(ModeloDoOver.HAIKU, "high");
        assertThat(motores.motor(rapido, MotoresDoOver.Uso.CONVERSA)).isEqualTo(haiku);
        assertThat(motores.motor(rapido, MotoresDoOver.Uso.PLANO)).isEqualTo(new MotoresDoOver.Motor(ModeloDoOver.SONNET, "low"));
        assertThat(motores.motor(rapido, MotoresDoOver.Uso.POST)).isEqualTo(haiku);
        assertThat(motores.motor(equilibrado, MotoresDoOver.Uso.CONVERSA)).isEqualTo(haiku);
        var medio = new MotoresDoOver.Motor(ModeloDoOver.SONNET, "medium");
        assertThat(motores.motor(equilibrado, MotoresDoOver.Uso.PLANO)).isEqualTo(medio);
        assertThat(motores.motor(equilibrado, MotoresDoOver.Uso.POST)).isEqualTo(medio);
        assertThat(motores.motor(forte, MotoresDoOver.Uso.CONVERSA)).isEqualTo(medio);
        var opus = new MotoresDoOver.Motor(ModeloDoOver.OPUS, "medium");
        assertThat(motores.motor(forte, MotoresDoOver.Uso.PLANO)).isEqualTo(opus);
        assertThat(motores.motor(forte, MotoresDoOver.Uso.POST)).isEqualTo(opus);
        // treino e dieta nunca no Haiku
        assertThat(ForcaDoOver.values()).allSatisfy(f ->
                assertThat(motores.motor(f, MotoresDoOver.Uso.PLANO).modelo()).isNotEqualTo(ModeloDoOver.HAIKU));
        assertThat(ModeloDoOver.values()).extracting(ModeloDoOver::id)
                .containsExactly("claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6");
    }

    @Test
    void qualquerFerramentaQueMexaEmTreinoOuDietaTiraAConversaDoHaiku() {
        assertThat(CatalogoDeFerramentas.DE_PLANO).contains("ler_plano_treino", "ler_plano_dieta", "montar_plano_treino",
                "montar_plano_dieta", "substituir_exercicio_treino", "remover_exercicio_treino", "ajustar_series_exercicio",
                "substituir_item_refeicao", "definir_agua_dieta", "definir_orientacao_dieta").doesNotContain("buscar_alunos");
    }

    @Test
    void oServidorSoAceitaONomeDaForca() {
        assertThat(ForcaDoOver.ler(null)).isNull();
        assertThat(ForcaDoOver.ler("FORTE")).isEqualTo(ForcaDoOver.FORTE);
        assertThatThrownBy(() -> ForcaDoOver.ler("claude-opus-5-6")).isInstanceOf(ValidacaoException.class);
        assertThatThrownBy(() -> ForcaDoOver.ler("")).isInstanceOf(ValidacaoException.class);
    }

    @Test
    void aMensagemParaQuandoOGastoChegaAoReservado() {
        AgenteProperties p = props("0.001");
        assertThat(CustoDoAgente.atingiu(new BigDecimal("0.0002"), 1, p)).isFalse();
        assertThat(CustoDoAgente.atingiu(new BigDecimal("0.001"), 1, p)).isTrue();
        assertThat(CustoDoAgente.atingiu(new BigDecimal("0.19"), 200, p)).isFalse();
    }

    @Test
    void usoSomaTodasAsParcelas() {
        var a = new UsoDoProvedor(1, 2, 3, 4);
        var b = new UsoDoProvedor(10, 20, 30, 40);
        assertThat(a.mais(b)).isEqualTo(new UsoDoProvedor(11, 22, 33, 44));
    }
}
