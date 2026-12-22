package br.com.treinos.api.exames;

import br.com.treinos.api.fotos.ArquivosDeExame;
import br.com.treinos.api.web.NaoEncontradoException;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** A corrida do anexo: o objeto vai ao bucket entre a reserva e o registro; se o registro falha, a chave nova não pode ficar órfã. */
class ArquivoDeExameServiceTest {

    private static final byte[] PDF = "%PDF-1.7 laudo ficticio".getBytes(StandardCharsets.UTF_8);

    private final ExameService exames = mock(ExameService.class);
    private final ArquivosDeExame arquivos = mock(ArquivosDeExame.class);
    private final LeitorDeExameIa leitor = mock(LeitorDeExameIa.class);
    private final ArquivoDeExameService servico = new ArquivoDeExameService(exames, arquivos, leitor);
    private final UUID aluno = UUID.randomUUID();
    private final UUID exame = UUID.randomUUID();
    private final UUID consultoria = UUID.randomUUID();

    @Test
    void registroQueFalhaApagaOObjetoQueJaEstavaNoBucket() {
        when(exames.reservarArquivo(eq(aluno), eq(exame), eq(true), any())).thenReturn(consultoria);
        when(exames.registrarArquivo(any(), any(), anyBoolean(), any(), anyString(), anyInt()))
                .thenThrow(new NaoEncontradoException("Exame não encontrado."));

        assertThatThrownBy(() -> servico.anexar(aluno, exame, true, PDF)).isInstanceOf(NaoEncontradoException.class);

        ArgumentCaptor<UUID> arquivo = ArgumentCaptor.forClass(UUID.class);
        verify(arquivos).gravar(eq(consultoria), arquivo.capture(), eq("pdf"), eq(PDF));
        verify(arquivos).apagarExtensao(consultoria, arquivo.getValue(), "pdf");
        // A reserva (que marca a remoção na fila) usa o mesmo id e vem antes do bucket: o processo pode cair logo depois.
        var ordem = inOrder(exames, arquivos);
        ordem.verify(exames).reservarArquivo(aluno, exame, true, arquivo.getValue());
        ordem.verify(arquivos).gravar(any(), any(), anyString(), any());
    }

    @Test
    void leituraPorIaSoApareceComALeituraDosExamesLigada() {
        when(arquivos.disponivel()).thenReturn(true);
        var servicoDoExame = new ExameService(null, null, null, null, null, arquivos, leitor, null, null, null);

        assertThat(servicoDoExame.leituraPorIa()).isFalse();
        when(leitor.disponivel()).thenReturn(true);
        assertThat(servicoDoExame.leituraPorIa()).isTrue();
    }
}
