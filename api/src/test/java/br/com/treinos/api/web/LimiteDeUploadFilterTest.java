package br.com.treinos.api.web;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** Só o original do exame passa de 1 MiB no multipart; as demais rotas seguem no limite de sempre (413 CORPO_EXCEDIDO). */
class LimiteDeUploadFilterTest {

    private static final int UM_MIB = 1024 * 1024;

    private final LimiteDeUploadFilter filtro = new LimiteDeUploadFilter(JsonMapper.builder().build());
    private final FilterChain cadeia = mock(FilterChain.class);

    private MockHttpServletResponse enviar(String caminho, String tipo, int bytes) throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("PUT", caminho);
        req.setContentType(tipo);
        req.setContent(new byte[bytes]);
        MockHttpServletResponse res = new MockHttpServletResponse();
        filtro.doFilter(req, res, cadeia);
        return res;
    }

    @Test
    void multipartAcimaDeUmMiBForaDoExameRecebe413() throws Exception {
        MockHttpServletResponse res = enviar("/aluno/fotos", "multipart/form-data; boundary=x", UM_MIB + 1);

        assertThat(res.getStatus()).isEqualTo(413);
        assertThat(res.getContentAsString()).contains("CORPO_EXCEDIDO");
        verify(cadeia, never()).doFilter(any(), any());
    }

    @Test
    void multipartAteUmMiBPassaEmQualquerRota() throws Exception {
        assertThat(enviar("/aluno/fotos", "multipart/form-data; boundary=x", UM_MIB).getStatus()).isEqualTo(200);

        verify(cadeia).doFilter(any(), any());
    }

    @Test
    void oOriginalDoExamePassaDeUmMiBNasDuasRotas() throws Exception {
        assertThat(enviar("/aluno/exames/e1/arquivos", "multipart/form-data; boundary=x", 10 * UM_MIB).getStatus()).isEqualTo(200);
        assertThat(enviar("/alunos/a1/exames/e1/arquivos", "multipart/form-data; boundary=x", 10 * UM_MIB).getStatus()).isEqualTo(200);

        verify(cadeia, org.mockito.Mockito.times(2)).doFilter(any(), any());
    }

    @Test
    void oAnexoDaLiberacaoMedicaPassaDeUmMiB() throws Exception {
        assertThat(enviar("/alunos/a1/liberacoes-medicas", "multipart/form-data; boundary=x", 10 * UM_MIB).getStatus()).isEqualTo(200);

        verify(cadeia).doFilter(any(), any());
    }

    @Test
    void osPrintsParaOOverAprenderPassamDeUmMiB() throws Exception {
        assertThat(enviar("/posts/aprendizado", "multipart/form-data; boundary=x", 10 * UM_MIB).getStatus()).isEqualTo(200);

        verify(cadeia).doFilter(any(), any());
    }

    @Test
    void corpoQueNaoEMultipartNaoEDesteFiltro() throws Exception {
        assertThat(enviar("/aluno/fotos", "application/json", 2 * UM_MIB).getStatus()).isEqualTo(200);

        verify(cadeia).doFilter(any(), any());
    }
}
