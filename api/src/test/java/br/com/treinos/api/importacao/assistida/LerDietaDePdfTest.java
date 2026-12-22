package br.com.treinos.api.importacao.assistida;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.assistida.ImportacaoAssistidaDtos.DietaLidaDoPdf;
import br.com.treinos.api.importacao.assistida.ia.ConfiguracaoIaImportacao;
import br.com.treinos.api.importacao.assistida.ia.InterpretadorClaude;
import br.com.treinos.api.importacao.assistida.ia.InterpretadorGemini;
import br.com.treinos.api.importacao.assistida.ia.InterpretadorPorRegras;
import br.com.treinos.api.importacao.assistida.ia.RoteadorInterpretadorIa;
import br.com.treinos.api.web.ValidacaoException;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

/** "Trazer dieta de PDF": o serviço lê só a dieta de formato conhecido, pelas regras locais. PDFs fictícios gerados aqui. */
class LerDietaDePdfTest {

    private static final List<String> DIETA = List.of("Ficha de dieta", "Para Fulano Ficticio, em 23/11/2026",
            "Plano Exemplo 01", "Meta de agua: 3 litros por dia", "Cafe da manha", "Alimento Quantidade",
            "Cuscuz 109 g", "Ovo 3 Unidade(s) (150 g)", "Almoco", "Alimento Quantidade", "Arroz branco cozido 150 g",
            "Frango grelhado 120 g");

    private ImportacaoAssistidaService service;

    @BeforeEach
    void setup() {
        comPermissoes("DIETA_ALTERAR");
        JsonMapper json = JsonMapper.builder().build();
        ConfiguracaoIaImportacao config = new ConfiguracaoIaImportacao();
        config.setProvedor("regras");
        service = new ImportacaoAssistidaService(mock(ImportacaoSessaoRepository.class),
                mock(ImportacaoArquivoRepository.class), mock(ImportacaoApelidoConsultoriaRepository.class),
                mock(br.com.treinos.api.alunos.AlunoRepository.class), json,
                new RoteadorInterpretadorIa(config, new InterpretadorGemini(config, json),
                        new InterpretadorClaude(config, json), new InterpretadorPorRegras()),
                mock(br.com.treinos.api.receitas.ReceitaService.class));
    }

    @AfterEach
    void limpar() {
        SecurityContextHolder.clearContext();
    }

    private static void comPermissoes(String... codigos) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("u", null,
                java.util.Arrays.stream(codigos).map(c -> new SimpleGrantedAuthority("PERM_" + c)).toList()));
    }

    private static MockMultipartFile pdf(List<String> linhas) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream saida = new ByteArrayOutputStream()) {
            PDPage pagina = new PDPage(PDRectangle.A4);
            doc.addPage(pagina);
            try (PDPageContentStream cs = new PDPageContentStream(doc, pagina)) {
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 10);
                for (int i = 0; i < linhas.size(); i++) {
                    cs.beginText();
                    cs.newLineAtOffset(60, 800 - 20 * i);
                    cs.showText(linhas.get(i));
                    cs.endText();
                }
            }
            doc.save(saida);
            return new MockMultipartFile("arquivo", "dieta.pdf", "application/pdf", saida.toByteArray());
        }
    }

    @Test
    void leADietaDoPdfDeFormatoConhecidoSemNomeDoAlunoNaResposta() throws IOException {
        DietaLidaDoPdf lida = service.lerDietaDePdf(pdf(DIETA));

        ConteudoDieta d = lida.dieta();
        assertThat(d.refeicoes()).extracting(ConteudoDieta.Refeicao::nome).containsExactly("Cafe da manha", "Almoco");
        assertThat(d.aguaLitros()).isEqualByComparingTo("3");
        assertThat(d.refeicoes().get(1).opcoes().getFirst().itens()).extracting(ConteudoDieta.Item::nome)
                .containsExactly("Arroz branco cozido", "Frango grelhado");
        assertThat(lida.toString()).doesNotContain("Fulano");
    }

    @Test
    void semAPermissaoDeAlterarADietaNegaAntesDeLer() {
        comPermissoes("DIETA_LER");
        assertThatThrownBy(() -> service.lerDietaDePdf(pdf(DIETA))).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void pdfDeOutroFormatoDa422PedindoAImportacaoAssistida() {
        assertThatThrownBy(() -> service.lerDietaDePdf(pdf(List.of("Treino A", "Supino 3x10", "Remada 3x10"))))
                .isInstanceOfSatisfying(ValidacaoException.class, e -> {
                    assertThat(e.getCodigo()).isEqualTo("FORMATO_NAO_RECONHECIDO");
                    assertThat(e.getMessage()).contains("importação assistida");
                });
    }

    @Test
    void pdfDeTreinoDeFormatoConhecidoTambemNaoServeParaDieta() {
        assertThatThrownBy(() -> service.lerDietaDePdf(pdf(List.of("Treino 1 | Push", "Supino reto",
                "1 aquec, 2 prep, 3 validas 8", "Crucifixo", "0 aquec, 1 prep, 2 validas 10"))))
                .isInstanceOf(ValidacaoException.class);
    }

    // O "ler-texto" da mobilidade mora no mesmo serviço e usa o mesmo PDF gerado aqui.
    @Test
    void lerTextoDevolveAsLinhasSemOsMarcadoresDePagina() throws IOException {
        var lido = service.lerTextoDoArquivo(pdf(List.of("Aquecimento", "Gato-camelo 2x10")));

        assertThat(lido.texto().lines()).containsExactly("Aquecimento", "Gato-camelo 2x10");
        assertThat(lido.incompleto()).isFalse();
        assertThat(lido.toString()).doesNotContain("Gato");
    }

    @Test
    void lerTextoRecusaPdfSemTextoEOutroFormato() throws IOException {
        assertThatThrownBy(() -> service.lerTextoDoArquivo(pdf(List.of())))
                .isInstanceOfSatisfying(ValidacaoException.class, e -> assertThat(e.getCodigo()).isEqualTo("ARQUIVO_SEM_TEXTO"));
        MockMultipartFile texto = new MockMultipartFile("arquivo", "mobilidade.txt", "text/plain",
                "Gato-camelo 2x10".getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> service.lerTextoDoArquivo(texto)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void lerTextoRecusaQuandoAsVagasDeLeituraEstaoOcupadas() throws IOException {
        MockMultipartFile arquivo = pdf(List.of("Gato-camelo 2x10"));
        ImportacaoAssistidaService.LENDO_TEXTO.acquireUninterruptibly(ImportacaoAssistidaService.VAGAS_DE_LEITURA);
        try {
            assertThatThrownBy(() -> service.lerTextoDoArquivo(arquivo))
                    .isInstanceOf(br.com.treinos.api.contratos.PdfOcupadoException.class);
        } finally {
            ImportacaoAssistidaService.LENDO_TEXTO.release(ImportacaoAssistidaService.VAGAS_DE_LEITURA);
        }
    }

    @Test
    void arquivoQueNaoEPdfOuVazioERecusado() {
        MockMultipartFile texto = new MockMultipartFile("arquivo", "dieta.pdf", "application/pdf",
                "nao sou pdf".getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> service.lerDietaDePdf(texto)).isInstanceOf(BadRequestException.class);
        MockMultipartFile vazio = new MockMultipartFile("arquivo", "dieta.pdf", "application/pdf", new byte[0]);
        assertThatThrownBy(() -> service.lerDietaDePdf(vazio)).isInstanceOf(BadRequestException.class);
    }
}
