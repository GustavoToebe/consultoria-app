package br.com.treinos.api.importacao.completa;

import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.LeitorDePlanilha.Celula;
import br.com.treinos.api.importacao.completa.MontagemDaImportacao.AlimentoDaBiblioteca;
import br.com.treinos.api.importacao.completa.MontagemDaImportacao.AlunoExistente;
import br.com.treinos.api.importacao.completa.MontagemDaImportacao.Contexto;
import br.com.treinos.api.importacao.completa.MontagemDaImportacao.ExercicioDaBiblioteca;
import br.com.treinos.api.importacao.completa.MontagemDaImportacao.Montagem;
import br.com.treinos.api.importacao.completa.MontagemDaImportacao.Permissoes;
import br.com.treinos.api.importacao.completa.MontagemDaImportacao.PlanosDoAluno;
import br.com.treinos.api.importacao.completa.PlanilhaCompletaDtos.PartePulada;
import br.com.treinos.api.importacao.completa.RespostasDaPlanilha.NomeResolvido;
import br.com.treinos.api.importacao.completa.RespostasDaPlanilha.SuplementoClassificado;
import br.com.treinos.api.treino.ConteudoTreino;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** A montagem da gravação sobre a planilha fictícia do treinador, sem banco (a consultoria vem no {@link Contexto}). */
class MontagemDaImportacaoTest {

    private static final LocalDate HOJE = LocalDate.of(2026, 10, 31);
    private static final Permissoes TODAS = new Permissoes(true, true, true, true, true);
    private static final UUID AVEIA = UUID.randomUUID();

    private static Contexto contexto(Permissoes p, Long vagas, List<String> suplementos, List<AlunoExistente> alunos,
                                     List<ExercicioDaBiblioteca> exercicios) {
        return new Contexto(exercicios, List.of(new AlimentoDaBiblioteca(AVEIA, "Aveia fictícia")), suplementos, List.of(),
                alunos, null, vagas, p, HOJE, v -> v.startsWith("https://youtu.be/"));
    }

    private static Montagem montar(Contexto ctx, RespostasDaPlanilha respostas) {
        LeituraDasAbas.Leitura leitura = LeituraDasAbas.ler("planilha.xlsx", PlanilhaDeTeste.xlsx(PlanilhaDeTeste.abasDoTreinador()));
        return MontagemDaImportacao.montar(leitura, respostas, ctx);
    }

    private static PlanosDoAluno planosDaLinha(Montagem m, int linha) {
        return m.planos().stream().filter(p -> p.dono().linha() != null && p.dono().linha() == linha).findFirst().orElseThrow();
    }

