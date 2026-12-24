package br.com.treinos.api.agenda;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.auth.CodigoDeSeisDigitos;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.RemetenteDaConsultoria;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * Os dois e-mails da reserva online: o código que confirma o endereço e a confirmação com o link de gerenciar. O nome que a
 * pessoa digitou não entra em nenhum (o endereço ainda pode ser de outra). Sai fora da requisição, depois de tudo gravado;
 * falha só vira aviso sem dado.
 */
@Component
class ReservaEmail {

    private static final Logger LOG = LoggerFactory.getLogger(ReservaEmail.class);
    private static final DateTimeFormatter QUANDO = DateTimeFormatter.ofPattern("dd/MM/yyyy 'às' HH:mm");

    private final ObjectProvider<EnviadorDeEmail> enviador;
    private final String appUrl;

    ReservaEmail(ObjectProvider<EnviadorDeEmail> enviador, @Value("${treinos.app-url}") String appUrl) {
        this.enviador = enviador;
        this.appUrl = appUrl.replaceAll("/+$", "");
    }

    /** {@code atendimento}: "Avaliação com Fulana". */
    EnviadorDeEmail.Mensagem codigo(Consultoria c, String para, String codigo, String atendimento, Instant inicio,
                                   ZoneId fuso) {
        return mensagem(c, para, "Código para confirmar sua reserva",
                "Para reservar " + atendimento + " em " + quando(inicio, fuso) + ", use este código:",
                codigo, null,
                "Ele vale por " + CodigoDeSeisDigitos.VALIDADE.toMinutes() + " minutos; até lá o horário fica separado para você. "
                        + "Se não foi você que pediu, ignore este e-mail.");
    }

    EnviadorDeEmail.Mensagem confirmacao(Consultoria c, String para, String credencial, String atendimento, Instant inicio,
                                        ZoneId fuso) {
        return mensagem(c, para, "Reserva confirmada",
                "Sua reserva de " + atendimento + " está confirmada para " + quando(inicio, fuso) + ".",
                null, appUrl + "/reservar/gerenciar#token=" + credencial,
                "Para remarcar ou cancelar, use o link acima. Ele é só seu: não encaminhe este e-mail.");
    }

    void enviar(EnviadorDeEmail.Mensagem mensagem) {
        EnviadorDeEmail envio = enviador.getIfAvailable();
        if (envio == null) {
            return;
        }
        Thread.ofVirtual().name("reserva-email").start(() -> {
            try {
                envio.enviar(mensagem);
            } catch (RuntimeException falha) {
                LOG.warn("Reserva gravada, mas o e-mail não foi enviado ({}).", falha.getClass().getSimpleName());
            }
        });
    }

    private static String quando(Instant inicio, ZoneId fuso) {
        return QUANDO.format(inicio.atZone(fuso))
                + (fuso.equals(Fuso.BRASILIA) ? " (horário de Brasília)" : " (fuso " + fuso.getId() + ")");
    }

    private static EnviadorDeEmail.Mensagem mensagem(Consultoria c, String para, String assunto, String abertura, String codigo,
                                                     String link, String aviso) {
        String texto = abertura + "\n\n" + (codigo == null ? "" : codigo + "\n\n")
                + (link == null ? "" : link + "\n\n") + aviso;
        String html = "<!doctype html><html lang=\"pt-BR\"><body style=\"font-family:sans-serif\"><p>"
                + HtmlUtils.htmlEscape(abertura, "UTF-8") + "</p>"
                + (codigo == null ? "" : "<p style=\"font-size:24px\"><b>" + codigo + "</b></p>")
                + (link == null ? "" : "<p><a href=\"" + HtmlUtils.htmlEscape(link, "UTF-8") + "\">Ver minha reserva</a></p>")
                + "<p>" + HtmlUtils.htmlEscape(aviso, "UTF-8") + "</p></body></html>";
        var r = RemetenteDaConsultoria.de(c);
        try {
            return new EnviadorDeEmail.Mensagem(para, assunto, texto, html, r.nomeRemetente(), r.responderPara(), r.remetente());
        } catch (IllegalArgumentException semRemetente) {
            return new EnviadorDeEmail.Mensagem(para, assunto, texto, html);
        }
    }
}
