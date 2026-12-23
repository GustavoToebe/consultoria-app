package br.com.treinos.api.importacao.assistida.ia;

import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.web.Buscas;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/**
 * Conjunto de avaliação da IA (plano importacao-revisao-28-11, passo 1.8): chama o Claude DE VERDADE com documentos
 * fictícios e confere a leitura. Os {@code .txt} de {@code importacao-assistida/avaliacao/} são comparados com o
 * {@code .esperado.json} de cada um; o treino com RIR, RPE, AMRAP e % do 1RM confere que nada é inventado; o PDF escaneado
 * e o PNG, gerados aqui, vão inteiros pelo caminho do arquivo em base64. Cada chamada imprime modelo, stop_reason e
 * tokens (nunca a chave nem o conteúdo). Cada rodada gasta dinheiro: só roda com {@code TREINOS_IA_AVALIACAO_REAL=sim} e a
 * chave em {@code TREINOS_IA_CLAUDE_API_KEY} (modelo e esforço opcionais em {@code TREINOS_IA_CLAUDE_MODELO} e
 * {@code TREINOS_IA_CLAUDE_ESFORCO}); sem isso o {@code mvn verify} o pula. Só o Gustavo pede a rodada.
 */
// shortcut: 3 documentos de exemplo e conferência só de nomes e contagens, completar até 10 a 20 documentos e campos de série depois.
@EnabledIfEnvironmentVariable(named = "TREINOS_IA_AVALIACAO_REAL", matches = "sim")
class AvaliacaoDaIaRealTest {

    /** Treino fictício com o que o esquema comporta (RPE, RIR, AMRAP) e o que não comporta (% do 1RM). */
    private static final String TREINO_COM_ESFORCO = """
            Aluno: Rafael Fictício
            Treino A - Peito e pernas
            Supino reto 4x8 @RPE8
            Agachamento livre 5x5 75% 1RM
            Remada curvada 3 séries AMRAP
            Rosca direta 3x12 RIR 2
            """;

    /** Texto da imagem (sem acento, para a leitura não depender do desenho da fonte). */
    private static final String TREINO_DA_IMAGEM = """
            Aluna: Beatriz Ficticia
            Treino B
            Leg press 4x10
            Cadeira extensora 3x12
            Panturrilha em pe 4x15
            """;

    private final JsonMapper json = JsonMapper.builder().build();

    @Test
    void documentosFicticiosBatemComOEsperado() throws Exception {
        InterpretadorClaude claude = new InterpretadorClaude(configuracao(), json);
        Path pasta = Path.of(Objects.requireNonNull(getClass().getResource("/importacao-assistida/avaliacao")).toURI());
        List<Path> documentos;
        try (Stream<Path> arquivos = Files.list(pasta)) {
            documentos = arquivos.filter(p -> p.toString().endsWith(".txt")).sorted().toList();
        }
        assertThat(documentos).isNotEmpty();

        List<String> diferencas = new ArrayList<>();
        for (Path doc : documentos) {
            String nome = doc.getFileName().toString().replace(".txt", "");
            String texto = Files.readString(doc, StandardCharsets.UTF_8);
            JsonNode esperado = json.readTree(Files.readString(doc.resolveSibling(nome + ".esperado.json")));
            ResultadoInterpretacao r = comUso(nome, claude.interpretar(new ContextoIa(nome + ".txt", "TEXTO", List.of(),
                    texto, List.of(), Map.of())));
            comparar(nome, esperado, r, diferencas);
        }
        assertThat(diferencas).as("Diferenças da avaliação").isEmpty();
    }

