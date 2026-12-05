package br.com.treinos.api.listadeespera;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;

class ListaDeEsperaTest {

    @ParameterizedTest
    @CsvSource(nullValues = "nulo", value = {
            "'(45) 99999-9999', 5545999999999",
            "'+55 45 99999-9999', 5545999999999",
            "5545999999999, 5545999999999",
            "'(45) 3333-4444', 554533334444",
            "'(55) 99999-9999', 5555999999999",
            "'55 55 99999-9999', 5555999999999",
            "'(01) 99999-9999', nulo",
            "123, nulo",
            "'+1 202 555 0100 99', nulo",
            "'', nulo"})
    void whatsappViraSoDigitosCom55(String bruto, String esperado) {
        assertThat(ListaDeEspera.whatsapp(bruto)).isEqualTo(esperado);
    }
}
