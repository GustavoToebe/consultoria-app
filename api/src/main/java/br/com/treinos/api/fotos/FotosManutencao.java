package br.com.treinos.api.fotos;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Rotinas das fotos: (1) esvazia a fila de remoção no bucket, com espera crescente a cada falha; (2) apaga as fotos
 * pendentes que ninguém ligou a uma atualização em 24 h; (3) limpa as linhas removidas que já não contam para o limite do
 * dia; (4) apaga as fotos pendentes do mural e as capas de vídeo pendentes da comunidade (no banco) com mais de 24 h. As três
 * primeiras só rodam com as fotos ligadas e a manutenção ativa; a 4 só pede a manutenção ativa. O log diz apenas quantas e a classe do erro, nunca ids.
 */
@Component
public class FotosManutencao {

    private static final Logger LOG = LoggerFactory.getLogger(FotosManutencao.class);
    static final Duration PRAZO_DA_PENDENTE = Duration.ofHours(24);
    /** Foto de coleta não enviada: o mesmo prazo do convite externo (o aluno pode preencher em mais de um dia). */
    static final Duration PRAZO_DA_COLETA_PARADA = Duration.ofDays(7);
    static final Duration RETENCAO_DA_LINHA_REMOVIDA = Duration.ofDays(2);
    private static final int LOTE = 50;

    private final FotoRemocaoRepositorio remocoes;
    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final FotosProperties propriedades;
    private final TransactionTemplate transacao;

    public FotosManutencao(FotoRemocaoRepositorio remocoes, ObjectProvider<ArmazenamentoDeFotos> armazenamento,
                           FotosProperties propriedades, PlatformTransactionManager gerenteDeTransacao) {
        this.remocoes = remocoes;
        this.armazenamento = armazenamento;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(gerenteDeTransacao);
    }

    @Scheduled(fixedDelay = 30_000, initialDelay = 60_000)
    void agendadaFila() {
        if (ativa()) {
            esvaziarFila();
        }
    }

    @Scheduled(cron = "0 17 * * * *")
    void agendadaLimpeza() {
        if (propriedades.manutencaoAtiva()) {
            // As fotos do mural e as capas de vídeo moram no banco: a limpeza não depende do bucket (TREINOS_FOTOS_HABILITADO).
            limparPendentesDoMural();
            limparCapasPendentesDaComunidade();
        }
        if (ativa()) {
            limparPendentesEAntigas();
        }
    }

    private boolean ativa() {
        return propriedades.habilitado() && propriedades.manutencaoAtiva();
    }

    /** Apaga no bucket o que a fila arrendou. Devolve quantos objetos saíram. */
    public int esvaziarFila() {
        ArmazenamentoDeFotos bucket = armazenamento.getIfAvailable();
        if (bucket == null) {
            return 0;
        }
        int apagados = 0;
        int adiados = 0;
        List<ObjetoDeFoto> lote = transacao.execute(s -> remocoes.arrendarVencidas(Instant.now(), LOTE));
        for (ObjetoDeFoto objeto : lote == null ? List.<ObjetoDeFoto>of() : lote) {
            try {
                bucket.apagar(objeto.chave());
                // A mídia do treino (SessaoMidia) usa a mesma fila, que só guarda o id: tenta as chaves dela também (apagar o que não existe não é erro).
                // Seguro porque os ids não se cruzam: o da foto de atualização é do servidor e o da mídia nunca é um deles (SessaoMidiaService.exigirIdLivre).
                // shortcut: DELETEs a mais por item da fila, trocar por uma coluna de tipo na fila se o volume pesar.
                if (!remocoes.ehDeMidiaViva(objeto)) {
                    ChaveDeFoto.deTreinoTodas(objeto.consultoriaId(), objeto.fotoId()).forEach(bucket::apagar);
                }
                // O original do exame de sangue (ArquivosDeExame) também entra pela fila; o id é gerado no servidor, não colide com os outros.
                ChaveDeFoto.deExameTodas(objeto.consultoriaId(), objeto.fotoId()).forEach(bucket::apagar);
                // O comprovante do financeiro (ArquivosDeComprovante), mesma fila.
                ChaveDeFoto.deComprovanteTodas(objeto.consultoriaId(), objeto.fotoId()).forEach(bucket::apagar);
                // O vídeo de tentativa de campeonato (VideoCurto): nome sorteado no servidor.
                bucket.apagar(ChaveDeFoto.deCampeonato(objeto.consultoriaId(), objeto.fotoId()));
                // O vídeo do exercício e o envio dele: ids sorteados no servidor.
                bucket.apagar(ChaveDeFoto.deExercicio(objeto.consultoriaId(), objeto.fotoId()));
                transacao.executeWithoutResult(s -> remocoes.concluir(objeto));
                apagados++;
            } catch (RuntimeException e) {
                // O objeto volta à fila sozinho, mais tarde (o arrendamento já empurrou a próxima tentativa).
                adiados++;
                LOG.warn("Remoção de foto no bucket falhou ({}); nova tentativa mais tarde.", e.getClass().getSimpleName());
            }
        }
        if (apagados > 0 || adiados > 0) {
            LOG.info("Fila de fotos: {} removidas do bucket, {} adiadas.", apagados, adiados);
        }
        return apagados;
    }

    /** Pendentes do mural (sem post) com mais de 24 h saem do banco; devolve quantas. */
    public int limparPendentesDoMural() {
        Integer apagadas = transacao.execute(s -> remocoes.apagarPendentesDoMural(Instant.now().minus(PRAZO_DA_PENDENTE)));
        int n = apagadas == null ? 0 : apagadas;
        if (n > 0) {
            LOG.info("Mural: {} fotos pendentes vencidas apagadas.", n);
        }
        return n;
    }

    /** Capas de vídeo da comunidade ainda sem aulão nem post com mais de 24 h saem do banco; devolve quantas. */
    public int limparCapasPendentesDaComunidade() {
        Integer apagadas = transacao.execute(s -> remocoes.apagarCapasPendentesDaComunidade(Instant.now().minus(PRAZO_DA_PENDENTE)));
        int n = apagadas == null ? 0 : apagadas;
        if (n > 0) {
            LOG.info("Comunidade: {} capas de vídeo pendentes vencidas apagadas.", n);
        }
        return n;
    }

    /** Pendentes velhas viram removidas e entram na fila; linhas removidas há dias saem da tabela. */
    public void limparPendentesEAntigas() {
        Instant agora = Instant.now();
        Integer pendentes = transacao.execute(s -> remocoes.removerPendentesAntigas(agora.minus(PRAZO_DA_PENDENTE), agora));
        Integer antigas = transacao.execute(s -> remocoes.apagarRemovidasAntigas(agora.minus(RETENCAO_DA_LINHA_REMOVIDA)));
        Integer deColetas = transacao.execute(s -> remocoes.removerDeColetasParadas(agora.minus(PRAZO_DA_COLETA_PARADA)));
        if (deColetas != null && deColetas > 0) {
            LOG.info("Fotos: {} de coletas paradas enviadas para remoção.", deColetas);
        }
        if ((pendentes != null && pendentes > 0) || (antigas != null && antigas > 0)) {
            LOG.info("Fotos: {} pendentes vencidas enviadas para remoção, {} linhas antigas apagadas.", pendentes, antigas);
        }
    }
}
