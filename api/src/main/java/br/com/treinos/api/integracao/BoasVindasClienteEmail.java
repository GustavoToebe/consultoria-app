package br.com.treinos.api.integracao;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.listadeespera.ConfirmacaoDaListaDeEspera;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;
import java.util.UUID;

/**
 * Boas-vindas ao virar cliente: um e-mail, uma vez, quando a consultoria passa a {@code ATIVA} (teste convertido ou adoção da
 * conta que já existia) e tem administrador ativo. A consultoria criada pela Central recebe o convite, não este e-mail. A marca
 * é gravada na transação dos direitos, por {@code UPDATE} condicional (webhook e sincronização juntos mandam um só), e o envio
 * sai depois do commit, sem poder desfazê-los.
 */
@Component
public class BoasVindasClienteEmail {

    static final String ASSUNTO = "Boas-vindas ao Overtraining";
    static final String BOTAO = "Acessar meu painel";

    private static final List<String> PASSOS = List.of(
            "1. Marca e PDF: coloque o logo e as cores da sua consultoria.",
            "2. Alunos: importe sua planilha ou cadastre o primeiro ciclo.",
            "3. App do aluno: convide seus alunos para registrar os treinos no celular.");
    private static final String AJUDA = "Precisa de ajuda? Responda este e-mail ou escreva para " + ConfirmacaoDaListaDeEspera.CONTATO + ".";
    private static final Logger LOG = LoggerFactory.getLogger(BoasVindasClienteEmail.class);

    private final IntegracaoRepositorio repositorio;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final String painel;

    public BoasVindasClienteEmail(IntegracaoRepositorio repositorio, ObjectProvider<EnviadorDeEmail> emails,
                                  @Value("${treinos.app-url}") String appUrl) {
        this.repositorio = repositorio;
        this.emails = emails;
        this.painel = appUrl.replaceAll("/+$", "") + "/treinador";
    }

    private static boolean jaEraCliente(DireitosLocais d) {
        return switch (d.situacao()) {
            case "ATIVA", "INADIMPLENTE", "CANCELADA" -> true;
            case "BLOQUEADA" -> !AcessoPorDireitos.TESTE_ENCERRADO.equals(d.motivoBloqueio());
            default -> false;
        };
    }

    /** Dentro da transação que gravou os direitos; {@code anterior} é a linha de antes da gravação ({@code null} sem linha). */
    void aposGravarDireitos(UUID consultoriaId, DireitosLocais anterior) {
        if (anterior != null && jaEraCliente(anterior)) {
            // Já era cliente (em dia, devendo, cancelado ou bloqueado fora do fim do teste): fica marcada para a volta não virar boas-vindas.
            repositorio.dispensarBoasVindasCliente(consultoriaId);
            return;
        }
        var cliente = repositorio.marcarBoasVindasCliente(consultoriaId).orElse(null);
        EnviadorDeEmail envio = emails.getIfAvailable();
        if (cliente == null || envio == null) {
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                // shortcut: no máximo um envio, sem reenvio se o provedor falhar; fila durável se isso começar a acontecer.
                Thread.ofVirtual().name("boas-vindas-cliente").start(() -> {
                    try {
                        envio.enviar(mensagem(cliente));
                    } catch (RuntimeException falha) {
                        LOG.warn("Boas-vindas da consultoria {} não enviadas ({}).", consultoriaId, falha.getClass().getSimpleName());
                    }
                });
            }
        });
    }

    private EnviadorDeEmail.Mensagem mensagem(IntegracaoRepositorio.NovoCliente cliente) {
        String saudacao = ConfirmacaoDaListaDeEspera.saudacao(cliente.nome());
        String abertura = "A " + cliente.consultoria() + " agora é cliente do Overtraining, no plano " + cliente.plano()
                + ". Três passos para começar:";
        String texto = saudacao + "\n\n" + abertura + "\n\n" + String.join("\n", PASSOS) + "\n\n" + BOTAO + ": " + painel
                + "\n\n--\nOvertraining · " + ConfirmacaoDaListaDeEspera.CONTATO + '\n' + AJUDA + '\n';
        StringBuilder miolo = new StringBuilder(ConfirmacaoDaListaDeEspera.paragrafo(abertura, ConfirmacaoDaListaDeEspera.TEXTO, 18, 20));
        PASSOS.forEach(p -> miolo.append(ConfirmacaoDaListaDeEspera.paragrafo(p, ConfirmacaoDaListaDeEspera.TEXTO_2, 16, 12)));
        miolo.append("<div style=\"height:16px;line-height:16px;font-size:0\">&nbsp;</div>")
                .append(ConfirmacaoDaListaDeEspera.botao(painel, BOTAO));
        return new EnviadorDeEmail.Mensagem(cliente.email(), ASSUNTO, texto,
                ConfirmacaoDaListaDeEspera.moldura(ASSUNTO, saudacao, miolo.toString(), AJUDA),
                null, ConfirmacaoDaListaDeEspera.CONTATO, null);
    }
}
