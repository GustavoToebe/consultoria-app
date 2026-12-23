package br.com.treinos.api.dominioemail;

import br.com.plataforma.comum.auth.EnvioDeEmailException;
import br.com.plataforma.comum.auth.EnviadorDeEmail;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.UUID;

/** O endereço próprio no envio e a volta ao remetente da plataforma quando ele não serve. */
@Component
public class RemetenteProprio {

    private static final Logger LOG = LoggerFactory.getLogger(RemetenteProprio.class);

    private final DominioDeEmailProperties propriedades;
    private final DominioDeEmailRepositorio consultas;

    RemetenteProprio(DominioDeEmailProperties propriedades, DominioDeEmailRepositorio consultas) {
        this.propriedades = propriedades;
        this.consultas = consultas;
    }

    /** {@code endereco@dominio} verificado da consultoria; nulo (usa o da plataforma) sem ele ou com a chave desligada. */
    public String enderecoDe(UUID consultoriaId) {
        if (!propriedades.habilitado() || consultoriaId == null) {
            return null;
        }
        return consultas.enderecoVerificado(consultoriaId).orElse(null);
    }

    /**
     * Envia; se falhar com o endereço próprio (domínio que perdeu o DNS, chave de envio sem ele), tenta uma vez com o da
     * plataforma, mantendo o nome e o responder-para. shortcut: num tempo esgotado o primeiro pode ter saído e o aluno
     * recebe dois; trocar quando a biblioteca distinguir recusa de tempo esgotado.
     */
    public static void enviar(EnviadorDeEmail envio, EnviadorDeEmail.Mensagem mensagem) {
        try {
            envio.enviar(mensagem);
        } catch (EnvioDeEmailException e) {
            if (mensagem.remetente() == null) {
                throw e;
            }
            LOG.warn("E-mail com o domínio da consultoria recusado; indo pelo remetente da plataforma.");
            envio.enviar(new EnviadorDeEmail.Mensagem(mensagem.para(), mensagem.assunto(), mensagem.texto(), mensagem.html(),
                    mensagem.nomeRemetente(), mensagem.responderPara(), null));
        }
    }
}
