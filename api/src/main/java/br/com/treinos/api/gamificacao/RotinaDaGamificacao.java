package br.com.treinos.api.gamificacao;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

import java.util.List;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.function.Supplier;

/**
 * Quando o motor roda sozinho: depois do commit de um registro do aluno e uma vez por dia (e logo depois de subir), que faz a
 * carga inicial e repara o que tiver falhado. Falha aqui nunca derruba o registro do aluno; só o tipo da exceção vai ao log.
 */
@Component
public class RotinaDaGamificacao {

    private static final Logger LOG = LoggerFactory.getLogger(RotinaDaGamificacao.class);

    private final MotorDeGamificacao motor;
    private final ConsultoriaRepository consultorias;
    private final GamificacaoAlunoRepository estados;
    private final TransactionTemplate transacao;
    private final boolean agendada;
    private final RelogioDaGamificacao relogio;

    RotinaDaGamificacao(MotorDeGamificacao motor, ConsultoriaRepository consultorias, GamificacaoAlunoRepository estados,
                        PlatformTransactionManager transacoes, @Value("${treinos.gamificacao.job-agendado:true}") boolean agendada,
                        RelogioDaGamificacao relogio) {
        this.motor = motor;
        this.consultorias = consultorias;
        this.estados = estados;
        this.agendada = agendada;
        this.relogio = relogio;
        this.transacao = new TransactionTemplate(transacoes);
        // Fora de requisição o evento roda no afterCommit, com a transação de quem publicou ainda ligada à thread.
        this.transacao.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /**
     * Numa requisição, o cálculo espera ela terminar: no afterCommit a conexão do registro ainda está presa, e pedir a segunda
     * ali esgota o pool (todos com uma, esperando outra). O nome repetido junta os eventos do mesmo aluno num cálculo só.
     */
    @TransactionalEventListener(fallbackExecution = true)
    void aoRegistrar(AtividadeDoAluno atividade) {
        Runnable calculo = () -> reconciliar(atividade.consultoriaId(), atividade.alunoId(), MotorDeGamificacao.Modo.EVENTO);
        RequestAttributes pedido = RequestContextHolder.getRequestAttributes();
        if (pedido == null) {
            calculo.run();
        } else {
            pedido.registerDestructionCallback("gamificacao:" + atividade.alunoId(), calculo, RequestAttributes.SCOPE_REQUEST);
        }
    }

    @Scheduled(initialDelay = 90_000, fixedDelay = 86_400_000)
    void rodarAgendado() {
        if (agendada) {
            conferirTodos();
        }
    }

    /** Os avisos de temporada saem de manhã, e não na hora em que o servidor subiu. */
    @Scheduled(cron = "0 0 10 * * *", zone = Fuso.ID)
    void rodarAvisos() {
        if (agendada) {
            avisarTemporada();
        }
    }

    /** Uma rodada em todos os alunos ativos; os testes a chamam à mão. */
    public void conferirTodos() {
        boolean temporadas = !relogio.atual(relogio.agora()).ehPre();
        emCadaAluno(() -> temporadas ? estados.alunosDaTemporada() : estados.alunosAtivos(),
                (consultoriaId, alunoId) -> reconciliar(consultoriaId, alunoId, MotorDeGamificacao.Modo.REPARO));
    }

    /** O aviso de 7 dias e o do resultado; a chave do sino impede repetir. */
    public void avisarTemporada() {
        if (relogio.atual(relogio.agora()).ehPre()) {
            return;
        }
        emCadaAluno(estados::alunosAtivos, (consultoriaId, alunoId) -> noAluno(consultoriaId, () -> motor.avisarTemporada(alunoId)));
    }

    private void emCadaAluno(Supplier<List<UUID>> quais, BiConsumer<UUID, UUID> fazer) {
        for (Consultoria c : consultorias.findAll()) {
            try {
                List<UUID> ids = TenantContext.executarComo(c.getId(), () -> transacao.execute(s -> quais.get()));
                ids.forEach(alunoId -> fazer.accept(c.getId(), alunoId));
            } catch (RuntimeException e) {
                LOG.warn("Gamificação não conferida numa consultoria ({}).", e.getClass().getSimpleName());
            }
        }
    }

    private void reconciliar(UUID consultoriaId, UUID alunoId, MotorDeGamificacao.Modo modo) {
        noAluno(consultoriaId, () -> motor.reconciliar(alunoId, modo));
    }

    private void noAluno(UUID consultoriaId, Runnable acao) {
        try {
            TenantContext.executarComo(consultoriaId, () -> transacao.execute(s -> {
                acao.run();
                return null;
            }));
        } catch (RuntimeException e) {
            LOG.warn("Gamificação não recalculada ({}).", e.getClass().getSimpleName());
        }
    }
}
