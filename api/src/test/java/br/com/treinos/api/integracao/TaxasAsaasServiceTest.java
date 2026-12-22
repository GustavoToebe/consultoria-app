package br.com.treinos.api.integracao;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

/** Leitura do corpo da Central (contrato 6.9): centavos e milésimos sem ponto flutuante, prazo nulo preservado, linha ruim descartada. */
class TaxasAsaasServiceTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static java.util.Optional<TaxasAsaasService.Tabela> ler(String corpo) {
        return TaxasAsaasService.interpretar(JSON.readTree(corpo));
    }

    @Test
    void convertePraCentavosEMilesimosEPreservaPrazoNulo() {
        var tabela = ler("""
                {"aviso":"Valores do Asaas.","atualizadoEm":"2026-12-14T15:30:00Z","campoNovo":1,"taxas":[
                 {"codigo":"PIX","descricao":"Pix recebido","valorFixo":1.99,"percentual":0,"unidade":"por transação","franquiaMensal":null,"prazoDias":null},
                 {"codigo":"CREDITO_1X","descricao":"Cartão 1x","valorFixo":0.49,"percentual":2.995,"unidade":"por transação","prazoDias":30},
                 {"codigo":"PIX_SAIDA","descricao":"Pix enviado","valorFixo":0.00,"percentual":0,"unidade":"por transferência","franquiaMensal":30,"prazoDias":0}]}""")
                .orElseThrow();

        assertThat(tabela.aviso()).isEqualTo("Valores do Asaas.");
        assertThat(tabela.taxas()).hasSize(3);
        var pix = tabela.taxas().get(0);
        assertThat(pix.valorFixoCentavos()).isEqualTo(199L);
        assertThat(pix.percentualMilesimos()).isZero();
        assertThat(pix.prazoDias()).isNull();
        var cartao = tabela.taxas().get(1);
        assertThat(cartao.valorFixoCentavos()).isEqualTo(49L);
        assertThat(cartao.percentualMilesimos()).isEqualTo(2995);
        assertThat(cartao.prazoDias()).isEqualTo(30);
        var saida = tabela.taxas().get(2);
        assertThat(saida.franquiaMensal()).isEqualTo(30);
        assertThat(saida.prazoDias()).isZero();
    }

    @Test
    void linhaForaDoContratoSomeEFalhaSeNaoSobraNenhuma() {
        var tabela = ler("""
                {"taxas":[{"codigo":"PIX","valorFixo":"1,99","percentual":0},
                          {"codigo":"BOLETO","valorFixo":-1,"percentual":0},
                          {"codigo":"TED","valorFixo":3.45,"percentual":0,"prazoDias":9999}]}""").orElseThrow();
        assertThat(tabela.taxas()).extracting(TaxasAsaasService.Taxa::codigo).containsExactly("TED");
        assertThat(tabela.taxas().get(0).prazoDias()).isNull();

        assertThat(ler("{\"taxas\":[]}")).isEmpty();
        assertThat(ler("{\"outra\":1}")).isEmpty();
        assertThat(ler("[]")).isEmpty();
    }
}
