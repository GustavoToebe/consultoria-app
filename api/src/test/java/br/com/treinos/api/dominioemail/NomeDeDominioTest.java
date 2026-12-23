package br.com.treinos.api.dominioemail;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class NomeDeDominioTest {

    @Test
    void normalizaEAceitaSoDominioDeVerdade() {
        assertThat(NomeDeDominio.normalizar("  Mail.Suamarca.COM.br. ")).isEqualTo("mail.suamarca.com.br");
        assertThat(NomeDeDominio.normalizar(null)).isEmpty();
        for (String bom : new String[] {"suamarca.com.br", "mail.suamarca.com", "xn--academia-jsa.com.br", "a-b.fit"}) {
            assertThat(NomeDeDominio.valido(bom)).as(bom).isTrue();
        }
        for (String ruim : new String[] {"", "suamarca", "http://suamarca.com", "a@suamarca.com", "suamarca.com/x", "-a.com",
                "a-.com", "a..com", "a b.com", "127.0.0.1", "localhost", "com.br", "org.br", "gmail.com", "hotmail.com",
                "maçã.com.br", "%.com", "a_b.com", "a".repeat(64) + ".com", ("a".repeat(60) + ".").repeat(5) + "com"}) {
            assertThat(NomeDeDominio.valido(ruim)).as(ruim).isFalse();
        }
    }

    @Test
    void enderecoEhSoAParteAntesDoArroba() {
        for (String bom : new String[] {"contato", "nao-responda", "a", "time.silva_1"}) {
            assertThat(NomeDeDominio.enderecoValido(bom)).as(bom).isTrue();
        }
        for (String ruim : new String[] {"", ".a", "a.", "a..b", "a@b", "a b", "a<b>", "joão", "a".repeat(65)}) {
            assertThat(NomeDeDominio.enderecoValido(ruim)).as(ruim).isFalse();
        }
    }

    @Test
    void dominiosDaPlataformaEOsDeCimaEDeBaixoFicamReservados() {
        var daPlataforma = NomeDeDominio.daPlataforma("Time <nao-responda@envio.plataforma.com.br>", "https://app.outra.com:8088");
        for (String reservado : new String[] {"overtraining.app", "mail.overtraining.app", "resend.dev",
                "envio.plataforma.com.br", "a.envio.plataforma.com.br", "plataforma.com.br", "app.outra.com", "outra.com"}) {
            assertThat(NomeDeDominio.reservado(reservado, daPlataforma)).as(reservado).isTrue();
        }
        for (String livre : new String[] {"meuovertraining.app", "overtraining.app.br", "suamarca.com.br", "xoutra.com"}) {
            assertThat(NomeDeDominio.reservado(livre, daPlataforma)).as(livre).isFalse();
        }
        assertThat(NomeDeDominio.daPlataforma("", "http://localhost:8088")).doesNotContain("localhost");
    }
}
