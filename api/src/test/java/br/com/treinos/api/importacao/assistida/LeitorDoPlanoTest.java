package br.com.treinos.api.importacao.assistida;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.assistida.LeitorDoPlano.PropostaDoPlano;
import br.com.treinos.api.importacao.assistida.ia.CreditosDaLeitura;
import br.com.treinos.api.importacao.assistida.ia.ConfiguracaoIaImportacao;
import br.com.treinos.api.importacao.assistida.ia.InterpretadorClaude;
import br.com.treinos.api.importacao.assistida.ia.InterpretadorGemini;
import br.com.treinos.api.importacao.assistida.ia.InterpretadorPorRegras;
import br.com.treinos.api.importacao.assistida.ia.RoteadorInterpretadorIa;
import br.com.treinos.api.leitura.Alvo;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.web.ValidacaoException;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

/**
 * A parte de treino, dieta e mobilidade da leitura única sem IA ligada: o formato conhecido é lido pelo código e o resto
 * volta como texto. PDFs fictícios gerados aqui.
 */
class LeitorDoPlanoTest {

    private static final List<String> DIETA = List.of("Ficha de dieta", "Para Fulano Ficticio, em 23/11/2026",
            "Plano Exemplo 01", "Meta de agua: 3 litros por dia", "Cafe da manha", "Alimento Quantidade",
            "Cuscuz 109 g", "Ovo 3 Unidade(s) (150 g)", "Almoco", "Alimento Quantidade", "Arroz branco cozido 150 g",
            "Frango grelhado 120 g");

    private LeitorDoPlano leitor;

    @BeforeEach
    void setup() {
        JsonMapper json = JsonMapper.builder().build();
        ConfiguracaoIaImportacao config = new ConfiguracaoIaImportacao();
        config.setProvedor("regras");
        leitor = new LeitorDoPlano(mock(ImportacaoAssistidaService.class), new RoteadorInterpretadorIa(config,
                new InterpretadorGemini(config, json), new InterpretadorClaude(config, json), new InterpretadorPorRegras(), org.mockito.Mockito.mock(CreditosDaLeitura.class)),
                mock(ReceitaService.class));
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
    void comOPortaoDeSaudeBarradoOTextoNaoVaiAIaEDizOMotivo() throws IOException {
        var roteador = mock(RoteadorInterpretadorIa.class);
        var barrado = new LeitorDoPlano(mock(ImportacaoAssistidaService.class), roteador, mock(ReceitaService.class));

        var ordem = new java.util.ArrayList<String>();
        var r = (PropostaDoPlano) barrado.preparar(Alvo.DIETA, "Almoço: arroz 150 g", null, false, () -> {
            ordem.add("portão");
            return "Motivo fictício.";
        }).apply(ordem::add);
        assertThat(ordem).containsExactly("TEXTO", "portão", "CODIGO"); // conferido na hora do envio, depois da extração

        assertThat(r.aviso()).isEqualTo(LeitorDoPlano.IA_BLOQUEADA);
        assertThat(r.avisos().getFirst()).contains("Motivo fictício.");
        assertThat(r.texto()).contains("arroz 150 g");
        assertThat(r.lidoComIa()).isFalse();
        org.mockito.Mockito.verify(roteador, org.mockito.Mockito.never())
                .interpretarComModo(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
    }

    private PropostaDoPlano ler(Alvo alvo, MockMultipartFile arquivo) throws IOException {
        return (PropostaDoPlano) leitor.preparar(alvo, null, arquivo, false, () -> null).apply(etapa -> { });
    }

    @Test
    void leADietaDoPdfDeFormatoConhecidoSemNomeDoAlunoNaDieta() throws IOException {
        PropostaDoPlano lida = ler(Alvo.DIETA, pdf(DIETA));

        ConteudoDieta d = lida.dieta();
        assertThat(lida.lidoComIa()).isFalse();
        assertThat(d.refeicoes()).extracting(ConteudoDieta.Refeicao::nome).containsExactly("Cafe da manha", "Almoco");
        assertThat(d.aguaLitros()).isEqualByComparingTo("3");
        assertThat(d.refeicoes().get(1).opcoes().getFirst().itens()).extracting(ConteudoDieta.Item::nome)
                .containsExactly("Arroz branco cozido", "Frango grelhado");
        assertThat(d.toString()).doesNotContain("Fulano");
        assertThat(lida.toString()).doesNotContain("Fulano");
    }

    @Test
    void semIaAMobilidadeVoltaComoTextoSemOsMarcadoresDePagina() throws IOException {
        PropostaDoPlano lida = ler(Alvo.MOBILIDADE, pdf(List.of("Aquecimento", "Gato-camelo 2x10")));

        assertThat(lida.texto().lines()).containsExactly("Aquecimento", "Gato-camelo 2x10");
        assertThat(lida.aviso()).isEqualTo("ENVIO_DESLIGADO");
        assertThat(lida.mobilidade()).isNull();
    }

    @Test
    void arquivoSemTextoEOutroFormatoSaoRecusados() throws IOException {
        MockMultipartFile semTexto = pdf(List.of());
        assertThatThrownBy(() -> ler(Alvo.MOBILIDADE, semTexto))
                .isInstanceOfSatisfying(ValidacaoException.class, e -> assertThat(e.getCodigo()).isEqualTo("ARQUIVO_SEM_TEXTO"));
        MockMultipartFile texto = new MockMultipartFile("arquivo", "mobilidade.txt", "text/plain",
                "Gato-camelo 2x10".getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> ler(Alvo.MOBILIDADE, texto)).isInstanceOf(BadRequestException.class);
        MockMultipartFile vazio = new MockMultipartFile("arquivo", "dieta.pdf", "application/pdf", new byte[0]);
        assertThatThrownBy(() -> ler(Alvo.DIETA, vazio)).isInstanceOf(BadRequestException.class);
    }
}
