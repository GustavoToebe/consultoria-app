package br.com.treinos.api.listadeespera;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class ListaDeEsperaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private JdbcTemplate banco;
    @Autowired private ListaDeEsperaRepositorio repositorio;

    @Test
    void limpezaApagaQuemEstaParadoHaMaisDe12Meses() {
        String velho = gravar("lista-velho", "12 months 1 day");
        String novo = gravar("lista-recente", "11 months");
        repositorio.limparDiariamente();
        assertThat(linhas(velho)).isZero();
        assertThat(linhas(novo)).isEqualTo(1);
    }

    private String gravar(String prefixo, String idade) {
        String email = ApiDeTeste.emailUnico(prefixo);
        banco.update("insert into lista_de_espera(id, nome, email, whatsapp, alunos, consentimento_em, consentimento_versao, atualizado_em) "
                + "values (?, 'Pessoa de Teste', ?, '5545999999999', 0, now(), 'teste', now() - ?::interval)", UUID.randomUUID(), email, idade);
        return email;
    }

    private int linhas(String email) {
        return banco.queryForObject("select count(*) from lista_de_espera where email = ?", Integer.class, email);
    }
}
