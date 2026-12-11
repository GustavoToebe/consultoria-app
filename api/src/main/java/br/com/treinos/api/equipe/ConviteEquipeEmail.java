package br.com.treinos.api.equipe;

import br.com.plataforma.comum.auth.EmailsDeAcesso;
import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.auth.CadastroTreinadorService;
import br.com.treinos.api.auth.CodigoDeSeisDigitos;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.RemetenteDaConsultoria;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Manda o link do convite de equipe por e-mail (envio do módulo de autenticação), depois de o convite estar gravado. No convite
 * de uma consultoria este é o único caminho do link (quem convida não o recebe: aceitar prova a posse do e-mail); falha ou
 * e-mail desligado só vira {@code false}, nunca desfaz o convite. Nada de endereço, código ou link no log.
 */
@Component
public class ConviteEquipeEmail {

    private static final Logger LOG = LoggerFactory.getLogger(ConviteEquipeEmail.class);

    private final ObjectProvider<EmailsDeAcesso> emails;
    private final ObjectProvider<EnviadorDeEmail> enviador;
    private final CadastroTreinadorService cadastro;
    private final ConsultoriaRepository consultorias;

    public ConviteEquipeEmail(ObjectProvider<EmailsDeAcesso> emails, ObjectProvider<EnviadorDeEmail> enviador,
                              CadastroTreinadorService cadastro, ConsultoriaRepository consultorias) {
        this.emails = emails;
        this.enviador = enviador;
        this.cadastro = cadastro;
        this.consultorias = consultorias;
    }

    /** Há envio de e-mail de verdade para o código do aceite (a regra do código do aluno: o provedor {@code log} só finge). */
    public boolean codigoDisponivel() {
        return cadastro.emailDisponivel();
    }

    /**
     * Manda o código de 6 dígitos do aceite ao e-mail do convite, fora da requisição (thread virtual), depois de o código estar
     * gravado. Sai com o nome da consultoria e nunca com o responder-para (a resposta citaria o código a um endereço que a
     * consultoria escolhe); o nome vai só no assunto, sem quebras de linha. Sem link no texto. Falha só vira aviso sem dado.
     */
    public void enviarCodigo(String email, String codigo, UUID consultoriaId) {
        EnviadorDeEmail envio = enviador.getIfAvailable();
        if (envio == null) {
            return;
        }
        var consultoria = consultorias.findById(consultoriaId).orElse(null);
        String nome = consultoria == null || consultoria.getNome() == null ? "" : consultoria.getNome().replaceAll("[\\r\\n]+", " ").strip();
        String assunto = "Código para entrar na equipe" + (nome.isEmpty() ? "" : " - " + nome);
        long minutos = CodigoDeSeisDigitos.VALIDADE.toMinutes();
        String motivo = "Use este código para aceitar o convite para a equipe.";
        String aviso = "Ele vale por " + minutos + " minutos e só pode ser usado uma vez. Se não foi você que pediu, ignore este e-mail "
                + "e não passe o código a ninguém.";
        String texto = motivo + "\n\nSeu código: " + codigo + "\n\n" + aviso;
        String html = "<!doctype html><html><body style=\"font-family:sans-serif\"><p>" + motivo + "</p><p>Seu código: <b>" + codigo
                + "</b></p><p>" + aviso + "</p></body></html>";
        var r = consultoria == null ? null : RemetenteDaConsultoria.de(consultoria);
        EnviadorDeEmail.Mensagem mensagem;
        try {
            mensagem = new EnviadorDeEmail.Mensagem(email, assunto, texto, html, r == null ? null : r.nomeRemetente(), null,
                    r == null ? null : r.remetente());
        } catch (IllegalArgumentException semRemetente) {
            mensagem = new EnviadorDeEmail.Mensagem(email, assunto, texto, html);
        }
        EnviadorDeEmail.Mensagem pronta = mensagem;
        Thread.ofVirtual().name("convite-equipe-codigo").start(() -> {
            try {
                envio.enviar(pronta);
            } catch (RuntimeException falha) {
                LOG.warn("Código do aceite do convite de equipe gravado, mas o e-mail não foi enviado ({}).", falha.getClass().getSimpleName());
            }
        });
    }

    /** Convite do sistema (a Central cria a consultoria): sai com o nome da plataforma. */
    public boolean enviar(String email, String link) {
        return enviar(email, link, null);
    }

    /**
     * Convite de equipe de uma consultoria: sai com o nome dela ({@link RemetenteDaConsultoria}), mas nunca com o responder-para
     * da Marca. Quem responde ao e-mail ("não pedi isso") cita o link, e o responder-para é um endereço que a própria consultoria
     * que convida escolhe: com ele, ela receberia o código e aceitaria o convite no lugar do dono do e-mail.
     */
    public boolean enviar(String email, String link, UUID consultoriaId) {
        EmailsDeAcesso envio = emails.getIfAvailable();
        if (envio == null) {
            return false;
        }
        try {
            var r = consultoriaId == null ? null : consultorias.findById(consultoriaId).map(RemetenteDaConsultoria::de).orElse(null);
            if (r != null) {
                try {
                    envio.enviarConvite(email, link, r.nomeRemetente(), null, r.remetente());
                    return true;
                } catch (IllegalArgumentException semRemetente) {
                    // A biblioteca recusou o remetente (nunca devia: a Marca usa as mesmas regras): uma tentativa sem ele, sem laço.
                }
            }
            envio.enviarConvite(email, link);
            return true;
        } catch (RuntimeException falha) {
            LOG.warn("Convite de equipe criado, mas o e-mail não foi enviado ({}).", falha.getClass().getSimpleName());
            return false;
        }
    }
}
