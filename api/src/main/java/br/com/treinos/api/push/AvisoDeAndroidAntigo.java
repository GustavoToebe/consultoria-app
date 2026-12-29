package br.com.treinos.api.push;

import br.com.treinos.api.versao.BloqueioDoAndroid;
import br.com.treinos.api.versao.VersaoDoAppRepositorio;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Push "Atualize o app" a quem usa um APK antigo (aluno ou equipe), uma vez por pessoa. Só sai no nível AVISO com
 * {@code TREINOS_ANDROID_AVISO_PUSH=true}, que depende do ok do Gustavo; as duas nascem desligadas. O log leva só contagens.
 */
@Component
class AvisoDeAndroidAntigo {

    private static final Logger LOG = LoggerFactory.getLogger(AvisoDeAndroidAntigo.class);
    private static final int POR_RODADA = 200;

    private final BloqueioDoAndroid bloqueio;
    private final VersaoDoAppRepositorio versoes;
    private final PushRepositorio aparelhos;
    private final PushDeReengajamento push;
    private final PushProperties propriedades;

    AvisoDeAndroidAntigo(BloqueioDoAndroid bloqueio, VersaoDoAppRepositorio versoes, PushRepositorio aparelhos,
                         PushDeReengajamento push, PushProperties propriedades) {
        this.bloqueio = bloqueio;
        this.versoes = versoes;
        this.aparelhos = aparelhos;
        this.push = push;
        this.propriedades = propriedades;
    }

    /** Em horário de gente acordada: a cada hora, das 9h às 18h de Brasília. */
    @Scheduled(cron = "0 15 9-18 * * *", zone = Fuso.ID)
    void rodarAgendado() {
        if (!propriedades.envioAgendado()) {
            return;
        }
        try {
            int enviados = rodar();
            if (enviados > 0) {
                LOG.info("Aviso de APK antigo: {} enviados.", enviados);
            }
        } catch (RuntimeException e) {
            LOG.warn("Aviso de APK antigo falhou ({}).", e.getClass().getSimpleName());
        }
    }

    /** Uma rodada; devolve quantas pessoas receberam. Os testes a chamam à mão. */
    int rodar() {
        if (!bloqueio.avisoPorPush() || !push.habilitado()) {
            return 0;
        }
        int enviados = 0;
        for (var destino : versoes.aAvisar(bloqueio, POR_RODADA)) {
            if (!versoes.reservarAviso(destino)) {
                continue;
            }
            if (push.enviarAosAparelhos(destino.consultoriaId(), aparelhos.tokensDeAndroid(destino.consultoriaId(), destino.usuarioId()),
                    TipoDePush.ATUALIZE_O_APP, bloqueio.mensagemDoAviso())) {
                enviados++;
            } else {
                versoes.liberarAviso(destino); // tenta de novo na próxima hora
            }
        }
        return enviados;
    }
}
