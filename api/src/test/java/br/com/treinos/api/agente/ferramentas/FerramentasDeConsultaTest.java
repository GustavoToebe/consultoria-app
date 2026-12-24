package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.RascunhosDoAgente;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.pastas.PastaDtos.PastaResumo;
import br.com.treinos.api.pastas.PastaService;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoDetalhe;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoResumo;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.IntFunction;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Plano maior que o teto de uma ferramenta tem de continuar legível: resumo e depois a parte pedida. Dados fictícios. */
class FerramentasDeConsultaTest {

    private final JsonMapper json = JsonMapper.builder().build();
    private final RascunhosDoAgente rascunhos = mock(RascunhosDoAgente.class);
    private final AlunoService alunos = mock(AlunoService.class);
    private final PastaService pastas = mock(PastaService.class);
    private final PlanoTreinoService treinos = mock(PlanoTreinoService.class);
    private final PlanoDietaService dietas = mock(PlanoDietaService.class);
    private final AlunoRepository cadastro = mock(AlunoRepository.class);
    private final CatalogoDeFerramentas catalogo = new CatalogoDeFerramentas(List.of(new FerramentasDeConsulta(alunos,
            mock(AlunosDoEscopo.class), rascunhos, pastas, treinos, dietas, null, null, json, cadastro)), json);
    private final UUID aluno = UUID.randomUUID();
    private final UUID plano = UUID.randomUUID();

