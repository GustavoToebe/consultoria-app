package br.com.treinos.api.conversas;

import br.com.treinos.api.auditoria.Auditoria;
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

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Retenção (LGPD): conversa de quem não é aluno sai 180 dias depois da última mensagem, contados em dias de Brasília. A de aluno
 * ({@link VinculoDasConversas#deAluno}) fica até o cadastro ser excluído ou anonimizado. Os arquivos saem pelo {@link MidiaDaFila}
 * (a linha fica sem mensagem). Vale com a chave desligada. Uma consultoria por vez, travada como nas outras escritas.
 */
@Component
public class ConversasRetencao {

    static final int DIAS = 180;
    private static final Logger LOG = LoggerFactory.getLogger(ConversasRetencao.class);

    private final ConsultoriaRepository consultorias;
    private final ConversaRepository conversas;
    private final VinculoDasConversas vinculo;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;

    ConversasRetencao(ConsultoriaRepository consultorias, ConversaRepository conversas, VinculoDasConversas vinculo,
                      Auditoria auditoria, PlatformTransactionManager transacoes) {
        this.consultorias = consultorias;
        this.conversas = conversas;
        this.vinculo = vinculo;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Scheduled(cron = "0 50 3 * * *", zone = Fuso.ID)
    void limparDiariamente() {
        limpar(Instant.now());
    }

    /** Apaga as paradas há mais de {@link #DIAS} dias inteiros em {@code agora}; devolve quantas saíram. */
    public int limpar(Instant agora) {
        Instant limite = LocalDate.ofInstant(agora, Fuso.BRASILIA).minusDays(DIAS).atStartOfDay(Fuso.BRASILIA).toInstant();
        int total = 0;
        for (Consultoria c : consultorias.findAll()) {
            try {
                total += TenantContext.executarComo(c.getId(), () -> transacao.execute(s -> limparDa(c.getId(), limite)));
            } catch (RuntimeException e) {
                LOG.warn("Retenção das conversas: a consultoria {} ficou de fora ({}).", c.getId(), e.getClass().getSimpleName());
            }
        }
        return total;
    }

    private int limparDa(UUID consultoriaId, Instant limite) {
        consultorias.travar(consultoriaId);
        List<Conversa> paradas = conversas.paradasSemAluno(limite).stream().filter(c -> !vinculo.deAluno(c)).toList();
        paradas.forEach(c -> {
            conversas.delete(c);
            auditoria.registrarDoSistema(consultoriaId, "WHATSAPP_CONVERSA_APAGADA", "WHATSAPP_CONVERSA", c.getId(),
                    "Apagou uma conversa do WhatsApp sem aluno, parada há mais de 180 dias.");
        });
        return paradas.size();
    }
}
