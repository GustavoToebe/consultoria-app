package br.com.treinos.api.inscricoes;

import br.com.treinos.api.push.PushService;
import br.com.treinos.api.push.TipoDePush;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

/** Falha no aviso de interessado fica no aviso: nunca chega a quem gravou a inscrição. */
class AvisosDeInscricaoTest {

    @Test
    void falhaNoAvisoNaoSobe() {
        PushService push = mock(PushService.class);
        doThrow(new IllegalStateException("fora")).when(push).avisarInscricao(any(), any(), any(), any(), anyBoolean());
        AvisosDeInscricao avisos = new AvisosDeInscricao(push, mock(PlatformTransactionManager.class));
        AvisosDeInscricao.Aviso aviso = new AvisosDeInscricao.Aviso(UUID.randomUUID(), UUID.randomUUID(),
                TipoDePush.INSCRICAO_NOVA, null, false);

        assertThatCode(() -> avisos.avisar(aviso)).doesNotThrowAnyException();
        verify(push).avisarInscricao(aviso.consultoriaId(), aviso.inscricaoId(), TipoDePush.INSCRICAO_NOVA, null, false);
    }
}
