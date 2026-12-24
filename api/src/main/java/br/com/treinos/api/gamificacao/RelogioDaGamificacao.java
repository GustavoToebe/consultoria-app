package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.Temporada;
import org.springframework.stereotype.Component;

import java.time.Instant;

/** O agora e a temporada em andamento; um componente para os testes poderem marcar o instante ou fixar a regra permanente. */
@Component
public class RelogioDaGamificacao {

    public Instant agora() {
        return Instant.now();
    }

    public Temporada atual(Instant agora) {
        return Temporada.em(agora);
    }
}
