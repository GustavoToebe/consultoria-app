package br.com.treinos.api.exames;

import br.com.treinos.api.exames.ExameService.Reserva;
import br.com.treinos.api.fotos.ArquivosDeExame;
import br.com.treinos.api.web.NaoEncontradoException;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** A corrida do anexo: o objeto vai ao bucket entre a reserva e o registro; se o registro falha, a chave nova não pode ficar órfã. */
class ArquivoDeExameServiceTest {

    private static final byte[] PDF = "%PDF-1.7 laudo ficticio".getBytes(StandardCharsets.UTF_8);

    private final ExameService exames = mock(ExameService.class);
    private final ArquivosDeExame arquivos = mock(ArquivosDeExame.class);
    private final ArquivoDeExameService servico = new ArquivoDeExameService(exames, arquivos, mock(LeitorDeExameIa.class));
    private final UUID aluno = UUID.randomUUID();
    private final UUID exame = UUID.randomUUID();
    private final UUID consultoria = UUID.randomUUID();

    private void registroFalha(String tipoAtual) {
        when(exames.reservarArquivo(aluno, exame, true)).thenReturn(new Reserva(consultoria, tipoAtual));
        when(exames.registrarArquivo(any(), any(), org.mockito.ArgumentMatchers.anyBoolean(), anyString(), anyInt()))
                .thenThrow(new NaoEncontradoException("Exame não encontrado."));
    }

    @Test
    void registroQueFalhaApagaAChaveNovaQuandoNaoHaviaArquivo() {
        registroFalha(null);

        assertThatThrownBy(() -> servico.anexar(aluno, exame, true, PDF)).isInstanceOf(NaoEncontradoException.class);

        verify(arquivos).gravar(consultoria, exame, "pdf", PDF);
        verify(arquivos).apagarExtensao(consultoria, exame, "pdf");
    }

    @Test
    void registroQueFalhaNaoApagaAChaveQueJaEraDoExameNoMesmoTipo() {
        registroFalha("PDF");

        assertThatThrownBy(() -> servico.anexar(aluno, exame, true, PDF)).isInstanceOf(NaoEncontradoException.class);

        verify(arquivos, never()).apagarExtensao(any(), any(), anyString());
    }
}