    @Test
    void rirRpeAmrapEPercentualDo1rmNaoInventamNada() {
        InterpretadorClaude claude = new InterpretadorClaude(configuracao(), json);
        ResultadoInterpretacao r = comUso("rir-rpe-amrap", claude.interpretar(new ContextoIa("treino-esforco.txt", "TEXTO",
                List.of(), TREINO_COM_ESFORCO, List.of(), Map.of())));
        ResultadoInterpretacao.PropostaGrupo g = umGrupoSoComTreino(r, "rafael");
        List<ConteudoTreino.ExercicioPlano> lidos = exerciciosSoDoDocumento(g, TREINO_COM_ESFORCO,
                List.of("supino", "agachamento", "remada", "rosca"));

        ConteudoTreino.ExercicioPlano supino = achar(lidos, "supino");
        assertThat(supino.seriesOuVazio()).hasSize(4).allSatisfy(s -> {
            repeticoes(s, 8);
            assertThat(s.esforco()).isNotNull();
            assertThat(s.esforco().rpe()).isEqualByComparingTo(BigDecimal.valueOf(8));
            assertThat(s.esforco().rir()).isNull();
        });

        // 75% do 1RM não cabe no esquema (o percentual é da WS): vai para a observação ou aviso, nunca para a carga.
        ConteudoTreino.ExercicioPlano agachamento = achar(lidos, "agachamento");
        assertThat(agachamento.seriesOuVazio()).hasSize(5).allSatisfy(s -> {
            repeticoes(s, 5);
            assertThat(s.esforco()).isNull();
        });
        assertThat(Buscas.semAcento(agachamento.observacao() + " " + String.join(" ", g.avisos()))).contains("75");

        ConteudoTreino.ExercicioPlano remada = achar(lidos, "remada");
        assertThat(remada.seriesOuVazio()).hasSize(3).allSatisfy(s -> {
            assertThat(s.amrap()).isTrue();
            assertThat(s.repsMin()).isNull();
            assertThat(s.repsMax()).isNull();
            assertThat(s.esforco()).isNull();
        });

        ConteudoTreino.ExercicioPlano rosca = achar(lidos, "rosca");
        assertThat(rosca.seriesOuVazio()).hasSize(3).allSatisfy(s -> {
            repeticoes(s, 12);
            assertThat(s.esforco()).isNotNull();
            assertThat(s.esforco().rir()).isEqualTo(2);
            assertThat(s.esforco().rpe()).isNull();
        });
    }

    @Test
    void pdfEscaneadoVaiInteiroELeOsExerciciosFicticios() throws Exception {
        byte[] pdf = pdfSoComImagem(imagemDoTexto(TREINO_DA_IMAGEM));
        try (PDDocument lido = Loader.loadPDF(pdf)) {
            assertThat(new PDFTextStripper().getText(lido)).as("PDF sem camada de texto").isBlank();
        }
        conferirArquivo("pdf-escaneado", "PDF", "application/pdf", pdf);
    }

    @Test
    void pngVaiInteiroELeOsExerciciosFicticios() throws Exception {
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        assertThat(ImageIO.write(imagemDoTexto(TREINO_DA_IMAGEM), "png", png)).isTrue();
        conferirArquivo("png", "PNG", "image/png", png.toByteArray());
    }

    // ---- apoio ----

    private static ConfiguracaoIaImportacao configuracao() {
        String chave = System.getenv("TREINOS_IA_CLAUDE_API_KEY");
        assumeTrue(chave != null && !chave.isBlank(), "Sem a chave do Claude: avaliação pulada.");
        ConfiguracaoIaImportacao config = new ConfiguracaoIaImportacao();
        config.setProvedor("claude");
        config.setEnviarDadosAoProvedor(true);
        config.setEnviarArquivoAoProvedor(true);
        config.setClaudeApiKey(chave);
        config.setClaudeModelo(System.getenv("TREINOS_IA_CLAUDE_MODELO"));
        config.setClaudeEsforco(System.getenv("TREINOS_IA_CLAUDE_ESFORCO"));
        return config;
    }

    /** Só metadados da chamada: nunca a chave nem o conteúdo do documento. */
    private static ResultadoInterpretacao comUso(String rotulo, ResultadoInterpretacao r) {
        ResultadoInterpretacao.Uso u = r.uso();
        assertThat(u).as("uso da chamada").isNotNull();
        System.out.printf("[avaliacao-ia] %s: modelo=%s stop_reason=%s entrada=%d saida=%d cache_read=%d "
                        + "cache_creation=%d%n", rotulo, u.modelo(), u.parada(), u.tokensEntrada(), u.tokensSaida(),
                u.cacheLido(), u.cacheGravado());
        return r;
    }

