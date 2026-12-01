package br.com.treinos.api.atencao;

import br.com.treinos.api.push.PushService;
import br.com.treinos.api.tenant.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/**
 * A regra "Nota no treino" ({@link TipoDeRegra#NOTA_NO_TREINO}, D7 de {@code docs/planos/execucao-e-fim-do-treino-30-11.md}), em dois
 * passos que o serviço de notas chama em momentos diferentes e que valem só com a chave {@code TREINOS_REGRAS_ATENCAO_HABILITADO}
 * ligada, a regra ligada na consultoria (nasce desligada) e sem exceção do aluno que a desligue (V114):
 *
 * <ol>
 * <li>{@link #registrar}: o <b>aviso dentro do app</b>, um por nota que nasce com texto, na transação que grava a nota (se a nota
 * não vale, o aviso também não). Independe do push.</li>
 * <li>{@link #enviarPush}: o <b>push</b> ao responsável do aluno, uma vez por sessão de treino, <b>depois do commit</b>. Leva o
 * primeiro nome do aluno e o nome do exercício ("Ana escreveu uma nota em Agachamento livre"); vários alunos do mesmo responsável
 * no mesmo ciclo do job viram um push só ("2 alunos escreveram notas no treino"). Nunca o texto da nota nem id.</li>
 * </ol>
 *
 * <p><b>Contrato de chamada do push.</b> Quem decide <i>quando</i> é o serviço de notas: chame {@link #enviarPush} <b>uma vez por
 * sessão de treino</b>, só quando uma nota com texto <b>nasce</b> como a primeira linha da sessão (aluno, {@code planoVersaoId},
 * {@code sessaoUid}, {@code data}); edição, apagar e as demais notas da mesma sessão não chamam (para elas, só o {@link #registrar}).
 * Aqui não há limite de frequência: só o aviso pendente repetido do mesmo aluno é juntado pela fila. Chame <b>depois do commit</b>
 * que gravou a nota, nunca dentro dessa transação: o push abre transação própria ({@code REQUIRES_NEW}) com a consultoria dada. No
 * serviço de notas: {@code TransactionSynchronizationManager.registerSynchronization(...)} com o {@code afterCommit}, ou um
 * {@code @TransactionalEventListener(phase = AFTER_COMMIT)} sem {@code @Transactional} próprio. Nunca lança: falha do push não
 * desfaz nem derruba a gravação da nota (só o tipo da exceção vai ao log; nome, exercício e nota nunca).
 */
@Component
public class NotaNoTreinoAtencao {

    private static final Logger LOG = LoggerFactory.getLogger(NotaNoTreinoAtencao.class);

    private final RegrasAtencaoProperties propriedades;
    private final RegraDeAtencaoRepository regras;
    private final ExcecaoDoAlunoRepository excecoes;
    private final AvisoNotaNoTreinoRepository avisos;
    private final PushService push;
    private final TransactionTemplate transacao;

    public NotaNoTreinoAtencao(RegrasAtencaoProperties propriedades, RegraDeAtencaoRepository regras, ExcecaoDoAlunoRepository excecoes,
            AvisoNotaNoTreinoRepository avisos, PushService push, PlatformTransactionManager transacoes) {
        this.propriedades = propriedades;
        this.regras = regras;
        this.excecoes = excecoes;
        this.avisos = avisos;
        this.push = push;
        this.transacao = new TransactionTemplate(transacoes);
        // O chamador está no afterCommit: a transação dele já fechou mas ainda está ligada à thread, então a nossa tem de ser nova.
        this.transacao.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /**
     * Registra o aviso no app de uma nota com texto que acabou de nascer (uma linha por nota; repetir a mesma nota não duplica).
     * Roda <b>dentro</b> da transação que grava a nota, com o {@code TenantContext} da consultoria ({@code consultoriaId} diferente
     * dele não registra nada). Devolve se criou o aviso: falso com a chave ou a regra desligada, com exceção do aluno ou se a nota
     * já tinha aviso.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean registrar(UUID consultoriaId, UUID alunoId, UUID notaId) {
        if (consultoriaId == null || alunoId == null || notaId == null || !propriedades.habilitado()
                || !consultoriaId.equals(TenantContext.get()) || !ligadaPara(alunoId) || avisos.existsByNotaId(notaId)) {
            return false;
        }
        avisos.saveAndFlush(new AvisoNotaNoTreino(alunoId, notaId, Instant.now().truncatedTo(ChronoUnit.MICROS)));
        return true;
    }

    /**
     * Manda o push ao responsável, se a regra está ligada. Ver o contrato de chamada na classe.
     *
     * @param consultoriaId a consultoria do aluno (do banco, nunca do cliente)
     * @param alunoId       o aluno que escreveu
     * @param exercicioNome o nome do exercício da nota (do servidor, nunca o texto da nota); nulo ou em branco = "um exercício"
     */
    public void enviarPush(UUID consultoriaId, UUID alunoId, String exercicioNome) {
        if (consultoriaId == null || alunoId == null || !propriedades.habilitado()) {
            return;
        }
        try {
            TenantContext.executarComo(consultoriaId, () -> transacao.execute(status -> {
                if (ligadaPara(alunoId)) {
                    push.enfileirarNotaNoTreinoAoResponsavel(consultoriaId, alunoId, exercicioNome);
                }
                return null;
            }));
        } catch (RuntimeException e) {
            LOG.warn("Aviso de nota no treino não enviado ({}).", e.getClass().getSimpleName());
        }
    }

    /**
     * Para a folha da nota do treinador: a regra vale para o aluno (ligada na consultoria do contexto e sem exceção que a desligue).
     * Nulo com a chave desligada (o app esconde a linha). Dentro da transação de quem chama.
     */
    public Boolean ligadaParaOAluno(UUID alunoId) {
        return propriedades.habilitado() ? ligadaPara(alunoId) : null;
    }

    /** A regra está ligada na consultoria (do contexto) e o aluno não a desligou para ele. Dentro de uma transação. */
    private boolean ligadaPara(UUID alunoId) {
        RegraDeAtencao regra = regras.findByTipoAndAtivaTrue(TipoDeRegra.NOTA_NO_TREINO).orElse(null);
        return regra != null && excecoes.findByAlunoIdAndRegraId(alunoId, regra.getId()).filter(e -> !e.isAtiva()).isEmpty();
    }
}
