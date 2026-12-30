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
import java.util.List;
import java.util.UUID;

/**
 * O comprovante de um lançamento do financeiro no bucket das fotos, na chave
 * {@code consultorias/<consultoriaId>/comprovantes/<id>.pdf|jpg}. Nunca em log nem em erro, nem o id nem a chave. Gravar, ler e
 * apagar é HTTP e fica fora das transações; a remoção usa a fila {@code foto_remocao} e já tenta apagar depois do commit.
 */
@Component
public class ArquivosDeComprovante {

    private static final Logger LOG = LoggerFactory.getLogger(ArquivosDeComprovante.class);
    private static final Duration PRAZO_DO_ENVIO = Duration.ofHours(1);
    private static final Duration VALIDADE_DO_LINK = Duration.ofMinutes(5);
    private static final int APAGADOS_NA_HORA = 20;

    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final FotosProperties fotos;
    private final FotoRemocaoRepositorio remocoes;
    private final TransactionTemplate naFilaDepoisDoCommit;

    public ArquivosDeComprovante(ObjectProvider<ArmazenamentoDeFotos> armazenamento, FotosProperties fotos,
                                 FotoRemocaoRepositorio remocoes, PlatformTransactionManager gerenteDeTransacao) {
        this.armazenamento = armazenamento;
        this.fotos = fotos;
        this.remocoes = remocoes;
        this.naFilaDepoisDoCommit = new TransactionTemplate(gerenteDeTransacao);
        this.naFilaDepoisDoCommit.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public boolean disponivel() {
        return fotos.habilitado() && armazenamento.getIfAvailable() != null;
    }

    /** Antes de o objeto ir ao bucket: sem o registro em uma hora, a fila o apaga. */
    public void reservar(UUID consultoriaId, UUID id) {
        exigir();
        remocoes.agendar(new ObjetoDeFoto(consultoriaId, id), Instant.now().plus(PRAZO_DO_ENVIO));
    }

    /** Na transação que grava o lançamento: o objeto tem dono e sai da fila. */
    public void confirmar(UUID consultoriaId, UUID id) {
        remocoes.concluir(new ObjetoDeFoto(consultoriaId, id));
    }

    public void gravar(UUID consultoriaId, UUID id, String extensao, byte[] bytes, String contentType) {
        ArmazenamentoDeFotos bucket = exigir();
        try {
            bucket.gravar(ChaveDeFoto.deComprovante(consultoriaId, id, extensao), bytes, contentType);
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArmazenamento();
        }
    }

    public ArmazenamentoDeFotos.LinkAssinado linkDeLeitura(UUID consultoriaId, UUID id, String extensao) {
        return exigir().urlParaLer(ChaveDeFoto.deComprovante(consultoriaId, id, extensao), VALIDADE_DO_LINK);
    }

    /** O objeto que ficou sem lançamento (o registro falhou depois do envio). Falhar não é erro: a reserva segue na fila. */
    public void apagar(UUID consultoriaId, UUID id, String extensao) {
        try {
            exigir().apagar(ChaveDeFoto.deComprovante(consultoriaId, id, extensao));
        } catch (RuntimeException falha) {
            LOG.warn("Remoção de comprovante no bucket falhou ({}).", falha.getClass().getSimpleName());
        }
    }

    /** Na transação de quem tira o comprovante; o que não sair depois do commit fica na fila. */
    public void enfileirarRemocao(UUID consultoriaId, List<UUID> ids) {
        List<ObjetoDeFoto> objetos = ids.stream().map(id -> new ObjetoDeFoto(consultoriaId, id)).toList();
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
        // shortcut: no máximo 20 na hora; o resto fica para a fila.
        for (ObjetoDeFoto objeto : objetos.stream().limit(APAGADOS_NA_HORA).toList()) {
            try {
                ChaveDeFoto.deComprovanteTodas(objeto.consultoriaId(), objeto.fotoId()).forEach(bucket::apagar);
                naFilaDepoisDoCommit.executeWithoutResult(s -> remocoes.concluir(objeto));
            } catch (RuntimeException falha) {
                LOG.warn("Remoção imediata de comprovante falhou ({}); a fila tenta de novo.", falha.getClass().getSimpleName());
            }
        }
    }

    private ArmazenamentoDeFotos exigir() {
        ArmazenamentoDeFotos bucket = fotos.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            throw FotoException.indisponivel();
        }
        return bucket;
    }
}