    @Test
    void montaAlunosPesosExerciciosTreinoEDieta() {
        Montagem m = montar(contexto(TODAS, null, List.of(), List.of(), List.of()), RespostasDaPlanilha.VAZIAS);

        assertThat(m.alunosNovos()).hasSize(5);
        assertThat(m.alunosNovos().get(1).email()).isNull(); // "nao-e-email" não entra
        assertThat(m.pesos()).hasSize(2);
        assertThat(m.pesos()).allMatch(p -> p.dono().linha() == 2);
        assertThat(m.exerciciosNovos()).extracting(MontagemDaImportacao.ExercicioNovo::nome)
                .containsExactly("Puxada fictícia", "Remada fictícia");
        assertThat(m.exerciciosNovos().get(1).videoUrl()).isEqualTo("https://youtu.be/abc123");
        assertThat(m.exerciciosNovos().get(1).grupo()).isEqualTo("Costas");

        // AL1 tem treino e dieta; AL2 só dieta; AL6 tem rotina mas o único exercício está sem nome.
        assertThat(m.planos()).hasSize(2);
        PlanosDoAluno al1 = planosDaLinha(m, 2);
        ConteudoTreino treino = al1.treino();
        assertThat(treino.sessoes()).extracting(ConteudoTreino.Sessao::nome).containsExactly("Segunda - Costas", "Treino B");
        assertThat(treino.sessoes().getFirst().diaSemana()).isEqualTo(1);
        assertThat(treino.sessoes().get(1).diaSemana()).isNull();
        // Pela coluna "Ordem": a puxada (1) antes da remada (2).
        assertThat(treino.sessoes().getFirst().exercicios()).extracting(ConteudoTreino.ExercicioPlano::nome)
                .containsExactly("Puxada fictícia", "Remada fictícia");
        assertThat(treino.sessoes().getFirst().exercicios().get(1).series()).hasSize(5);
        assertThat(treino.sessoes().getFirst().exercicios().get(1).observacao()).contains("Obs fictícia");
        // Sem biblioteca, nada liga (os exercícios novos ligam na confirmação, depois de criados).
        assertThat(treino.sessoes()).flatExtracting(ConteudoTreino.Sessao::exercicios)
                .extracting(ConteudoTreino.ExercicioPlano::exercicioId).containsOnlyNulls();
        assertThat(m.faixasRecuperadasDeData()).isEqualTo(1);

        ConteudoDieta dieta = al1.dieta();
        assertThat(dieta.refeicoes()).extracting(ConteudoDieta.Refeicao::nome).containsExactly("Café fictício", "Almoço fictício");
        assertThat(dieta.refeicoes().getFirst().opcoes().getFirst().itens()).extracting(ConteudoDieta.Item::nome)
                .containsExactly("Ovo fictício", "Pão fictício");
        assertThat(dieta.refeicoes().getFirst().opcoes().getFirst().itens().getFirst().unidade()).isEqualTo("un");
        assertThat(dieta.refeicoes().getFirst().observacao()).contains("Pode trocar");
        // Sem biblioteca de suplementos: tudo vai para a lista sensível e fica pendente.
        assertThat(dieta.suplementacao()).isEmpty();
        assertThat(dieta.ergogenicos()).extracting(ConteudoDieta.Ergogenico::nome)
                .containsExactly("Creatina", "Remédio Fictício XYZ");
        assertThat(m.pendencias().suplementosSemClassificacao()).isEqualTo(2);

        PlanosDoAluno al2 = planosDaLinha(m, 3);
        assertThat(al2.treino()).isNull();
        ConteudoDieta.Item aveia = al2.dieta().refeicoes().getFirst().opcoes().getFirst().itens().getFirst();
        assertThat(aveia.alimentoId()).isEqualTo(AVEIA);
        assertThat(aveia.manual()).isFalse();
        assertThat(aveia.kcal()).isEqualByComparingTo("110");

        assertThat(m.partesPuladas()).isEmpty();
        assertThat(m.problemas()).extracting(PlanilhaCompletaDtos.Problema::tipo)
                .contains("EMAIL_INVALIDO", "SEM_DATA", "DATA_NO_FUTURO", "EXERCICIO_SEM_NOME", "ITEM_SEM_ALIMENTO",
                        "SUPLEMENTO_SEM_NOME", "FAIXA_INVALIDA", "QUANTIDADE_DE_WS_ACIMA_DE_10");
    }

    @Test
    void semPermissaoAParteFicaDeFora() {
        Montagem m = montar(contexto(new Permissoes(false, false, false, false, false), null, List.of(), List.of(), List.of()),
                RespostasDaPlanilha.VAZIAS);
        assertThat(m.alunosNovos()).hasSize(5);
        assertThat(m.alunosNovos()).allMatch(a -> a.objetivo() == null && a.observacoes() == null);
        assertThat(m.pesos()).isEmpty();
        assertThat(m.exerciciosNovos()).isEmpty();
        assertThat(m.planos()).isEmpty();
        assertThat(m.partesPuladas()).extracting(PartePulada::parte)
                .contains("PESOS", "EXERCICIOS", "TREINO", "DIETA", "OBJETIVO_E_OBSERVACOES");
    }

