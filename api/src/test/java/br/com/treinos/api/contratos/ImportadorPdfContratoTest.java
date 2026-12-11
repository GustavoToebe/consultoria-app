package br.com.treinos.api.contratos;

import br.com.treinos.api.contratos.ContratoDtos.ImportarDocxResponse;
import br.com.treinos.api.web.ValidacaoException;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.NEGRITO;
import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.NORMAL;
import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.linha;
import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.misto;
import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.negrito;
import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.pdf;
import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.titulo;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

/** Leitura do PDF do modelo de contrato, sem banco: parágrafos, título, negrito, bordas repetidas e recusas. */
class ImportadorPdfContratoTest {

    @Test
    void juntaParagrafosMarcaTituloENegritoEEscapaOTexto() throws Exception {
        byte[] arquivo = pdf(List.of(List.of(
                titulo(780, "CONTRATO DE CONSULTORIA"),
                linha(750, "Pelo presente instrumento, a CONTRATADA presta"),
                linha(736, "serviços de consultoria esportiva ao contratante."),
                linha(722, "O pagamento vence no dia 10"),
                linha(708, "Maria Exemplo assina como testemunha."),
                linha(694, "A contratada acompanha o contratante em todas as fases do plano de treino e"),
                linha(680, "#ALUNO.NOME# aceita as condições."),
                linha(666, "Nome: #ALUNO.NOME#"),
                linha(652, "CPF: #ALUNO.CPF#"),
                linha(638, "______________________________"),
                linha(624, "CONTRATANTE"),
                negrito(596, "1. DO OBJETO"),
                misto(582, new PdfDeContratoDeTeste.Trecho(NORMAL, "Contratante: "),
                        new PdfDeContratoDeTeste.Trecho(NEGRITO, "#ALUNO.NOME#"),
                        new PdfDeContratoDeTeste.Trecho(NORMAL, " residente na cidade.")),
                linha(554, "Sem ponto no fim"),
                linha(526, "Outro parágrafo depois da linha em branco."),
                linha(512, "<script>alert(1)</script> & fim."))));

        ImportarDocxResponse res = ImportadorPdfContrato.importar("Contrato_Anual.pdf", arquivo);

        assertThat(res.nomeSugerido()).isEqualTo("Contrato Anual");
        assertThat(res.html())
                .startsWith("<h2>CONTRATO DE CONSULTORIA</h2>")
                .contains("<p>Pelo presente instrumento, a CONTRATADA presta serviços de consultoria esportiva ao contratante.</p>")
                // Linha curta seguida de maiúscula não junta: campos ("Nome:", "CPF:") e assinatura ficam um por parágrafo.
                .contains("<p>O pagamento vence no dia 10</p><p>Maria Exemplo assina como testemunha.</p>")
                .contains("<p>A contratada acompanha o contratante em todas as fases do plano de treino e #ALUNO.NOME# aceita as condições.</p>")
                .contains("<p>Nome: #ALUNO.NOME#</p><p>CPF: #ALUNO.CPF#</p><p>______________________________</p><p>CONTRATANTE</p>")
                .contains("<h2>1. DO OBJETO</h2>")
                .contains("<p>Contratante: <strong>#ALUNO.NOME#</strong> residente na cidade.</p>")
                .contains("<p>Sem ponto no fim</p><p>Outro parágrafo depois da linha em branco.")
                .contains("&lt;script&gt;")
                .doesNotContain("<script");
    }

    @Test
    void tiraCabecalhoERodapeRepetidosENumeroDePaginaEJuntaParagrafoEntrePaginas() throws Exception {
        String cabecalho = "Consultoria Exemplo Ltda - CNPJ 00.000.000/0001-00";
        byte[] arquivo = pdf(List.of(
                List.of(linha(800, cabecalho), linha(760, "Cláusula primeira: o contratante declara que"), linha(40, "Página 1 de 3")),
                List.of(linha(800, cabecalho), linha(760, "leu e concorda com este contrato."), linha(746, "Fim da segunda página."),
                        linha(40, "Página 2 de 3")),
                List.of(linha(800, cabecalho), linha(760, "Terceira página com texto."), linha(40, "Página 3 de 3"))));

        String html = ImportadorPdfContrato.importar("c.pdf", arquivo).html();

        assertThat(html)
                .doesNotContain("Consultoria Exemplo")
                .doesNotContain("Página")
                .contains("<p>Cláusula primeira: o contratante declara que leu e concorda com este contrato.</p>")
                .contains("<p>Fim da segunda página.</p><p>Terceira página com texto.</p>");
    }

