package br.com.treinos.api.fotos;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Cada arquivo do laudo do exame de sangue (PDF ou JPEG) no bucket das fotos ({@code TREINOS_FOTOS_HABILITADO}), na chave
 * {@code consultorias/<consultoriaId>/exames/<arquivoId>.pdf|jpg} ({@link ChaveDeFoto#deExame}). Dado de saúde: nunca em log nem em
 * erro, nem o id nem a chave. Gravar, ler e apagar no bucket é HTTP e fica FORA das transações do banco; a remoção por aluno ou
 * por exame usa a fila {@code foto_remocao} (a mesma das fotos) e já tenta apagar na hora, depois do commit.
 */
@Component
public class ArquivosDeExame {

    private static final Logger LOG = LoggerFactory.getLogger(ArquivosDeExame.class);
    /** Mesmo teto da remoção imediata da mídia do treino: o resto fica para a fila. */
    private static final int APAGADOS_NA_HORA = 20;
    /** Prazo do envio entre a reserva e o registro; muito acima do tempo de gravar 10 MiB no bucket. */
    private static final Duration PRAZO_DO_ENVIO = Duration.ofHours(1);

    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final FotosProperties fotos;
    private final FotoRemocaoRepositorio remocoes;
    /** Transação nova: dentro do {@code afterCommit} a do chamador já terminou e não aceita mais escrita. */
    private final TransactionTemplate naFilaDepoisDoCommit;

    public ArquivosDeExame(ObjectProvider<ArmazenamentoDeFotos> armazenamento, FotosProperties fotos,
                           FotoRemocaoRepositorio remocoes, PlatformTransactionManager gerenteDeTransacao) {
        this.armazenamento = armazenamento;
        this.fotos = fotos;
        this.remocoes = remocoes;
        this.naFilaDepoisDoCommit = new TransactionTemplate(gerenteDeTransacao);
        this.naFilaDepoisDoCommit.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /** Com as fotos desligadas (sem bucket) o exame só aceita cadastro manual. */
    public boolean disponivel() {
        return fotos.habilitado() && armazenamento.getIfAvailable() != null;
    }

    /** Na transação da reserva, antes de o objeto ir ao bucket: sem o registro em uma hora, a fila o apaga. */
    public void reservar(UUID consultoriaId, UUID arquivoId) {
        remocoes.agendar(new ObjetoDeFoto(consultoriaId, arquivoId), Instant.now().plus(PRAZO_DO_ENVIO));
    }

    /** Na transação que grava a linha do arquivo: o objeto tem dono e sai da fila. */
    public void confirmar(UUID consultoriaId, UUID arquivoId) {
        remocoes.concluir(new ObjetoDeFoto(consultoriaId, arquivoId));
    }

    /** @throws FotoException 503 se o bucket não está ligado ou a gravação falhou */
    public void gravar(UUID consultoriaId, UUID arquivoId, String extensao, byte[] bytes) {
        ArmazenamentoDeFotos bucket = exigir();
        try {
            bucket.gravar(ChaveDeFoto.deExame(consultoriaId, arquivoId, extensao), bytes);
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArquivoDeExame();
        }
    }

    /** @throws br.com.treinos.api.web.NaoEncontradoException se o objeto não existe no bucket */
    public byte[] ler(UUID consultoriaId, UUID arquivoId, String extensao) {
        ArmazenamentoDeFotos bucket = exigir();
        try {
            return bucket.ler(ChaveDeFoto.deExame(consultoriaId, arquivoId, extensao));
        } catch (br.com.treinos.api.web.NaoEncontradoException naoExiste) {
            throw naoExiste;
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArquivoDeExame();
        }
    }

    /** Apaga o objeto que ficou sem linha no banco (o registro falhou depois do envio). Falhar não é erro para quem chamou: a reserva segue na fila. */
    public void apagarExtensao(UUID consultoriaId, UUID arquivoId, String extensao) {
        ArmazenamentoDeFotos bucket = fotos.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            return;
        }
        try {
            bucket.apagar(ChaveDeFoto.deExame(consultoriaId, arquivoId, extensao));
        } catch (RuntimeException falha) {
            LOG.warn("Remoção de original de exame no bucket falhou ({}).", falha.getClass().getSimpleName());
        }
    }

    /**
     * Enfileira a remoção dos originais (na transação do chamador, que apaga as linhas) e, depois do commit, já tenta apagar no
     * bucket; o que falhar fica na fila, que repete com espera crescente. Sem bucket ligado só fica na fila (o arquivo não existe).
     */
    public void enfileirarRemocao(UUID consultoriaId, Collection<UUID> arquivoIds) {
        List<ObjetoDeFoto> objetos = arquivoIds.stream().map(id -> new ObjetoDeFoto(consultoriaId, id)).toList();
        if (objetos.isEmpty()) {
            return;
        }
        remocoes.enfileirar(objetos);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                apagarAgora(objetos);
            }
        });
    }

    private void apagarAgora(List<ObjetoDeFoto> objetos) {
        ArmazenamentoDeFotos bucket = fotos.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            return;
        }
        // shortcut: no máximo 20 objetos na hora para não alongar a chamada de quem anonimiza; o resto fica para a fila.
        for (ObjetoDeFoto objeto : objetos.stream().limit(APAGADOS_NA_HORA).toList()) {
            try {
                ChaveDeFoto.deExameTodas(objeto.consultoriaId(), objeto.fotoId()).forEach(bucket::apagar);
                naFilaDepoisDoCommit.executeWithoutResult(s -> remocoes.concluir(objeto));
            } catch (RuntimeException falha) {
                LOG.warn("Remoção imediata de original de exame falhou ({}); a fila tenta de novo.", falha.getClass().getSimpleName());
            }
        }
    }

    private ArmazenamentoDeFotos exigir() {
        ArmazenamentoDeFotos bucket = fotos.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            throw FotoException.arquivoDeExameIndisponivel();
        }
        return bucket;
    }
}
