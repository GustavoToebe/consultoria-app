package br.com.treinos.api.dominioemail;

import br.com.plataforma.comum.auth.EnvioDeEmailException;
import br.com.plataforma.comum.auth.EnviadorDeEmail;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** A volta ao remetente da plataforma (C9): uma só, mantendo nome e responder-para. */
class RemetenteProprioTest {

    private final List<EnviadorDeEmail.Mensagem> tentadas = new ArrayList<>();

    private static EnviadorDeEmail.Mensagem mensagem(String remetente) {
        return new EnviadorDeEmail.Mensagem("aluno@teste.local", "Assunto", "Texto", "<p>Texto</p>", "Time Silva",
                "contato@teste.local", remetente);
    }

    private EnviadorDeEmail recusando(int vezes) {
        return m -> {
            tentadas.add(m);
            if (tentadas.size() <= vezes) {
                throw new EnvioDeEmailException("recusado");
            }
        };
    }

    @Test
    void recusadoComODominioProprioSaiPeloDaPlataforma() {
        RemetenteProprio.enviar(recusando(1), mensagem("contato@suamarca.com.br"));

        assertThat(tentadas).extracting(EnviadorDeEmail.Mensagem::remetente).containsExactly("contato@suamarca.com.br", null);
        assertThat(tentadas.get(1).nomeRemetente()).isEqualTo("Time Silva");
        assertThat(tentadas.get(1).responderPara()).isEqualTo("contato@teste.local");
        assertThat(tentadas.get(1).para()).isEqualTo("aluno@teste.local");
    }

    @Test
    void semDominioProprioAFalhaSobeSemSegundaTentativa() {
        assertThatThrownBy(() -> RemetenteProprio.enviar(recusando(1), mensagem(null)))
                .isInstanceOf(EnvioDeEmailException.class);
        assertThat(tentadas).hasSize(1);
    }

    @Test
    void falhandoNasDuasSobeDepoisDaSegunda() {
        assertThatThrownBy(() -> RemetenteProprio.enviar(recusando(2), mensagem("contato@suamarca.com.br")))
                .isInstanceOf(EnvioDeEmailException.class);
        assertThat(tentadas).hasSize(2);
    }
}