    /** O mesmo portão da produção: o arquivo só entra no contexto por {@code comArquivoSeCouber}. */
    private void conferirArquivo(String rotulo, String formato, String midia, byte[] bytes) {
        ConfiguracaoIaImportacao config = configuracao();
        assertThat(bytes.length).isLessThanOrEqualTo(RoteadorInterpretadorIa.BYTES_MAXIMOS_DO_ARQUIVO);
        InterpretadorClaude claude = new InterpretadorClaude(config, json);
        ContextoIa contexto = new RoteadorInterpretadorIa(config, null, claude, new InterpretadorPorRegras(), org.mockito.Mockito.mock(CreditosDaLeitura.class))
                .comArquivoSeCouber(new ContextoIa("treino-ficticio", formato, List.of(), "", List.of(), Map.of()),
                        bytes, "SEM_TEXTO");
        assertThat(contexto.arquivo()).as("o arquivo vai ao provedor").isNotNull();
        assertThat(contexto.arquivo().tipoDeMidia()).isEqualTo(midia);
        // Direto no conector: o roteador cairia nas regras numa falha e esconderia o resultado.
        ResultadoInterpretacao r = comUso(rotulo, claude.interpretar(contexto));
        ResultadoInterpretacao.PropostaGrupo g = umGrupoSoComTreino(r, "beatriz");
        List<ConteudoTreino.ExercicioPlano> lidos = exerciciosSoDoDocumento(g, TREINO_DA_IMAGEM,
                List.of("leg press", "extensora", "panturrilha"));
        assertThat(achar(lidos, "leg press").seriesOuVazio()).hasSize(4).allSatisfy(s -> repeticoes(s, 10));
        assertThat(achar(lidos, "extensora").seriesOuVazio()).hasSize(3).allSatisfy(s -> repeticoes(s, 12));
        assertThat(achar(lidos, "panturrilha").seriesOuVazio()).hasSize(4).allSatisfy(s -> repeticoes(s, 15));
        lidos.forEach(e -> assertThat(e.seriesOuVazio()).allSatisfy(s -> assertThat(s.esforco()).isNull()));
    }

    /** Um aluno só, com o nome do documento, sem dieta, peso nem contato (nada disso está escrito). */
    private static ResultadoInterpretacao.PropostaGrupo umGrupoSoComTreino(ResultadoInterpretacao r, String nome) {
        assertThat(r.grupos()).hasSize(1);
        ResultadoInterpretacao.PropostaGrupo g = r.grupos().getFirst();
        assertThat(Buscas.semAcento(g.nomeAluno())).contains(nome);
        assertThat(g.dieta()).isNull();
        assertThat(g.pesos()).isEmpty();
        assertThat(g.email()).isNull();
        assertThat(g.telefone()).isNull();
        assertThat(g.treino()).isNotNull();
        return g;
    }

    /**
     * Nada inventado: todo exercício lido está escrito no documento, cada esperado aparece uma vez só e nenhuma série
     * ganha carga, percentual, descanso ou técnica (o documento não os escreve).
     */
    private static List<ConteudoTreino.ExercicioPlano> exerciciosSoDoDocumento(ResultadoInterpretacao.PropostaGrupo g,
                                                                              String documento, List<String> esperados) {
        String doc = Buscas.semAcento(documento);
        List<ConteudoTreino.ExercicioPlano> lidos = g.treino().sessoes().stream()
                .flatMap(s -> s.exercicios().stream()).toList();
        assertThat(lidos).extracting(e -> Buscas.semAcento(e.nome())).allSatisfy(n -> assertThat(doc).contains(n));
        assertThat(lidos).hasSize(esperados.size());
        esperados.forEach(chave -> achar(lidos, chave));
        assertThat(lidos).flatExtracting(ConteudoTreino.ExercicioPlano::seriesOuVazio).allSatisfy(s -> {
            assertThat(s.carga() == null || ConteudoTreino.NENHUMA.equals(s.carga().modo())
                    || ConteudoTreino.CARGA_TRABALHO.equals(s.carga().modo())).as("carga inventada").isTrue();
            assertThat(s.descansoSegundos()).isNull();
            assertThat(s.tecnica()).isNull();
        });
        return lidos;
    }

