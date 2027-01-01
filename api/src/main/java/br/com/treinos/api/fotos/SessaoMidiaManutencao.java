package br.com.treinos.api.fotos;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Limpeza da mídia do treino: foto ou vídeo que ficou {@code PENDENTE} por mais de 1 h (o aparelho desistiu ou perdeu a conexão no
 * meio) sai do banco e o objeto, se existir, vai para a fila de remoção das fotos ({@link FotosManutencao#esvaziarFila}). Só roda com as
 * fotos ligadas e a manutenção ativa (desligada nos testes, que chamam {@link #limparPendentes} à mão). O log diz só quantas.
 *
 * <p>O job é global por natureza (varre todas as consultorias), mas sem SQL nativo: uma consultoria por vez, cada uma na própria
 * transação dentro do {@link TenantContext} (JPA com {@code @TenantId}), como {@code AvisosDeCompromissoRetencao}. Uma consultoria nunca
 * enxerga nem apaga a mídia de outra.
 */
@Component
public class SessaoMidiaManutencao {

    private static final Logger LOG = LoggerFactory.getLogger(SessaoMidiaManutencao.class);
    static final Duration PRAZO_DA_PENDENTE = Duration.ofHours(1);

    private final ConsultoriaRepository consultorias;
    private final SessaoMidiaRepository midias;
    private final FotoRemocaoRepositorio remocoes;
    private final FotosProperties propriedades;
    private final TransactionTemplate transacao;

    public SessaoMidiaManutencao(ConsultoriaRepository consultorias, SessaoMidiaRepository midias, FotoRemocaoRepositorio remocoes,
                                 FotosProperties propriedades, PlatformTransactionManager gerenteDeTransacao) {
        this.consultorias = consultorias;
        this.midias = midias;
        this.remocoes = remocoes;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(gerenteDeTransacao);
    }

    @Scheduled(cron = "0 */15 * * * *")
    void agendada() {
        if (propriedades.habilitado() && propriedades.manutencaoAtiva()) {
            limparPendentes();
        }
    }

    /** Devolve quantas mídias pendentes vencidas saíram, somando as consultorias. */
    public int limparPendentes() {
        Instant limite = Instant.now().minus(PRAZO_DA_PENDENTE);
        int total = 0;
        // shortcut: uma consulta por consultoria a cada 15 min; trocar por uma varredura global só se passar de centenas de consultorias.
        for (Consultoria c : consultorias.findAll()) {
            UUID consultoriaId = c.getId();
            Integer apagadas = TenantContext.executarComo(consultoriaId, () -> transacao.execute(s -> limparDaConsultoria(consultoriaId, limite)));
            total += apagadas == null ? 0 : apagadas;
        }
        if (total > 0) {
            LOG.info("Mídia do treino: {} pendentes vencidas enviadas para remoção.", total);
        }
        return total;
    }

    private int limparDaConsultoria(UUID consultoriaId, Instant limite) {
        // A consulta já sai filtrada pelo @TenantId; o filtro explícito é a segunda trava.
        List<SessaoMidia> vencidas = midias.findBySituacaoAndApagadaEmIsNullAndCriadoEmBefore(SessaoMidia.PENDENTE, limite).stream()
                .filter(m -> consultoriaId.equals(m.getConsultoriaId())).toList();
        int saiu = 0;
        for (SessaoMidia m : vencidas) {
            // Com condição: o envio pode ter terminado, ou o aluno apagado, depois da leitura.
            if (midias.apagarSePendente(consultoriaId, m.getId()) > 0) {
                // A idade da linha não diz quando saiu a última URL de envio: espera o prazo de uma URL de agora.
                remocoes.agendar(new ObjetoDeFoto(consultoriaId, m.getId()), VideoCurto.depoisDoEnvio(Instant.now()));
                saiu++;
            }
        }
        return saiu;
    }
}
