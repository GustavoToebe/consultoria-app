package br.com.treinos.api.consultoria;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.Papel;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.RegraDeProgressao;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.TipoDeSerie;
import org.junit.jupiter.api.Test;
import java.util.ArrayList;
import java.util.List;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ConfiguracaoConsultoriaTest {

    private static final ConfiguracaoConsultoria PADRAO = ConfiguracaoConsultoria.padrao();

    private static ConfiguracaoConsultoria com(TipoDeSerie extra) {
        List<TipoDeSerie> tipos = new ArrayList<>(PADRAO.tipos());
        tipos.add(extra);
        return new ConfiguracaoConsultoria(tipos, PADRAO.tecnicas(), PADRAO.combinacoes(), PADRAO.arredondamentoKg(),
                PADRAO.instrucoesTreino(), PADRAO.rodapePdf());
    }

    private static TipoDeSerie tipo(Papel papel, Boolean somenteGuia) {
        return new TipoDeSerie("EXTRA", "Extra", papel, null, null, null, null, null, somenteGuia);
    }

    @Test
    void aquecimentoEPreparacaoSaoSempreOpcionaisEOSomenteGuiaGravadoNaoDecideNada() {
        for (Boolean gravado : new Boolean[] {null, true, false}) {
            assertThat(tipo(Papel.AQUECIMENTO, gravado).preparatorio()).isTrue();
            assertThat(tipo(Papel.PREPARACAO, gravado).preparatorio()).isTrue();
            for (Papel p : List.of(Papel.TRABALHO, Papel.POS_TRABALHO, Papel.OUTRO)) {
                assertThat(tipo(p, gravado).preparatorio()).isFalse();
                // O campo antigo é lido sem erro em qualquer papel.
                assertThatNoException().isThrownBy(() -> ConfiguracaoConsultoria.validar(com(tipo(p, gravado))));
            }
        }
    }

    @Test
    void corDoTipoEhOpcionalValidaEFicaForaDoJsonQuandoNula() {
        tools.jackson.databind.json.JsonMapper json = tools.jackson.databind.json.JsonMapper.builder().build();
        // Sem cor: a chave não sai (o pacote offline dos apps instalados recusa chave desconhecida).
        assertThat(json.writeValueAsString(PADRAO.tipos().get(0))).doesNotContain("\"cor\"");
        TipoDeSerie comCor = new TipoDeSerie("EXTRA", "Extra", Papel.OUTRO, null, null, null, null, null, null, "#1A2B3C");
        assertThat(json.writeValueAsString(comCor)).contains("\"cor\":\"#1A2B3C\"");
        assertThatNoException().isThrownBy(() -> ConfiguracaoConsultoria.validar(com(comCor)));
        for (String ruim : List.of("vermelho", "#12345", "#GGGGGG", "123456", "#1234567")) {
            TipoDeSerie t = new TipoDeSerie("EXTRA", "Extra", Papel.OUTRO, null, null, null, null, null, null, ruim);
            assertThatThrownBy(() -> ConfiguracaoConsultoria.validar(com(t)))
                    .isInstanceOf(BadRequestException.class).hasMessageContaining("#RRGGBB");
        }
    }

    @Test
    void regraDeProgressaoAusenteVaiParaAtingirTopoEJsonAntigoLe() {
        assertThat(PADRAO.regraDeProgressaoEfetiva()).isEqualTo(RegraDeProgressao.ATINGIR_TOPO);
        tools.jackson.databind.json.JsonMapper json = tools.jackson.databind.json.JsonMapper.builder().build();
        String antigo = json.writeValueAsString(PADRAO);
        ConfiguracaoConsultoria lida = json.readValue(antigo.replace(",\"regraDeProgressao\":null", ""),
                ConfiguracaoConsultoria.class);
        assertThat(lida.regraDeProgressao()).isNull();
        assertThat(lida.regraDeProgressaoEfetiva()).isEqualTo(RegraDeProgressao.ATINGIR_TOPO);
        assertThat(lida.tipos()).isEqualTo(PADRAO.tipos());
        ConfiguracaoConsultoria nova = json.readValue("{\"tipos\":" + json.writeValueAsString(PADRAO.tipos())
                + ",\"regraDeProgressao\":\"SUPERAR_VOLUME\"}", ConfiguracaoConsultoria.class);
        assertThat(nova.regraDeProgressaoEfetiva()).isEqualTo(RegraDeProgressao.SUPERAR_VOLUME);
        // JSON de tipo sem o campo continua lido.
        TipoDeSerie semCampo = json.readValue("{\"codigo\":\"A\",\"nome\":\"A\",\"papel\":\"AQUECIMENTO\"}", TipoDeSerie.class);
        assertThat(semCampo.somenteGuia()).isNull();
        assertThat(semCampo.preparatorio()).isTrue();
    }
}