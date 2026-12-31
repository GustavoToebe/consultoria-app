package br.com.treinos.api.push;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;

/**
 * Resumo diário dos retornos de interessados (V411): às 8h de Brasília, um aviso por responsável com retorno para hoje ou
 * atrasado, nunca concluído nem de inscrição encerrada. Só a contagem vai no texto; o log leva só contagens e a classe do erro.
 */
@Component
public class ResumoDeRetornos {

    private static final Logger LOG = LoggerFactory.getLogger(ResumoDeRetornos.class);

    // shortcut: uma rodada às 8h; API fora nessa hora = sem resumo no dia. Repetir de manhã (a chave do dia já evita o dobro).
    static final String HORARIO = "0 0 8 * * *";

    private final ConsultoriaRepository consultorias;
    private final ContaLocalRepositorio contas;
    private final PushService push;
    private final PushProperties propriedades;
    private final TransactionTemplate transacao;

    ResumoDeRetornos(ConsultoriaRepository consultorias, ContaLocalRepositorio contas, PushService push,
            PushProperties propriedades, PlatformTransactionManager transacoes) {
        this.consultorias = consultorias;
        this.contas = contas;
        this.push = push;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Scheduled(cron = HORARIO, zone = Fuso.ID)
    void rodarAgendado() {
        if (!propriedades.envioAgendado()) {
            return;
        }
        try {
            int avisados = rodar(LocalDate.now(Fuso.BRASILIA));
            if (avisados > 0) {
                LOG.info("Resumo de retornos: {} avisados.", avisados);
            }
        } catch (RuntimeException e) {
            LOG.warn("Resumo de retornos falhou ({}).", e.getClass().getSimpleName());
        }
    }

    /** Uma rodada no dia {@code hoje} (de Brasília); devolve quantos membros foram avisados. Os testes a chamam à mão. */
    int rodar(LocalDate hoje) {
        int avisados = 0;
        for (Consultoria c : consultorias.findAll()) {
            try {
                if (!contas.suspensa(c.getId())) {
                    Integer n = TenantContext.executarComo(c.getId(),
                            () -> transacao.execute(s -> push.avisarRetornos(c.getId(), hoje)));
                    avisados += n == null ? 0 : n;
                }
            } catch (RuntimeException e) {
                LOG.warn("Resumo de retornos: uma consultoria ficou de fora ({}).", e.getClass().getSimpleName());
            }
        }
        return avisados;
    }
}