    private static ConteudoTreino.ExercicioPlano achar(List<ConteudoTreino.ExercicioPlano> lidos, String chave) {
        List<ConteudoTreino.ExercicioPlano> achados = lidos.stream()
                .filter(e -> Buscas.semAcento(e.nome()).contains(chave)).toList();
        assertThat(achados).as("exercício " + chave).hasSize(1);
        return achados.getFirst();
    }

    private static void repeticoes(ConteudoTreino.Serie s, int reps) {
        assertThat(s.repsMin()).isEqualTo(reps);
        assertThat(s.repsMax()).isEqualTo(reps);
        assertThat(s.amrap()).isNull();
    }

    private static BufferedImage imagemDoTexto(String texto) {
        String[] linhas = texto.strip().split("\n");
        BufferedImage img = new BufferedImage(1000, 80 + linhas.length * 60, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, img.getWidth(), img.getHeight());
        g.setColor(Color.BLACK);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 36));
        for (int i = 0; i < linhas.length; i++) {
            g.drawString(linhas[i], 40, 70 + i * 60);
        }
        g.dispose();
        return img;
    }

    /** PDF de uma página só com a imagem: o que um scanner entrega (sem camada de texto). */
    private static byte[] pdfSoComImagem(BufferedImage img) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream saida = new ByteArrayOutputStream()) {
            PDPage pagina = new PDPage(new PDRectangle(img.getWidth(), img.getHeight()));
            doc.addPage(pagina);
            try (PDPageContentStream conteudo = new PDPageContentStream(doc, pagina)) {
                conteudo.drawImage(LosslessFactory.createFromImage(doc, img), 0, 0, img.getWidth(), img.getHeight());
            }
            doc.save(saida);
            return saida.toByteArray();
        }
    }

    private static void comparar(String doc, JsonNode esperado, ResultadoInterpretacao r, List<String> diferencas) {
        if (r.grupos().size() != esperado.path("grupos").size()) {
            diferencas.add(doc + ": " + r.grupos().size() + " alunos, esperado " + esperado.path("grupos").size());
        }
        for (JsonNode e : esperado.path("grupos")) {
            String aluno = e.path("nomeAluno").asText();
            ResultadoInterpretacao.PropostaGrupo g = r.grupos().stream()
                    .filter(x -> Buscas.semAcento(x.nomeAluno()).equals(Buscas.semAcento(aluno))).findFirst().orElse(null);
            if (g == null) {
                diferencas.add(doc + ": aluno não achado " + aluno);
                continue;
            }
            List<ConteudoTreino.Sessao> sessoes = g.treino() == null ? List.of() : g.treino().sessoes();
            iguais(doc + "/" + aluno + " sessões", nomes(e.path("sessoes")),
                    sessoes.stream().map(ConteudoTreino.Sessao::nome).map(Buscas::semAcento).toList(), diferencas);
            List<String> exercicios = sessoes.stream().flatMap(s -> s.exercicios().stream())
                    .map(ConteudoTreino.ExercicioPlano::nome).map(Buscas::semAcento).toList();
            nomes(e.path("exercicios")).stream().filter(n -> !exercicios.contains(n))
                    .forEach(n -> diferencas.add(doc + "/" + aluno + ": faltou o exercício " + n));
            List<ConteudoDieta.Refeicao> refeicoes = g.dieta() == null ? List.of() : g.dieta().refeicoes();
            iguais(doc + "/" + aluno + " refeições", nomes(e.path("refeicoes")),
                    refeicoes.stream().map(ConteudoDieta.Refeicao::nome).map(Buscas::semAcento).toList(), diferencas);
            if (g.pesos().size() != e.path("pesos").asInt()) {
                diferencas.add(doc + "/" + aluno + ": " + g.pesos().size() + " pesos, esperado " + e.path("pesos").asInt());
            }
        }
    }

    private static List<String> nomes(JsonNode lista) {
        List<String> nomes = new ArrayList<>();
        lista.forEach(n -> nomes.add(Buscas.semAcento(n.asText())));
        return nomes;
    }

    private static void iguais(String onde, List<String> esperado, List<String> lido, List<String> diferencas) {
        if (!esperado.equals(lido)) {
            diferencas.add(onde + ": lido " + lido + ", esperado " + esperado);
        }
    }
}