    @Test
    void suplementoConhecidoVaiParaASuplementacaoEMedicacaoPedePermissao() {
        Montagem m = montar(contexto(new Permissoes(true, true, true, true, false), null, List.of("Creatina monohidratada"),
                List.of(), List.of()), RespostasDaPlanilha.VAZIAS);
        ConteudoDieta dieta = planosDaLinha(m, 2).dieta();
        assertThat(dieta.suplementacao()).extracting(ConteudoDieta.Suplemento::nome).containsExactly("Creatina");
        assertThat(dieta.suplementacao().getFirst().dose()).isEqualTo("5 g");
        assertThat(dieta.ergogenicos()).isNull();
        assertThat(m.suplementosSensiveisPulados()).isEqualTo(1);
        assertThat(m.partesPuladas()).extracting(PartePulada::parte).contains("MEDICACAO_E_ERGOGENICOS");
    }

    @Test
    void respostaDoTreinadorClassificaOSuplemento() {
        RespostasDaPlanilha r = new RespostasDaPlanilha(List.of(), List.of(), List.of(), List.of(),
                List.of(new SuplementoClassificado("creatina (5g)", "SUPLEMENTO")), List.of());
        ConteudoDieta dieta = planosDaLinha(montar(contexto(TODAS, null, List.of(), List.of(), List.of()), r), 2).dieta();
        assertThat(dieta.suplementacao()).extracting(ConteudoDieta.Suplemento::nome).containsExactly("Creatina");
        assertThat(dieta.ergogenicos()).extracting(ConteudoDieta.Ergogenico::nome).containsExactly("Remédio Fictício XYZ");
    }

    @Test
    void limiteDoPlanoBarraOsAlunosAtivosQueSobram() {
        Montagem m = montar(contexto(TODAS, 2L, List.of(), List.of(), List.of()), RespostasDaPlanilha.VAZIAS);
        assertThat(m.alunosNovos()).hasSize(2);
        assertThat(m.problemas()).filteredOn(p -> "LIMITE_DO_PLANO".equals(p.tipo())).hasSize(3);
    }

    @Test
    void alunoQueJaExisteEReaproveitadoEOPesoDoMesmoDiaNaoEGravado() {
        UUID existente = UUID.randomUUID();
        AlunoExistente um = new AlunoExistente(existente, "Outro nome fictício", "UM@example.com", false,
                Set.of(LocalDate.of(2026, 1, 5)));
        Montagem m = montar(contexto(TODAS, null, List.of(), List.of(um), List.of()), RespostasDaPlanilha.VAZIAS);
        assertThat(m.alunosNovos()).hasSize(4);
        assertThat(m.alunosReaproveitados()).isEqualTo(1);
        assertThat(m.pesosJaRegistrados()).isEqualTo(1);
        assertThat(m.pesos()).hasSize(1);
        assertThat(m.pesos().getFirst().dono().existente()).isEqualTo(existente);
        assertThat(m.planos()).anyMatch(p -> existente.equals(p.dono().existente()) && p.treino() != null);
    }

