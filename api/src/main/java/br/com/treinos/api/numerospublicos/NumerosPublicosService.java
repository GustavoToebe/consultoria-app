package br.com.treinos.api.numerospublicos;

import br.com.treinos.api.numerospublicos.NumerosPublicosRepositorio.Numeros;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Os dois totais com cache em memória de 10 minutos. Só o sucesso fica guardado: vencido o prazo, se a consulta falhar, o erro
 * sobe (nunca zero nem o valor velho). {@code synchronized} para o vencimento não disparar várias consultas juntas.
 */
@Service
public class NumerosPublicosService {

    static final Duration VALIDADE = Duration.ofMinutes(10);

    private final NumerosPublicosRepositorio repositorio;
    private final List<UUID> excluidas;
    private Numeros guardado;
    private Instant venceEm = Instant.MIN;

    public NumerosPublicosService(NumerosPublicosRepositorio repositorio,
                                  @Value("${treinos.numeros-publicos.excluir:}") List<UUID> excluidas) {
        this.repositorio = repositorio;
        this.excluidas = List.copyOf(excluidas);
    }

    public Numeros atuais() {
        return atuais(Instant.now());
    }

    synchronized Numeros atuais(Instant agora) {
        if (!agora.isBefore(venceEm)) {
            guardado = repositorio.contar(excluidas);
            venceEm = agora.plus(VALIDADE);
        }
        return guardado;
    }
}