    @BeforeEach
    void entrar() {
        var permissoes = Stream.of("AGENTE_USAR", "ALUNO_LER", "TREINO_LER", "DIETA_LER").map(p -> new SimpleGrantedAuthority("PERM_" + p)).toList();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("teste", null, permissoes));
        Aluno ativo = mock(Aluno.class);
        when(ativo.isAtivo()).thenReturn(true);
        when(cadastro.findById(aluno)).thenReturn(Optional.of(ativo));
    }

    @AfterEach
    void sair() {
        SecurityContextHolder.clearContext();
    }

    // ---- apoio ----

    private static <T> List<T> lista(int n, IntFunction<T> f) {
        return IntStream.range(0, n).mapToObj(f).toList();
    }

    private static ConteudoTreino.Sessao sessao(int i, int exercicios, int series) {
        return new ConteudoTreino.Sessao(UUID.randomUUID(), "Treino fictício " + i, 1 + i % 7, "TREINO", null, null, null,
                lista(exercicios, e -> new ConteudoTreino.ExercicioPlano(UUID.randomUUID(), UUID.randomUUID(),
                        "Supino inclinado com halteres fictício " + e, "MAQUINA", null, null, null, null,
                        lista(series, s -> ConteudoTreino.Serie.de(UUID.randomUUID(), "BACK_OFF", 10, 12, null).comDescanso(90)))));
    }

    private static ConteudoDieta.Refeicao refeicao(int i, int opcoes, int itens) {
        return new ConteudoDieta.Refeicao(UUID.randomUUID(), "Refeição fictícia " + i, "12:00", null,
                lista(opcoes, o -> new ConteudoDieta.Opcao(UUID.randomUUID(), "Opção " + o,
                        lista(itens, it -> new ConteudoDieta.Item(UUID.randomUUID(), UUID.randomUUID(),
                                "Arroz integral cozido fictício " + it, BigDecimal.valueOf(150), "g", new BigDecimal("186.00"),
                                new BigDecimal("3.90"), new BigDecimal("38.70"), new BigDecimal("1.50"), false)))));
    }

    private void treino(List<ConteudoTreino.Sessao> sessoes, List<ConteudoTreino.Semana> semanas) {
        when(rascunhos.lerTreino(any(), any())).thenReturn(new PlanoDetalhe<>(resumo(), new ConteudoTreino(null, null, sessoes, null,
                semanas), List.of()));
    }

    private void dieta(List<ConteudoDieta.Refeicao> refeicoes, List<ConteudoDieta.Variacao> variacoes) {
        when(rascunhos.lerDieta(any(), any())).thenReturn(new PlanoDetalhe<>(resumo(), new ConteudoDieta(null, null, null, refeicoes,
                List.of(), null, List.of(), null, null, variacoes), List.of()));
    }

    private PlanoResumo resumo() {
        return new PlanoResumo(plano, aluno, null, "Plano fictício", null, null, true, 0, null, false, 1L, 0, null, false);
    }

    private JsonNode ler(String ferramenta, Object... extras) {
        ObjectNode in = json.createObjectNode().put("alunoId", aluno.toString()).put("planoId", plano.toString());
        for (int i = 0; i < extras.length; i += 2) {
            if (extras[i + 1] instanceof Integer n) in.put((String) extras[i], n.intValue());
            else in.put((String) extras[i], extras[i + 1].toString());
        }
        ContextoDoAgente ctx = new ContextoDoAgente(aluno, "");
        // como o modelo: a entrada vai por referência e o resultado volta com referências
        var r = catalogo.executar(ferramenta, json.readTree(ctx.referencias().ocultar(in.toString())), ctx);
        assertThat(r.erro()).as(r.conteudo()).isFalse();
        String miolo = r.conteudo().substring("<dados_do_sistema>".length(), r.conteudo().length() - "</dados_do_sistema>".length());
        assertThat(miolo.length()).isLessThanOrEqualTo(CatalogoDeFerramentas.RESULTADO_MAXIMO_CARACTERES);
        return ctx.referencias().resolver(json.readTree(miolo));
    }

    // ---- dieta só de aluno liberado ----

    @Test
    void dietaDeAlunoSemAcessoNaoELida() {
        when(cadastro.findById(aluno)).thenReturn(Optional.empty());
        ContextoDoAgente ctx = new ContextoDoAgente(aluno, "");
        var r = catalogo.executar("ler_plano_dieta", json.createObjectNode().put("planoId", ctx.referencias().de(plano)), ctx);
        assertThat(r.erro()).isTrue();
        assertThat(r.conteudo()).contains("inativo ou com o acesso desativado");
        verifyNoInteractions(rascunhos);
    }

    @Test
    void comASaudeBarradaOContextoNaoMandaTituloDePastaNemPlanoDeDieta() {
        var detalhe = mock(br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe.class);
        when(detalhe.id()).thenReturn(aluno);
        when(detalhe.nome()).thenReturn("Aluno Fictício");
        when(alunos.detalhe(aluno)).thenReturn(detalhe);
        var pasta = mock(br.com.treinos.api.pastas.PastaDtos.PastaResumo.class);
        when(pasta.id()).thenReturn(UUID.randomUUID());
        when(pasta.titulo()).thenReturn("Pasta Fictícia Pós Cirurgia");
        when(pastas.listar(aluno)).thenReturn(List.of(pasta));
        when(dietas.listar(aluno)).thenReturn(List.of(resumo()));

        ContextoDoAgente barrado = new ContextoDoAgente(aluno, "");
        barrado.saudeBloqueada("Motivo fictício.");
        var sem = catalogo.executar("ler_contexto_aluno", json.createObjectNode(), barrado);
        assertThat(sem.conteudo()).contains("Aluno Fictício").doesNotContain("Pós Cirurgia", "planosDeDieta", "Plano fictício");
        assertThat(barrado.leuSaude()).isFalse();
        assertThat(barrado.sensibilidades()).isEmpty();

        ContextoDoAgente livre = new ContextoDoAgente(aluno, "");
        var com = catalogo.executar("ler_contexto_aluno", json.createObjectNode(), livre);
        assertThat(com.conteudo()).contains("Pós Cirurgia", "planosDeDieta", "Plano fictício");
        assertThat(livre.leuSaude()).isTrue();
        assertThat(livre.sensibilidades()).hasSize(1);
    }

    // ---- treino ----

    @Test
    void planoQueCabeVemInteiro() {
        var s = sessao(0, 2, 3);
        treino(List.of(s), null);
        JsonNode r = ler("ler_plano_treino");
        assertThat(r.has("orientacao")).isFalse();
        assertThat(r.path("sessoes").get(0).path("exercicios").get(1).path("series")).hasSize(3);
    }

    @Test
    void camposVaziosFicamForaDoResultado() {
        treino(List.of(new ConteudoTreino.Sessao(UUID.randomUUID(), "", null, "DESCANSO", null, null, null, List.of())), null);
        JsonNode s = ler("ler_plano_treino").path("sessoes").get(0);
        assertThat(s.propertyNames()).containsExactly("uid");
    }

    @Test
    void treinoDeSeisDiasCabeEmResumoMaisUmDiaPorLeitura() {
        var sessoes = lista(6, i -> sessao(i, 10, 4));
        treino(sessoes, null);
        assertThat(ler("ler_plano_treino").path("sessoes")).hasSize(6);
        for (var s : sessoes) {
            JsonNode dia = ler("ler_plano_treino", "sessaoUid", s.uid());
            assertThat(dia.has("orientacao")).isFalse();
            assertThat(dia.path("sessoes").get(0).path("exercicios")).hasSize(10);
        }
    }

    @Test
    void planoGrandeViraResumoEASessaoPedidaVemCompleta() {
        var sessoes = lista(6, i -> sessao(i, 8, 4));
        treino(sessoes, null);
        JsonNode r = ler("ler_plano_treino");
        assertThat(r.path("orientacao").asString()).contains("sessaoUid");
        assertThat(r.path("sessoes")).hasSize(6);
        JsonNode ex = r.path("sessoes").get(5).path("exercicios").get(7);
        assertThat(ex.path("uid").asString()).isEqualTo(sessoes.get(5).exercicios().get(7).uid().toString());
        assertThat(ex.path("nome").asString()).isNotBlank();
        assertThat(ex.path("series").asInt()).isEqualTo(4);

        JsonNode parte = ler("ler_plano_treino", "sessaoUid", sessoes.get(3).uid());
        assertThat(parte.path("sessoes")).hasSize(1);
        assertThat(parte.path("sessoes").get(0).path("exercicios").get(0).path("series").get(3).path("uid").asString())
                .isEqualTo(sessoes.get(3).exercicios().get(0).series().get(3).uid().toString());
    }

    @Test
    void sessaoDeDozeExerciciosComSeisSeriesCabeEEAchadaEmQualquerSemana() {
        var semanas = lista(4, i -> new ConteudoTreino.Semana(List.of(sessao(i, 12, 6))));
        treino(List.of(), semanas);
        var alvo = semanas.get(2).sessoes().get(0);
        JsonNode s = ler("ler_plano_treino", "sessaoUid", alvo.uid()).path("sessoes").get(0);
        assertThat(s.path("semana").asInt()).isEqualTo(3);
        assertThat(s.path("exercicios")).hasSize(12);
        assertThat(s.path("exercicios").get(11).path("series")).hasSize(6);
    }

    @Test
    void sessaoQueNaoCabeLeSePorExercicio() {
        var s = sessao(0, 40, 30);
        treino(List.of(s), null);
        JsonNode parte = ler("ler_plano_treino", "sessaoUid", s.uid());
        assertThat(parte.path("orientacao").asString()).contains("exercicioUid");
        assertThat(parte.path("sessoes").get(0).path("exercicios")).hasSize(40);
        JsonNode ex = ler("ler_plano_treino", "exercicioUid", s.exercicios().get(39).uid());
        assertThat(ex.path("exercicios").get(0).path("series")).hasSize(30);
    }

    @Test
    void resumoDePlanoEnormeCabeEmPaginas() {
        var semanas = lista(8, i -> new ConteudoTreino.Semana(lista(20, j -> sessao(j, 10, 4))));
        treino(List.of(), semanas);
        List<String> uids = new ArrayList<>();
        JsonNode r = ler("ler_plano_treino");
        for (int p = 1; p <= r.path("paginas").asInt(); p++) {
            ler("ler_plano_treino", "pagina", p).path("sessoes").forEach(s -> uids.add(s.path("uid").asString()));
        }
        assertThat(uids).hasSize(160).doesNotHaveDuplicates();
    }

    @Test
    void parteInexistenteEErroClaro() {
        treino(List.of(sessao(0, 1, 1)), null);
        ContextoDoAgente ctx = new ContextoDoAgente(aluno, "");
        var r = catalogo.executar("ler_plano_treino", json.createObjectNode().put("alunoId", ctx.referencias().de(aluno))
                .put("planoId", ctx.referencias().de(plano)).put("sessaoUid", "nao-existe"), ctx);
        assertThat(r.erro()).isTrue();
        assertThat(r.conteudo()).contains("Sessão não encontrada");
    }

    // ---- dieta ----

    @Test
    void dietaGrandeViraResumoEARefeicaoDeUmaVariacaoVemCompleta() {
        var variacoes = lista(3, v -> new ConteudoDieta.Variacao(UUID.randomUUID(), "Dia " + v, List.of(v + 1),
                lista(6, i -> refeicao(i, 2, 5))));
        dieta(List.of(), variacoes);
        JsonNode r = ler("ler_plano_dieta");
        assertThat(r.path("orientacao").asString()).contains("refeicaoUid");
        assertThat(r.path("refeicoes")).hasSize(18);
        assertThat(r.path("refeicoes").get(0).path("opcoes").get(1).path("itens").asInt()).isEqualTo(5);

        var alvo = variacoes.get(2).refeicoes().get(4);
        JsonNode ref = ler("ler_plano_dieta", "refeicaoUid", alvo.uid()).path("refeicoes").get(0);
        assertThat(ref.path("variacao").asString()).isEqualTo("Dia 2");
        assertThat(ref.path("opcoes").get(1).path("itens").get(4).path("uid").asString())
                .isEqualTo(alvo.opcoes().get(1).itens().get(4).uid().toString());
    }

    @Test
    void refeicaoEOpcaoEnormesSeLeemPorOpcaoEPagina() {
        var r = refeicao(0, 6, 40);
        dieta(List.of(r), List.of());
        JsonNode parte = ler("ler_plano_dieta", "refeicaoUid", r.uid());
        assertThat(parte.path("orientacao").asString()).contains("opcaoUid");
        assertThat(parte.path("refeicoes").get(0).path("opcoes")).hasSize(6);

        var opcao = r.opcoes().get(5);
        List<String> uids = new ArrayList<>();
        JsonNode primeira = ler("ler_plano_dieta", "opcaoUid", opcao.uid());
        for (int p = 1; p <= Math.max(1, primeira.path("paginas").asInt()); p++) {
            ler("ler_plano_dieta", "opcaoUid", opcao.uid(), "pagina", p).path("opcoes").get(0).path("itens")
                    .forEach(i -> uids.add(i.path("uid").asString()));
        }
        assertThat(uids).containsExactlyElementsOf(opcao.itens().stream().map(i -> i.uid().toString()).toList());
    }

    @Test
    void resumoDeDietaEnormeCabe() {
        var variacoes = lista(7, v -> new ConteudoDieta.Variacao(UUID.randomUUID(), "Dia " + v, List.of(v + 1),
                lista(12, i -> refeicao(i, 6, 2))));
        dieta(List.of(), variacoes);
        JsonNode r = ler("ler_plano_dieta");
        assertThat(r.path("paginas").asInt()).isEqualTo(3);
        assertThat(ler("ler_plano_dieta", "pagina", 3).path("refeicoes")).hasSize(4);
    }

    // ---- contexto do aluno (mesma causa: lista sem limite) ----

    @Test
    void contextoDeAlunoAntigoCabeEFicaComOsMaisRecentes() {
        AlunoDetalhe a = mock(AlunoDetalhe.class);
        when(a.id()).thenReturn(aluno);
        when(a.nome()).thenReturn("Aluno Fictício Antigo");
        when(alunos.detalhe(aluno)).thenReturn(a);
        List<PastaResumo> antigas = lista(80, i -> {
            PastaResumo p = mock(PastaResumo.class);
            when(p.id()).thenReturn(UUID.randomUUID());
            when(p.titulo()).thenReturn("Ciclo fictício " + i);
            return p;
        });
        when(pastas.listar(aluno)).thenReturn(antigas);
        List<PlanoResumo> planos = lista(80, i -> resumo());
        when(treinos.listar(aluno)).thenReturn(planos);
        when(dietas.listar(aluno)).thenReturn(planos);

        JsonNode r = ler("ler_contexto_aluno");
        assertThat(r.path("pastas")).isNotEmpty();
        assertThat(r.path("pastas").get(0).path("titulo").asString()).isEqualTo("Ciclo fictício 0");
        assertThat(r.path("planosDeTreino")).isNotEmpty();
        assertThat(r.path("orientacao").asString()).contains("mais recentes");
    }

    @Test
    void objetivoEObservacoesSoVaoDeAlunoAtivoComAcesso() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("teste", null,
                Stream.of("AGENTE_USAR", "ALUNO_LER", "ALUNO_SENSIVEL_LER").map(p -> new SimpleGrantedAuthority("PERM_" + p)).toList()));
        AlunoDetalhe detalhe = mock(AlunoDetalhe.class);
        when(detalhe.id()).thenReturn(aluno);
        when(detalhe.nome()).thenReturn("Aluno Fictício");
        when(detalhe.objetivo()).thenReturn("Objetivo fictício");
        when(detalhe.observacoes()).thenReturn("Observação fictícia");
        when(alunos.detalhe(aluno)).thenReturn(detalhe);
        Aluno entidade = mock(Aluno.class);
        when(entidade.isAtivo()).thenReturn(true);
        when(cadastro.findById(aluno)).thenReturn(Optional.of(entidade));

        JsonNode r = ler("ler_contexto_aluno");
        assertThat(r.has("objetivo")).isTrue();
        assertThat(r.has("observacoes")).isTrue();

        when(entidade.getAcessoDesativadoEm()).thenReturn(Instant.EPOCH);
        semTextoDaFicha();
        when(entidade.getAcessoDesativadoEm()).thenReturn(null);
        when(entidade.isAnonimizado()).thenReturn(true);
        semTextoDaFicha();
        when(entidade.isAnonimizado()).thenReturn(false);
        when(entidade.isAtivo()).thenReturn(false);
        semTextoDaFicha();
    }

    private void semTextoDaFicha() {
        JsonNode r = ler("ler_contexto_aluno");
        assertThat(r.has("objetivo")).isFalse();
        assertThat(r.has("observacoes")).isFalse();
    }
}
