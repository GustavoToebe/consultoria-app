package br.com.treinos.api.exames;

import br.com.treinos.api.exames.ArquivoDeExameService.Original;
import br.com.treinos.api.exames.ExameDtos.PropostaDoExame;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** O que a leitura devolve conforme a resposta da IA. Valores fictícios. */
class LeituraDeExameServiceTest {

    private static byte[] laudo(String... linhas) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage pagina = new PDPage();
            doc.addPage(pagina);
            try (PDPageContentStream cs = new PDPageContentStream(doc, pagina)) {
                cs.beginText();
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                cs.newLineAtOffset(50, 700);
                for (String linha : linhas) {
                    cs.showText(linha);
                    cs.newLineAtOffset(0, -16);
                }
                cs.endText();
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

    @Test
    void iaSemNadaDevolveALeituraDoCodigoComAviso() throws IOException {
        LeitorDeExameIa ia = mock(LeitorDeExameIa.class);
        when(ia.disponivel()).thenReturn(true);
        when(ia.ler(any(), any())).thenReturn(List.of());
        var service = new LeituraDeExameService(null, null, ia, null);
        var contexto = new ExameService.ContextoDaLeitura("Aluno Ficticio", new MarcadoresConhecidos(Map.of()));

        PropostaDoExame proposta = service.ler(List.of(new Original("PDF", laudo("Glicose 92 mg/dL", "Exame inventado 10"))),
                contexto, etapa -> { });

        assertThat(proposta.aviso()).isEqualTo("IA_FALHOU");
        assertThat(proposta.lidoComIa()).isFalse();
        assertThat(proposta.coletas()).singleElement()
                .satisfies(c -> assertThat(c.marcadores()).extracting(ExameDtos.MarcadorProposto::nome).containsExactly("Glicose"));
    }

    @Test
    void semCreditosFicaALeituraDoCodigoComAvisoESemTextoARecusaEClara() throws IOException {
        LeitorDeExameIa ia = mock(LeitorDeExameIa.class);
        when(ia.disponivel()).thenReturn(true);
        when(ia.ler(any(), any())).thenThrow(new br.com.plataforma.comum.web.ConflictException("Sem saldo.", "CREDITOS_IA_ESGOTADOS"));
        var service = new LeituraDeExameService(null, null, ia, null);
        var contexto = new ExameService.ContextoDaLeitura("Aluno Ficticio", new MarcadoresConhecidos(Map.of()));

        PropostaDoExame proposta = service.ler(List.of(new Original("PDF", laudo("Glicose 92 mg/dL", "Exame inventado 10"))),
                contexto, etapa -> { });

        assertThat(proposta.aviso()).isEqualTo("CREDITOS_IA_ESGOTADOS");
        assertThat(proposta.coletas()).isNotEmpty();
        assertThatThrownBy(() -> service.ler(List.of(new Original("JPEG", new byte[] {1})), contexto, etapa -> { }))
                .hasMessageStartingWith("Seus créditos de IA acabaram");
    }
}
