package br.com.treinos.api.exames;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class RegrasDoExameTest {

    @Test
    void numeroAceitaVirgulaPontoENegativo() {
        assertThat(RegrasDoExame.numero("13,5")).isEqualByComparingTo("13.5");
        assertThat(RegrasDoExame.numero("13.5")).isEqualByComparingTo("13.5");
        assertThat(RegrasDoExame.numero(" 92 ")).isEqualByComparingTo("92");
        assertThat(RegrasDoExame.numero("-2")).isEqualByComparingTo("-2");
        assertThat(RegrasDoExame.numero("1.234,5")).isEqualByComparingTo(new BigDecimal("1234.5"));
        assertThat(RegrasDoExame.numero("0.500")).isNull();
    }

    @Test
    void numeroNaoInventaValorParaTextoOuAmbiguidade() {
        assertThat(RegrasDoExame.numero("Ausente")).isNull();
        assertThat(RegrasDoExame.numero("< 0,5")).isNull();
        assertThat(RegrasDoExame.numero("4.500")).isNull();
        assertThat(RegrasDoExame.numero("")).isNull();
        assertThat(RegrasDoExame.numero(null)).isNull();
        assertThat(RegrasDoExame.numero("99999999999999")).isNull();
    }

    @Test
    void chaveDoNomeIgnoraAcentoCaixaEEspacos() {
        assertThat(RegrasDoExame.chaveDoNome("  Colesterol   HDL ")).isEqualTo("colesterol hdl");
        assertThat(RegrasDoExame.chaveDoNome("Glicose em Jejum")).isEqualTo(RegrasDoExame.chaveDoNome("glicóse em jejum"));
    }

    @Test
    void tipoDoArquivoVemDaAssinaturaENaoDoNome() {
        assertThat(RegrasDoExame.tipoDoArquivo("%PDF-1.7 ficticio".getBytes(java.nio.charset.StandardCharsets.UTF_8))).isEqualTo("PDF");
        assertThat(RegrasDoExame.tipoDoArquivo(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00, 0x01})).isEqualTo("JPEG");
        assertThat(RegrasDoExame.tipoDoArquivo("<html>".getBytes(java.nio.charset.StandardCharsets.UTF_8))).isNull();
        assertThat(RegrasDoExame.tipoDoArquivo(new byte[] {1, 2})).isNull();
        assertThat(RegrasDoExame.extensao("PDF")).isEqualTo("pdf");
        assertThat(RegrasDoExame.contentType("JPEG")).isEqualTo("image/jpeg");
    }

    @Test
    void textoAparaEVazioViraNulo() {
        assertThat(RegrasDoExame.texto("  Lab  ")).isEqualTo("Lab");
        assertThat(RegrasDoExame.texto("   ")).isNull();
        assertThat(RegrasDoExame.texto(null)).isNull();
    }
}
