package br.com.treinos.api.web;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class EmailsTest {

    @Test
    void mascararMostraSoAPrimeiraLetraEODominio() {
        assertThat(Emails.mascarar(" Maria.Silva@Exemplo.com ")).isEqualTo("m***@exemplo.com");
        assertThat(Emails.mascarar("a@b.co")).isEqualTo("a***@b.co");
        assertThat(Emails.mascarar("sem-arroba")).isEqualTo("***");
        assertThat(Emails.mascarar("@sem-nome.com")).isEqualTo("***");
        assertThat(Emails.mascarar(null)).isEqualTo("***");
    }
}
