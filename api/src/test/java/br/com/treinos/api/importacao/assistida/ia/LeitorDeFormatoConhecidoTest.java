package br.com.treinos.api.importacao.assistida.ia;

import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.Papel;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.assistida.BlocoTexto;
import br.com.treinos.api.treino.ConteudoTreino;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.ToIntFunction;

import static org.assertj.core.api.Assertions.assertThat;

/** O leitor dos PDFs do formato conhecido (treino "aquec, prep, válidas" e dieta). Só dados fictícios. */
class LeitorDeFormatoConhecidoTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final ConfiguracaoConsultoria CONFIG = ConfiguracaoConsultoria.padrao();

    static String recurso(String nome) throws IOException {
        try (InputStream in = LeitorDeFormatoConhecidoTest.class.getResourceAsStream("/paridade-treino-texto/" + nome)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static ContextoIa contexto(String texto, ToIntFunction<String> grupoDaLinha) {
        String[] linhas = texto.split("\\R");
        List<Integer> grupos = new ArrayList<>();
        for (String l : linhas) {
            grupos.add(grupoDaLinha == null ? 0 : grupoDaLinha.applyAsInt(l));
        }
        BlocoTexto bloco = new BlocoTexto("Página 1", texto, "arquivo.pdf", 1, grupoDaLinha == null ? null : grupos);
        return new ContextoIa("arquivo.pdf", "PDF", List.of(bloco), texto, List.of(), Map.of());
    }

    private static ResultadoInterpretacao.PropostaGrupo grupo(ResultadoInterpretacao r) {
        assertThat(r.grupos()).hasSize(1);
        return r.grupos().getFirst();
    }

    @Test
    void semAAssinaturaNaoLe() {
        assertThat(LeitorDeFormatoConhecido.ler(contexto("Treino A\nSupino 3x10\n", null), CONFIG)).isNull();
        assertThat(LeitorDeFormatoConhecido.ler(contexto("1 aquec, 2 prep, 3 válidas\n", null), CONFIG)).isNull();
    }

    @Test
    void treinoBateComOExemploDeParidadeDoApp() throws Exception {
        ResultadoInterpretacao.PropostaGrupo g = grupo(LeitorDeFormatoConhecido.ler(contexto(recurso("treino.txt"), null), CONFIG));
        assertThat(g.nomeAluno()).isEqualTo("Fulano Fictício");
        assertThat(g.origemDoNome()).isEqualTo(ResultadoInterpretacao.OrigemDoNome.CONTEUDO);
        assertThat(g.treino().objetivo()).isEqualTo("Treino com foco em superiores");
        assertThat(g.treino().orientacoes()).isEqualTo("Sempre anotar reps e peso");
        assertThat(g.dieta()).isNull();
        // Sem a borda lida e com a legenda no topo, o aviso pede os grupos à mão.
        assertThat(g.avisos()).anyMatch(a -> a.contains("borda") && a.contains("não foi lida"));
        assertThat(g.avisos()).anyMatch(a -> a.contains("mais de um dia"));
        assertThat(g.avisos()).anyMatch(a -> a.contains("Abdominal") || a.contains("sem repetições"));
        JsonNode lido = JSON.valueToTree(resumo(g.treino()));
        assertThat(lido).isEqualTo(JSON.readTree(recurso("treino.esperado.json")));
    }

    /** O resumo que o app (paridadeTreinoTexto.test.ts) também monta: papel do tipo, repetições e percentual. */
    static Map<String, Object> resumo(ConteudoTreino treino) {
        List<Object> sessoes = new ArrayList<>();
        for (ConteudoTreino.Sessao s : treino.sessoes()) {
            List<Object> exercicios = new ArrayList<>();
            for (ConteudoTreino.ExercicioPlano e : s.exercicios()) {
                List<Object> series = new ArrayList<>();
                for (ConteudoTreino.Serie x : e.series()) {
                    Map<String, Object> m = new LinkedHashMap<>();
                    Papel papel = CONFIG.tipos().stream().filter(t -> t.codigo().equals(x.tipo())).findFirst().orElseThrow().papel();
                    m.put("papel", papel.name());
                    m.put("repsMin", x.repsMin());
                    m.put("repsMax", x.repsMax());
                    boolean pct = x.carga() != null && ConteudoTreino.PERCENTUAL_WS.equals(x.carga().modo());
                    m.put("percentualMin", pct ? x.carga().percentualMin().intValue() : null);
                    m.put("percentualMax", pct && x.carga().percentualMax() != null ? x.carga().percentualMax().intValue() : null);
                    series.add(m);
                }
                Map<String, Object> ex = new LinkedHashMap<>();
                ex.put("nome", e.nome());
                ex.put("observacao", e.observacao());
                ex.put("series", series);
                exercicios.add(ex);
            }
            Map<String, Object> sessao = new LinkedHashMap<>();
            sessao.put("nome", s.nome());
            sessao.put("diaSemana", s.diaSemana());
            sessao.put("exercicios", exercicios);
            sessoes.add(sessao);
        }
        Map<String, Object> raiz = new LinkedHashMap<>();
        raiz.put("sessoes", sessoes);
        return raiz;
    }

    @Test
    void bordaNoTreinoViraGrupoComATecnicaPeloTamanho() throws Exception {
        // Puxada e Remada na mesma borda (2 = superset); os dois do Push (3 e 4 seguidos) em outra (também superset).
        ResultadoInterpretacao.PropostaGrupo g = grupo(LeitorDeFormatoConhecido.ler(contexto(recurso("treino.txt"), l ->
                l.startsWith("Puxada") || l.startsWith("Remada") || l.startsWith("obs") || l.startsWith("e cotovelos") ? 1
                        : l.startsWith("Supino") || l.startsWith("Elevação") ? 2 : 0), CONFIG));
        ConteudoTreino.Sessao pull = g.treino().sessoes().get(0);
        assertThat(pull.grupos()).hasSize(1);
        assertThat(pull.grupos().getFirst().tecnica()).isEqualTo(ConteudoTreino.SUPERSET);
        assertThat(pull.grupos().getFirst().descansoAposSegundos()).isNull();
        assertThat(pull.exercicios().get(0).grupoUid()).isEqualTo(pull.grupos().getFirst().uid());
        assertThat(pull.exercicios().get(1).grupoUid()).isEqualTo(pull.grupos().getFirst().uid());
        assertThat(pull.exercicios().get(2).grupoUid()).isNull();
        assertThat(g.treino().sessoes().get(1).grupos()).hasSize(1);
        assertThat(g.avisos()).anyMatch(a -> a.contains("2 grupos") && a.contains("descanso"));
        assertThat(g.avisos()).noneMatch(a -> a.contains("não foi lida"));
    }

    @Test
    void tresExerciciosNaBordaViramTriSetEUmSoNaoViraGrupo() throws Exception {
        String texto = """
                Treino X
                Para Fulano Fictício, em 19/11/2026
                Treino 1 l Peito
                Dias: segunda
                Supino 0 aquec, 0 prep, 3 válidas 8
                Crucifixo 0 aquec, 0 prep, 3 válidas 8
                Flexão 0 aquec, 0 prep, 3 válidas 8
                Paralela 0 aquec, 0 prep, 3 válidas 8
                """;
        ResultadoInterpretacao.PropostaGrupo g = grupo(LeitorDeFormatoConhecido.ler(contexto(texto, l ->
                l.startsWith("Supino") || l.startsWith("Crucifixo") || l.startsWith("Flexão") ? 1
                        : l.startsWith("Paralela") ? 2 : 0), CONFIG));
        ConteudoTreino.Sessao s = g.treino().sessoes().getFirst();
        assertThat(s.grupos()).hasSize(1);
        assertThat(s.grupos().getFirst().tecnica()).isEqualTo(ConteudoTreino.TRI_SET);
        assertThat(s.exercicios().get(3).grupoUid()).isNull();
    }

    @Test
    void metodologiaSemTipoDePreparacaoAvisaESegueSemInventar() throws Exception {
        ConfiguracaoConsultoria sem = new ConfiguracaoConsultoria(CONFIG.tipos().stream()
                .filter(t -> t.papel() != Papel.PREPARACAO).toList(), CONFIG.tecnicas(), CONFIG.combinacoes(),
                CONFIG.arredondamentoKg(), "", "");
        ResultadoInterpretacao.PropostaGrupo g = grupo(LeitorDeFormatoConhecido.ler(contexto(recurso("treino.txt"), null), sem));
        assertThat(g.avisos()).anyMatch(a -> a.contains("não tem tipo de preparação") && a.contains("7 séries de preparação"));
        assertThat(g.treino().sessoes().getFirst().exercicios().getFirst().series()).hasSize(4);
    }

    private static final String DIETA = """
            Ficha de dieta
            Para Fulano Fictício, em 23/11/2026
            * Os alimentos agrupados com borda laranja são opções de substituição. Escolha apenas um deles por refeição.
            Plano Exemplo 01
            A Orientação alimentar
            Segunda · Terça · Quarta · Quinta · Sexta · Sábado · Domingo
            Meta de água: 3 litros por dia
            Café da manhã
            Alimento Quantidade
            Pão de forma 2 Fatia(s) média(s) (50 g)
            Cuscuz 109 g
            Ovo 3 Unidade(s) (150 g)
            Almoço
            Alimento Quantidade
            Arroz branco cozido 150 g
            Macarrão cozido 200 g
            Batata cozida 180 g
            Frango grelhado 120 g
            Alimento Quantidade
            Suco de laranja 200 ml
            """;

    @Test
    void dietaLeRefeicoesAguaMedidaCaseiraESubstituicoesDaBorda() {
        ResultadoInterpretacao.PropostaGrupo g = grupo(LeitorDeFormatoConhecido.ler(contexto(DIETA, l ->
                l.startsWith("Arroz") || l.startsWith("Macarrão") || l.startsWith("Batata") ? 1 : 0), CONFIG));
        ConteudoDieta d = g.dieta();
        assertThat(g.nomeAluno()).isEqualTo("Fulano Fictício");
        assertThat(g.treino()).isNull();
        assertThat(d.objetivo()).isEqualTo("Plano Exemplo 01");
        assertThat(d.aguaLitros()).isEqualByComparingTo("3");
        assertThat(d.variacoes()).isEmpty();
        assertThat(d.refeicoes()).extracting(ConteudoDieta.Refeicao::nome).containsExactly("Café da manhã", "Almoço");
        List<ConteudoDieta.Item> cafe = d.refeicoes().get(0).opcoes().getFirst().itens();
        assertThat(cafe).extracting(ConteudoDieta.Item::nome).containsExactly("Pão de forma", "Cuscuz", "Ovo");
        assertThat(cafe.get(0).quantidade()).isEqualByComparingTo("50");
        assertThat(cafe.get(0).unidade()).isEqualTo("g");
        assertThat(cafe.get(0).observacao()).isEqualTo("2 Fatia(s) média(s)");
        assertThat(cafe.get(1).quantidade()).isEqualByComparingTo("109");
        assertThat(cafe.get(1).observacao()).isNull();
        List<ConteudoDieta.Item> almoco = d.refeicoes().get(1).opcoes().getFirst().itens();
        // O grupo vira um item só (o primeiro); os outros vão para a observação e não somam.
        assertThat(almoco).extracting(ConteudoDieta.Item::nome).containsExactly("Arroz branco cozido", "Frango grelhado",
                "Suco de laranja");
        assertThat(almoco.get(0).observacao()).isEqualTo("Ou: Macarrão cozido 200 g · Batata cozida 180 g");
        assertThat(almoco.get(2).unidade()).isEqualTo("ml");
        assertThat(g.avisos()).anyMatch(a -> a.contains("2 alimentos foram lidos como substituição"));
        assertThat(g.avisos()).noneMatch(a -> a.contains("não foi lida"));
    }

    @Test
    void dietaSemABordaLidaAvisaQueOTotalSomaOsSubstitutos() {
        ResultadoInterpretacao.PropostaGrupo g = grupo(LeitorDeFormatoConhecido.ler(contexto(DIETA, null), CONFIG));
        assertThat(g.dieta().refeicoes().get(1).opcoes().getFirst().itens()).hasSize(5);
        assertThat(g.avisos()).anyMatch(a -> a.contains("borda") && a.contains("não foi lida") && a.contains("soma"));
    }

    @Test
    void dietaComVariacoesPorDia() {
        String texto = """
                Ficha de dieta
                Para Fulano Fictício, em 23/11/2026
                Plano Dois
                A Treino
                Segunda · Quarta · Sexta
                Almoço
                Alimento Quantidade
                Arroz 100 g
                B Descanso
                Terça · Quinta
                Almoço
                Alimento Quantidade
                Arroz 50 g
                """;
        ConteudoDieta d = grupo(LeitorDeFormatoConhecido.ler(contexto(texto, null), CONFIG)).dieta();
        assertThat(d.refeicoes()).isEmpty();
        assertThat(d.variacoes()).hasSize(2);
        assertThat(d.variacoes().get(0).dias()).containsExactly(1, 3, 5);
        assertThat(d.variacoes().get(1).dias()).containsExactly(2, 4);
        assertThat(d.variacoes().get(1).refeicoes().getFirst().opcoes().getFirst().itens().getFirst().quantidade())
                .isEqualByComparingTo("50");
    }
}
