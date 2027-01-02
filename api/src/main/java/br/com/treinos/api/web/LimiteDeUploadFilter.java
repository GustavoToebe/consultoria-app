package br.com.treinos.api.web;

import br.com.plataforma.comum.web.CorpoExcedidoException;
import br.com.plataforma.comum.web.RespostaDeErro;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * O teto do multipart do Spring ({@code spring.servlet.multipart.*}) vale para todas as rotas e foi subido para 10 MiB por causa
 * do original do exame. Este filtro mantém o limite de 1 MiB (o do {@code LimiteCorpoFilter} da plataforma, que não olha
 * multipart) em todo envio multipart que NÃO seja o original do exame, antes de o Tomcat ler o corpo. Recusa com o mesmo 413
 * {@code CORPO_EXCEDIDO} do corpo JSON. shortcut: só vale com {@code Content-Length}; envio em pedaços (sem o cabeçalho) cai no teto
 * do multipart (10 MiB), que nenhum cliente nosso usa; trocar por teto por rota se algum dia importar.
 */
@Component
public class LimiteDeUploadFilter extends OncePerRequestFilter {

    static final long LIMITE_PADRAO_BYTES = 1024L * 1024L;
    /** O original do exame ({@code .../exames/{exameId}/arquivos}) e a leitura do laudo ainda não salvo ({@code .../exames/leituras}). */
    private static final Pattern ORIGINAL_DO_EXAME = Pattern.compile(".*/exames/([^/]+/arquivos|leituras)");
    /** Comprovante de um lançamento do financeiro (PDF ou JPEG de até 5 MB). */
    private static final Pattern COMPROVANTE = Pattern.compile(".*/financeiro/lancamentos/[^/]+/comprovante");
    /** Fonte do assistente (PDF, Word, planilha ou imagem de até 10 MB), no envio e na previsão de créditos. */
    private static final Pattern FONTE_DO_ASSISTENTE = Pattern.compile(".*/agente/fontes(/previsao)?");
    /** O print de "Trazer um link ou print" dos posts: a mesma imagem de até 10 MB das fontes. */
    private static final Pattern PRINT_DO_POST = Pattern.compile(".*/posts/referencia");
    /** "Ensinar com os seus posts": até 20 prints juntos; no ar o proxy corta em 6 MiB, que o app divide entre eles. */
    private static final Pattern PRINTS_DOS_POSTS = Pattern.compile(".*/posts/aprendizado");

    /** Registro de liberação médica, com o anexo (PDF ou JPEG de até 10 MiB, como o original do exame). */
    private static final Pattern LIBERACAO_MEDICA = Pattern.compile(".*/alunos/[^/]+/liberacoes-medicas");

    private final JsonMapper jsonMapper;

    public LimiteDeUploadFilter(JsonMapper jsonMapper) {
        this.jsonMapper = jsonMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String tipo = request.getContentType();
        boolean multipart = tipo != null && tipo.toLowerCase(Locale.ROOT).startsWith("multipart/");
        if (multipart && request.getContentLengthLong() > LIMITE_PADRAO_BYTES && !ORIGINAL_DO_EXAME.matcher(request.getRequestURI()).matches()
                && !FONTE_DO_ASSISTENTE.matcher(request.getRequestURI()).matches()
                && !COMPROVANTE.matcher(request.getRequestURI()).matches()
                && !LIBERACAO_MEDICA.matcher(request.getRequestURI()).matches()
                && !PRINT_DO_POST.matcher(request.getRequestURI()).matches()
                && !PRINTS_DOS_POSTS.matcher(request.getRequestURI()).matches()) {
            CorpoExcedidoException erro = new CorpoExcedidoException();
            RespostaDeErro.escrever(response, request, erro.getStatus(), erro.getMessage(), erro.getCodigo(), jsonMapper);
            return;
        }
        chain.doFilter(request, response);
    }
}