    @Test
    void doisAlunosQueJaExistemComPesoNoMesmoDiaGravamOsDois() {
        // O Dono de quem já existe não tem linha: a conferência de "peso repetido" não pode juntar dois alunos diferentes.
        UUID um = UUID.randomUUID();
        UUID quatro = UUID.randomUUID();
        List<AlunoExistente> existentes = List.of(
                new AlunoExistente(um, "Outro nome fictício", "UM@example.com", false, Set.of()),
                new AlunoExistente(quatro, "Aluno Quatro", null, false, Set.of()));
        Map<String, List<List<Object>>> abas = new java.util.LinkedHashMap<>(PlanilhaDeTeste.abasDoTreinador());
        abas.put("Histórico Pesos", List.of(PlanilhaDeTeste.CAB_PESOS,
                PlanilhaDeTeste.linha("P1", "AL1", "Aluno Um", PlanilhaDeTeste.data("2026-01-05"), 1, 80.5, null, null),
                PlanilhaDeTeste.linha("P2", "AL4", "Aluno Quatro", PlanilhaDeTeste.data("2026-01-05"), 1, 70, null, null),
                PlanilhaDeTeste.linha("P3", "AL4", "Aluno Quatro", PlanilhaDeTeste.data("2026-01-05"), 1, 71, null, null)));
        LeituraDasAbas.Leitura leitura = LeituraDasAbas.ler("planilha.xlsx", PlanilhaDeTeste.xlsx(abas));
        Montagem m = MontagemDaImportacao.montar(leitura, RespostasDaPlanilha.VAZIAS,
                contexto(TODAS, null, List.of(), existentes, List.of()));

        assertThat(m.pesos()).extracting(p -> p.dono().existente()).containsExactlyInAnyOrder(um, quatro);
        // O repetido de verdade (o mesmo aluno, o mesmo dia) continua recusado.
        assertThat(m.problemas()).filteredOn(p -> "PESO_REPETIDO".equals(p.tipo())).hasSize(1);
    }

    @Test
    void exercicioDaBibliotecaLigaEOCriarEntraNaLista() {
        UUID supino = UUID.randomUUID();
        List<ExercicioDaBiblioteca> biblioteca = List.of(new ExercicioDaBiblioteca(supino, "Supino reto c/ hal.", "LIVRE",
                "https://youtu.be/sup"));
        RespostasDaPlanilha r = new RespostasDaPlanilha(List.of(), List.of(),
                List.of(new NomeResolvido("Xyzzy qwerty", "CRIAR", null)), List.of(), List.of(), List.of());
        Montagem m = montar(contexto(TODAS, null, List.of(), List.of(), biblioteca), r);
        assertThat(m.exerciciosNovos()).extracting(MontagemDaImportacao.ExercicioNovo::nome).contains("Xyzzy qwerty");
        ConteudoTreino.ExercicioPlano ex = planosDaLinha(m, 2).treino().sessoes().get(1).exercicios().stream()
                .filter(e -> e.nome().startsWith("Supino")).findFirst().orElseThrow();
        assertThat(ex.exercicioId()).isEqualTo(supino);
        assertThat(ex.modalidade()).isEqualTo("LIVRE");
        assertThat(ex.videoUrl()).isEqualTo("https://youtu.be/sup");
    }

    @Test
    void abaIgnoradaNaoEntra() {
        // Aba 6 = Treinos_Exercicios.
        RespostasDaPlanilha r = new RespostasDaPlanilha(List.of(new RespostasDaPlanilha.TipoDaAba(6, "IGNORAR")), List.of(),
                List.of(), List.of(), List.of(), List.of());
        Montagem m = montar(contexto(TODAS, null, List.of(), List.of(), List.of()), r);
        assertThat(m.planos()).allMatch(p -> p.treino() == null);
    }

    @Test
    void nomeDeSuplementoEDiaDaSemanaComoNoScript() {
        assertThat(MontagemDaImportacao.nomeDeSuplemento("Creatina (5g) - 5 g")).isEqualTo("creatina");
        assertThat(MontagemDaImportacao.nomeDeSuplemento("Ômega 3 1000mg")).isEqualTo("omega 3");
        assertThat(List.of("Segunda - Costas", "Sábado - Pernas", "Terça-feira", "Dia 1 - Upper", "Segundas").stream()
                .map(MontagemDaImportacao::diaDaSemana).toList())
                .isEqualTo(java.util.Arrays.asList(1, 6, 2, null, null));
        assertThat(MontagemDaImportacao.parecido("creatina", "creatina monohidratada")).isTrue();
        assertThat(MontagemDaImportacao.parecido("whey", "creatina")).isFalse();
        assertThat(Map.of()).isEmpty();
    }