    @Test
    void formXObjectDesenhadoMilharesDeVezesParaNoTetoDeGlifosEmTempoLimitado() throws Exception {
        // 2.000 letras × 1.000 desenhos = 2 milhões de glifos num arquivo pequeno; o corte é em 200 mil.
        byte[] bomba = PdfDeContratoDeTeste.formRepetido(2_000, 1_000);
        assertThat(bomba.length).isLessThan(ImportadorPdfContrato.MAX_BYTES);
        assertTimeoutPreemptively(Duration.ofSeconds(30), () -> assertThatThrownBy(() -> ImportadorPdfContrato.importar("b.pdf", bomba))
                .isInstanceOf(ValidacaoException.class).extracting("codigo").isEqualTo("PDF_INVALIDO"));
    }

    @Test
    void semVagaParaLerResponde503ComCodigoEMensagemPropriosEDevolveAVaga() throws Exception {
        byte[] arquivo = pdf(List.of(List.of(linha(760, "Texto do contrato."))));
        ImportadorPdfContrato.LENDO.acquire(ImportadorPdfContrato.VAGAS);
        try {
            assertThatThrownBy(() -> ImportadorPdfContrato.importar("c.pdf", arquivo))
                    .isInstanceOf(PdfOcupadoException.class)
                    .satisfies(e -> {
                        assertThat(((PdfOcupadoException) e).getCodigo()).isEqualTo("PDF_IMPORTACAO_OCUPADA");
                        assertThat(e.getMessage()).startsWith("Outro arquivo está sendo lido");
                    });
        } finally {
            ImportadorPdfContrato.LENDO.release(ImportadorPdfContrato.VAGAS);
        }
        // Recusa (422) também devolve a vaga.
        assertThatThrownBy(() -> ImportadorPdfContrato.importar("x.pdf", new byte[]{1})).isInstanceOf(ValidacaoException.class);
        assertThat(ImportadorPdfContrato.LENDO.availablePermits()).isEqualTo(ImportadorPdfContrato.VAGAS);
    }

    @Test
    void pdfSemTextoEhRecusadoComCodigoProprio() throws Exception {
        assertThatThrownBy(() -> ImportadorPdfContrato.importar("escaneado.pdf", pdf(List.of(List.of(), List.of()))))
                .isInstanceOf(ValidacaoException.class)
                .satisfies(e -> {
                    assertThat(((ValidacaoException) e).getCodigo()).isEqualTo("PDF_SEM_TEXTO");
                    assertThat(e.getMessage()).contains("é uma imagem");
                });
    }

    @Test
    void pdfCriptografadoComSenhaDeUsuarioOuSoDeDonoEhRecusado() throws Exception {
        List<List<PdfDeContratoDeTeste.Linha>> paginas = List.of(List.of(linha(760, "Texto protegido.")));
        for (String senha : new String[]{"senha-ficticia", ""}) {
            byte[] arquivo = pdf(paginas, senha);
            assertThatThrownBy(() -> ImportadorPdfContrato.importar("p.pdf", arquivo))
                    .isInstanceOf(ValidacaoException.class)
                    .extracting("codigo").isEqualTo("PDF_PROTEGIDO");
        }
    }

    @Test
    void recusaPaginasDemaisArquivoGrandeENaoPdfSemEcoarConteudo() throws Exception {
        List<List<PdfDeContratoDeTeste.Linha>> muitas = new ArrayList<>(Collections.nCopies(ImportadorPdfContrato.PAGINAS_MAXIMAS + 1, List.of()));
        byte[] longo = pdf(muitas);
        assertThatThrownBy(() -> ImportadorPdfContrato.importar("longo.pdf", longo))
                .isInstanceOf(ValidacaoException.class).extracting("codigo").isEqualTo("PDF_PAGINAS_DEMAIS");

        byte[] grande = new byte[ImportadorPdfContrato.MAX_BYTES + 1];
        Arrays.fill(grande, (byte) ' ');
        System.arraycopy("%PDF-".getBytes(StandardCharsets.ISO_8859_1), 0, grande, 0, 5);
        assertThatThrownBy(() -> ImportadorPdfContrato.importar("grande.pdf", grande))
                .isInstanceOf(ValidacaoException.class).extracting("codigo").isEqualTo("PDF_INVALIDO");

        byte[] naoPdf = "conteudo-sigiloso-nao-pdf".getBytes(StandardCharsets.UTF_8);
        assertThatThrownBy(() -> ImportadorPdfContrato.importar("arquivo-sigiloso.pdf", naoPdf))
                .isInstanceOf(ValidacaoException.class)
                .satisfies(e -> {
                    assertThat(((ValidacaoException) e).getCodigo()).isEqualTo("PDF_INVALIDO");
                    assertThat(e.getMessage()).doesNotContain("sigiloso");
                });

        byte[] corrompido = "%PDF-1.7 lixo-sigiloso".getBytes(StandardCharsets.ISO_8859_1);
        assertThatThrownBy(() -> ImportadorPdfContrato.importar("c.pdf", corrompido))
                .isInstanceOf(ValidacaoException.class).extracting("codigo").isEqualTo("PDF_INVALIDO");
    }
}
