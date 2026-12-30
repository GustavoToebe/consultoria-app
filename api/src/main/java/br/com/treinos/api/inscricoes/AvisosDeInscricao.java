package br.com.treinos.api.inscricoes;

import br.com.treinos.api.push.PushService;
import br.com.treinos.api.push.TipoDePush;
import br.com.treinos.api.tenant.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

import java.util.UUID;

/**
 * O aviso de interessado (sino e push) sai depois do commit: quem grava publica {@link Aviso} dentro da transação, e falha aqui
 * nunca derruba a inscrição nem o pagamento. Só ids no evento e só a classe do erro no log.
 */
@Component
class AvisosDeInscricao {

    private static final Logger LOG = LoggerFactory.getLogger(AvisosDeInscricao.class);

    /** {@code soResponsavel}: o cadastro manual atribuído a outra pessoa, que não avisa o resto da equipe. */
    record Aviso(UUID consultoriaId, UUID inscricaoId, TipoDePush tipo, UUID responsavelId, boolean soResponsavel) {
    }

    private final PushService push;
    private final TransactionTemplate transacao;

    AvisosDeInscricao(PushService push, PlatformTransactionManager transacoes) {
        this.push = push;
        this.transacao = new TransactionTemplate(transacoes);
        // Fora de requisição o evento roda no afterCommit, com a transação de quem publicou ainda ligada à thread.
        this.transacao.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /**
     * Numa requisição, espera ela terminar: no afterCommit a conexão da gravação ainda está presa, e pedir a segunda ali pode
     * esgotar o pool (o link é público). Mesmo desenho de {@code gamificacao.RotinaDaGamificacao}.
     */
    @TransactionalEventListener
    void aoGravar(Aviso aviso) {
        RequestAttributes pedido = RequestContextHolder.getRequestAttributes();
        if (pedido == null) {
            avisar(aviso);
        } else {
            pedido.registerDestructionCallback("aviso:" + aviso.tipo() + aviso.inscricaoId(), () -> avisar(aviso),
                    RequestAttributes.SCOPE_REQUEST);
        }
    }

    void avisar(Aviso a) {
        try {
            TenantContext.executarComo(a.consultoriaId(), () -> transacao.execute(status -> {
                push.avisarInscricao(a.consultoriaId(), a.inscricaoId(), a.tipo(), a.responsavelId(), a.soResponsavel());
                return null;
            }));
        } catch (RuntimeException e) {
            LOG.warn("Aviso de interessado não enviado ({}).", e.getClass().getSimpleName());
        }
    }
}