    @Test
    void doisAlunosComMesmoEmailDesempatamPeloNome() {
        UUID idCarlos = UUID.randomUUID();
        UUID idAna = UUID.randomUUID();
        List<AlunoExistente> existentes = List.of(
                new AlunoExistente(idCarlos, "Carlos Silva", "familia@example.com", false, Set.of()),
                new AlunoExistente(idAna, "Ana Silva", "familia@example.com", false, Set.of()));

        Map<String, List<List<Object>>> abas = new java.util.LinkedHashMap<>(PlanilhaDeTeste.abasDoTreinador());
        abas.put("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS,
                PlanilhaDeTeste.linha("C1", "Carlos Silva", "familia@example.com", "Ativo", null, null, null, null)));
        LeituraDasAbas.Leitura leitura = LeituraDasAbas.ler("planilha.xlsx", PlanilhaDeTeste.xlsx(abas));

        Montagem m = MontagemDaImportacao.montar(leitura, RespostasDaPlanilha.VAZIAS,
                contexto(TODAS, null, List.of(), existentes, List.of()));

        assertThat(m.alunosReaproveitados()).isEqualTo(1);
        assertThat(m.alunosNovos()).isEmpty();
        assertThat(m.problemas()).filteredOn(p -> "ALUNO_EMAIL_COMPARTILHADO_AMBIGUO".equals(p.tipo())).isEmpty();
    }

    @Test
    void doisAlunosComMesmoEmailSemCasarNomeGeraProblemaAmbiguo() {
        UUID idCarlos = UUID.randomUUID();
        UUID idAna = UUID.randomUUID();
        List<AlunoExistente> existentes = List.of(
                new AlunoExistente(idCarlos, "Carlos Silva", "familia@example.com", false, Set.of()),
                new AlunoExistente(idAna, "Ana Silva", "familia@example.com", false, Set.of()));

        Map<String, List<List<Object>>> abas = new java.util.LinkedHashMap<>(PlanilhaDeTeste.abasDoTreinador());
        abas.put("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS,
                PlanilhaDeTeste.linha("C1", "Pedro Silva", "familia@example.com", "Ativo", null, null, null, null)));
        LeituraDasAbas.Leitura leitura = LeituraDasAbas.ler("planilha.xlsx", PlanilhaDeTeste.xlsx(abas));

        Montagem m = MontagemDaImportacao.montar(leitura, RespostasDaPlanilha.VAZIAS,
                contexto(TODAS, null, List.of(), existentes, List.of()));

        assertThat(m.alunosReaproveitados()).isEqualTo(0);
        assertThat(m.alunosNovos()).isEmpty();
        assertThat(m.problemas()).filteredOn(p -> "ALUNO_EMAIL_COMPARTILHADO_AMBIGUO".equals(p.tipo())).hasSize(1);
    }

    // ------------------------------------------------------------------------- dono único e aluno repetido (25/11)

    private static Montagem montarAbas(Map<String, List<List<Object>>> abas, List<AlunoExistente> alunos) {
        LeituraDasAbas.Leitura leitura = LeituraDasAbas.ler("planilha.xlsx", PlanilhaDeTeste.xlsx(abas));
        return MontagemDaImportacao.montar(leitura, RespostasDaPlanilha.VAZIAS,
                contexto(TODAS, null, List.of(), alunos, List.of()));
    }

    private static List<Object> linhaDeAluno(String id, String nome, String email) {
        return PlanilhaDeTeste.linha(id, nome, email, null, null, null, null, "Ativo", null);
    }

    @Test
    void omesmoAlunoQueJaExisteNaoViraDoisDonosPorLinhaEPorNome() {
        UUID id = UUID.randomUUID();
        // Na aba de alunos ele é "Ana Planilha" (casa pelo e-mail); na aba de um aluno, "Ana Matriz Fictícia" (casa pelo nome).
        Map<String, List<List<Object>>> abas = new java.util.LinkedHashMap<>();
        abas.put("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS, linhaDeAluno("AL1", "Ana Planilha Fictícia", "ana@example.com")));
        abas.put("Histórico Pesos", List.of(PlanilhaDeTeste.CAB_PESOS,
                PlanilhaDeTeste.linha("P1", "AL1", "x", PlanilhaDeTeste.data("2026-01-05"), 1, 80.5, null, null)));
        abas.put("Ana Matriz Fictícia", List.of(
                PlanilhaDeTeste.linha("Treino A"),
                PlanilhaDeTeste.linha("Exercício", "Séries", "Repetições", "Descanso"),
                PlanilhaDeTeste.linha("Supino fictício", 4, "8-12", "90s")));
        Montagem m = montarAbas(abas, List.of(new AlunoExistente(id, "Ana Matriz Fictícia", "ana@example.com", false, Set.of())));

        assertThat(m.alunosReaproveitados()).isEqualTo(1);
        assertThat(m.alunosNovos()).isEmpty();
        assertThat(AmostraDaPlanilha.ordemDosDonos(m)).hasSize(1);
        assertThat(m.planos()).hasSize(1);
        assertThat(m.planos().getFirst().dono()).isEqualTo(m.pesos().getFirst().dono());
    }

    @Test
    void linhaRepetidaDoMesmoAlunoNaAbaDeAlunosEntraUmaVez() {
        Map<String, List<List<Object>>> abas = new java.util.LinkedHashMap<>();
        abas.put("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS,
                linhaDeAluno("AL1", "Ana Fictícia", "ana@example.com"),
                linhaDeAluno("AL2", "Ana Outro Nome", "ANA@example.com"), // mesmo e-mail
                linhaDeAluno("AL3", "Bia Fictícia", null),
                linhaDeAluno("AL4", "bia  fictícia", null), // mesmo nome, sem e-mail
                linhaDeAluno("AL5", "Caio Fictício", "caio@example.com")));
        Montagem m = montarAbas(abas, List.of());

        assertThat(m.alunosNovos()).extracting(MontagemDaImportacao.AlunoNovo::nome)
                .containsExactly("Ana Fictícia", "Bia Fictícia", "Caio Fictício");
        assertThat(m.problemas()).filteredOn(p -> "ALUNO_REPETIDO".equals(p.tipo()))
                .extracting(PlanilhaCompletaDtos.Problema::linha).containsExactly(3, 5);
        assertThat(m.problemas()).filteredOn(p -> "ALUNO_REPETIDO".equals(p.tipo()))
                .allMatch(p -> "ALUNO".equals(p.campo()) && !p.toString().contains("ana@"));
    }

    @Test
    void mesmoNomeComEmailDiferenteNaoReaproveitaOAlunoQueJaExiste() {
        UUID id = UUID.randomUUID();
        Map<String, List<List<Object>>> abas = Map.of("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS,
                linhaDeAluno("AL1", "Ana Fictícia", "nova@example.com")));
        Montagem m = montarAbas(abas, List.of(new AlunoExistente(id, "Ana Fictícia", "velha@example.com", false, Set.of())));

        assertThat(m.alunosReaproveitados()).isZero();
        assertThat(m.alunosNovos()).extracting(MontagemDaImportacao.AlunoNovo::nome).containsExactly("Ana Fictícia");
        assertThat(m.problemas()).anyMatch(p -> "NOME_IGUAL_EMAIL_DIFERENTE".equals(p.tipo()) && "EMAIL".equals(p.campo())
                && p.linha() == 2);
    }

    @Test
    void mesmoNomeSemEmailDeUmDosLadosContinuaReaproveitando() {
        UUID id = UUID.randomUUID();
        // Sem e-mail na planilha.
        Montagem semNaPlanilha = montarAbas(Map.of("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS,
                linhaDeAluno("AL1", "Ana Fictícia", null))),
                List.of(new AlunoExistente(id, "Ana Fictícia", "velha@example.com", false, Set.of())));
        assertThat(semNaPlanilha.alunosReaproveitados()).isEqualTo(1);
        assertThat(semNaPlanilha.problemas()).noneMatch(p -> "NOME_IGUAL_EMAIL_DIFERENTE".equals(p.tipo()));
        // Sem e-mail no cadastro.
        Montagem semNoCadastro = montarAbas(Map.of("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS,
                linhaDeAluno("AL1", "Ana Fictícia", "nova@example.com"))),
                List.of(new AlunoExistente(id, "Ana Fictícia", null, false, Set.of())));
        assertThat(semNoCadastro.alunosReaproveitados()).isEqualTo(1);
        assertThat(semNoCadastro.alunosNovos()).isEmpty();
    }

    // ------------------------------------------------------------------------- situação em dúvida (15/12)

    private static Montagem montarAbas(Map<String, List<List<Object>>> abas, List<AlunoExistente> alunos,
                                       RespostasDaPlanilha respostas, Long vagas) {
        LeituraDasAbas.Leitura leitura = LeituraDasAbas.ler("planilha.xlsx", PlanilhaDeTeste.xlsx(abas));
        return MontagemDaImportacao.montar(leitura, respostas, contexto(TODAS, vagas, List.of(), alunos, List.of()));
    }

    private static RespostasDaPlanilha situacoes(RespostasDaPlanilha.SituacaoResolvida... s) {
        return new RespostasDaPlanilha(List.of(), List.of(), List.of(), List.of(), List.of(), List.of(s));
    }

    private static List<Object> alunoCom(String id, String nome, String situacao) {
        return PlanilhaDeTeste.linha(id, nome, null, null, null, null, null, situacao, null);
    }

    @Test
    void situacaoQueARegraNaoDecideDeixaOAlunoDeForaSemResposta() {
        Map<String, List<List<Object>>> abas = Map.of("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS,
                alunoCom("AL1", "Ana Fictícia", "Inativo"),
                alunoCom("AL2", "Bia Fictícia", "Sim"),
                alunoCom("AL3", "Caio Fictício", "Pausado"),
                alunoCom("AL4", "Davi Fictício", null),
                alunoCom("AL5", "Eva Fictícia", "Cancelada"),
                alunoCom("AL6", "Fábio Fictício", "ATIVA"),
                alunoCom("AL7", "Gil Fictício", "pausado ")));
        // Três vagas: Bia, Davi e Fábio. Se a dúvida gastasse vaga, Fábio ficaria fora pelo limite do plano.
        Montagem m = montarAbas(abas, List.of(), RespostasDaPlanilha.VAZIAS, 3L);

        assertThat(m.alunosNovos()).extracting(MontagemDaImportacao.AlunoNovo::nome)
                .containsExactly("Ana Fictícia", "Bia Fictícia", "Davi Fictício", "Fábio Fictício");
        assertThat(m.alunosNovos()).extracting(MontagemDaImportacao.AlunoNovo::ativo).containsExactly(false, true, true, true);
        assertThat(m.problemas()).filteredOn(p -> "SITUACAO_SEM_RESPOSTA".equals(p.tipo()))
                .extracting(PlanilhaCompletaDtos.Problema::linha).containsExactly(4, 6, 8);
        assertThat(m.problemas()).noneMatch(p -> "STATUS_NAO_RECONHECIDO".equals(p.tipo()));
        // Duas palavras: "pausado" (duas linhas) e "cancelada".
        assertThat(m.pendencias().situacoesSemResposta()).isEqualTo(2);
        assertThat(m.problemas()).noneMatch(p -> p.tipo().startsWith("LIMITE"));
    }

    @Test
    void aRespostaPorPalavraDecideAtivoOuInativo() {
        Map<String, List<List<Object>>> abas = Map.of("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS,
                alunoCom("AL1", "Caio Fictício", "Pausado"),
                alunoCom("AL2", "Eva Fictícia", "Cancelada"),
                alunoCom("AL3", "Gil Fictício", "PAUSADO")));
        Montagem m = montarAbas(abas, List.of(), situacoes(
                new RespostasDaPlanilha.SituacaoResolvida("pausado", "INATIVO"),
                new RespostasDaPlanilha.SituacaoResolvida("Cancelada", "ATIVO")), null);

        assertThat(m.alunosNovos()).extracting(MontagemDaImportacao.AlunoNovo::nome, MontagemDaImportacao.AlunoNovo::ativo)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("Caio Fictício", false),
                        org.assertj.core.groups.Tuple.tuple("Eva Fictícia", true),
                        org.assertj.core.groups.Tuple.tuple("Gil Fictício", false));
        assertThat(m.problemas()).noneMatch(p -> "SITUACAO_SEM_RESPOSTA".equals(p.tipo()));
        assertThat(m.pendencias().situacoesSemResposta()).isZero();
    }

    @Test
    void alunoQueJaExisteNaoPedeRespostaDaSituacao() {
        UUID id = UUID.randomUUID();
        Map<String, List<List<Object>>> abas = Map.of("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS,
                PlanilhaDeTeste.linha("AL1", "Ana Fictícia", "ana@example.com", null, null, null, null, "Pausado", null)));
        Montagem m = montarAbas(abas, List.of(new AlunoExistente(id, "Ana Fictícia", "ana@example.com", false, Set.of())),
                RespostasDaPlanilha.VAZIAS, null);

        assertThat(m.alunosReaproveitados()).isEqualTo(1);
        assertThat(m.problemas()).noneMatch(p -> "SITUACAO_SEM_RESPOSTA".equals(p.tipo()));
        assertThat(m.pendencias().situacoesSemResposta()).isZero();
    }

    @Test
    void oQueLigaAoAlunoSemRespostaFicaDeForaENaoViraAlunoPeloNome() {
        Map<String, List<List<Object>>> abas = new java.util.LinkedHashMap<>();
        abas.put("Alunos", List.of(PlanilhaDeTeste.CAB_ALUNOS, alunoCom("AL1", "Caio Fictício", "Trancou")));
        abas.put("Histórico Pesos", List.of(PlanilhaDeTeste.CAB_PESOS,
                PlanilhaDeTeste.linha("P1", "AL1", "x", PlanilhaDeTeste.data("2026-01-05"), 1, 80.5, null, null)));
        abas.put("Caio Fictício", List.of(
                PlanilhaDeTeste.linha("Treino A"),
                PlanilhaDeTeste.linha("Exercício", "Séries", "Repetições", "Descanso"),
                PlanilhaDeTeste.linha("Supino fictício", 4, "8-12", "90s")));
        Montagem m = montarAbas(abas, List.of(), RespostasDaPlanilha.VAZIAS, null);

        assertThat(m.alunosNovos()).isEmpty();
        assertThat(m.pesos()).isEmpty();
        assertThat(m.planos()).isEmpty();
        assertThat(m.problemas()).anyMatch(p -> "SITUACAO_SEM_RESPOSTA".equals(p.tipo()));
    }

    @Test
    void regraDaSituacaoPelaCelula() {
        for (String s : List.of("ativo", "Ativa", "sim", "S", "1")) {
            assertThat(MontagemDaImportacao.situacaoDaCelula(Celula.deTextoLido(s))).as(s).isTrue();
        }
        for (String s : List.of("inativo", "INATIVA", "não", "n", "0")) {
            assertThat(MontagemDaImportacao.situacaoDaCelula(Celula.deTextoLido(s))).as(s).isFalse();
        }
        for (String s : List.of("pausado", "trancou", "cancelado", "encerrada", "desligado", "em dia", "pago", "inativos")) {
            assertThat(MontagemDaImportacao.situacaoDaCelula(Celula.deTextoLido(s))).as(s).isNull();
        }
        assertThat(MontagemDaImportacao.situacaoDaCelula(null)).isTrue();
    }
}
