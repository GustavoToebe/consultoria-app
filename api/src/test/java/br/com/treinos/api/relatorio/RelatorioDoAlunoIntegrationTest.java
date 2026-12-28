package br.com.treinos.api.relatorio;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.planos.liberacao.RotinaDeLiberacaoDePlanos;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Relatório da ficha: a programação reconstruída pelas versões, os recortes de permissão e o isolamento entre consultorias. */
@AutoConfigureMockMvc
class RelatorioDoAlunoIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private RotinaDeLiberacaoDePlanos rotina;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID aluno;
    private String rota;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluno = api.criarAluno(treinador, "Aluno Fictício");
        rota = "/alunos/" + aluno + "/relatorio";
    }

    @Test
    void trocaDePlanoRegistrosEPeriodoSaemNumaRespostaSo() throws Exception {
        ApiDeTeste.TreinoDeTeste antigo = ApiDeTeste.treino();
        String planoAntigo = publicar(antigo, 40);
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        String versaoAntiga = versaoDe(planoAntigo);
        api.marcarSerie(login, versaoAntiga, antigo, hoje.minusDays(20));
        String planoNovo = publicar(ApiDeTeste.treino(), 10);

        JsonNode tudo = api.get(rota, treinador, 200);
        assertThat(tudo.path("de").asString()).isEqualTo(hoje.minusDays(40).toString());
        assertThat(tudo.path("ate").asString()).isEqualTo(hoje.toString());
        assertThat(tudo.path("geradoEm").asString()).isNotBlank();
        assertThat(tudo.path("programacao")).hasSize(2);
        assertThat(tudo.at("/programacao/0/planoVersaoId").asString()).isEqualTo(versaoAntiga);
        assertThat(tudo.at("/programacao/0/ate").asString()).isEqualTo(hoje.minusDays(11).toString());
        assertThat(tudo.at("/programacao/1/planoVersaoId").asString()).isEqualTo(versaoDe(planoNovo));
        assertThat(tudo.at("/programacao/0/semanas/0/0/diaSemana").asInt()).isEqualTo(1);
        assertThat(tudo.path("dias")).hasSize(1);
        assertThat(tudo.path("feitos")).hasSize(1);
        assertThat(tudo.at("/feitos/0/planoVersaoId").asString()).isEqualTo(versaoAntiga);
        assertThat(tudo.at("/feitos/0/nome").asString()).isEqualTo(antigo.conteudo().sessoes().getFirst().nome());
        assertThat(tudo.path("avaliacoes").isArray()).isTrue();

        // Fora do período pedido, o registro não entra; a mesma rota com intervalo inválido ou futuro é recusada.
        assertThat(api.get(rota + "?de=" + hoje.minusDays(5) + "&ate=" + hoje, treinador, 200).path("dias")).isEmpty();
        api.get(rota + "?de=" + hoje + "&ate=" + hoje.minusDays(1), treinador, 400);
        api.get(rota + "?ate=" + hoje.plusDays(1), treinador, 400);
        api.get(rota + "?de=2010-01-01&ate=" + hoje, treinador, 400);

        // Acesso desativado vira pausa em aberto, sem o motivo.
        api.post("/alunos/" + aluno + "/acesso/desativar", treinador, Map.of("motivo", "MANUAL"), 200);
        JsonNode pausas = api.get(rota, treinador, 200).path("pausas");
        assertThat(pausas).hasSize(1);
        assertThat(pausas.at("/0/de").asString()).isEqualTo(hoje.toString());
        assertThat(pausas.at("/0/ate").isNull()).isTrue();
        assertThat(pausas.toString()).doesNotContain("MANUAL");
    }

    @Test
    void soOAquecimentoAnotadoNaoEhTreinoFeito() throws Exception {
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        String versao = versaoDe(publicar(treino, 10));
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        api.post("/aluno/execucoes/lote", login, Map.of("registros", List.of(Map.of("id", UUID.randomUUID(), "planoVersaoId", versao,
                "sessaoUid", treino.sessaoUid(), "exercicioUid", treino.exercicioUid(), "serieUid", treino.fsUid(),
                "data", hoje.minusDays(2).toString(), "concluida", true, "alteradoNoAparelhoEm", Instant.now().toString()))), 200);

        JsonNode soFeeder = api.get(rota, treinador, 200);
        assertThat(soFeeder.path("dias")).hasSize(1);
        assertThat(soFeeder.path("feitos")).isEmpty();
        api.marcarSerie(login, versao, treino, hoje.minusDays(2));
        assertThat(api.get(rota, treinador, 200).path("feitos")).hasSize(1);
    }

    @Test
    void versaoAgendadaValeDaLiberacaoEATrocadaAntesNaoEntra() throws Exception {
        String plano = publicar(ApiDeTeste.treino(), 30);
        agendar(plano, 2, 20);
        agendar(plano, 3, 10);
        assertThat(api.get(rota, treinador, 200).path("programacao")).hasSize(1);

        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluno);
        rotina.rodarNa(consultoria, hoje.plusDays(5));

        JsonNode programacao = api.get(rota, treinador, 200).path("programacao");
        assertThat(programacao).hasSize(2);
        assertThat(programacao.at("/0/numero").asInt()).isEqualTo(1);
        assertThat(programacao.at("/0/ate").asString()).isEqualTo(hoje.minusDays(1).toString());
        assertThat(programacao.at("/1/numero").asInt()).isEqualTo(3);
        assertThat(programacao.at("/1/de").asString()).isEqualTo(hoje.toString());
        assertThat(jdbc.queryForObject("select count(*) from auditoria where acao = 'PLANO_LIBERADO' and entidade_id = ?::uuid and usuario_id is null",
                Integer.class, plano)).isEqualTo(1);
    }

    @Test
    void alunoInativadoEPrazoEncerradoSaoPausaSemOMotivo() throws Exception {
        jdbc.update("update aluno set criado_em = now() - interval '60 days' where id = ?", aluno); // antes dos eventos recuados
        publicar(ApiDeTeste.treino(), 40);
        String situacao = "/alunos/" + aluno + "/situacao";
        api.patch(situacao, treinador, Map.of("ativo", false), 200);
        recuarSituacao(30);
        api.patch(situacao, treinador, Map.of("ativo", true), 200);
        recuarSituacao(20);
        api.patch(situacao, treinador, Map.of("ativo", true), 200); // sem mudança: não é evento

        JsonNode r = api.get(rota, treinador, 200);
        assertThat(r.path("pausas")).hasSize(1);
        assertThat(r.at("/pausas/0/de").asString()).isEqualTo(hoje.minusDays(50).toString());
        assertThat(r.at("/pausas/0/ate").asString()).isEqualTo(hoje.minusDays(21).toString());
        assertThat(r.path("pausasConhecidasDesde").asString()).isEqualTo(hoje.minusYears(1).toString());

        // O evento antigo não dizia o sentido: a volta continua conhecida, o que veio antes dele não.
        jdbc.update("update auditoria set resumo = 'Alterou a situação do aluno.' where acao = 'ALUNO_SITUACAO' and entidade_id = ? and resumo like 'Inativou%'", aluno);
        assertThat(api.get(rota, treinador, 200).path("pausasConhecidasDesde").asString()).isEqualTo(hoje.minusDays(50).toString());

        jdbc.update("update aluno set acesso_ate = ?, acesso_origem = 'TESTE', acesso_definido_em = now() - interval '15 days' where id = ?",
                java.sql.Date.valueOf(hoje.minusDays(5)), aluno);
        JsonNode comPrazo = api.get(rota, treinador, 200).path("pausas");
        assertThat(comPrazo).hasSize(2);
        assertThat(comPrazo.at("/1/de").asString()).isEqualTo(hoje.minusDays(4).toString());
        assertThat(comPrazo.at("/1/ate").isNull()).isTrue();
        assertThat(comPrazo.toString()).doesNotContain("TESTE");
    }

    @Test
    void inativarDeNovoMantemADataDaPrimeiraVez() throws Exception {
        publicar(ApiDeTeste.treino(), 40);
        String situacao = "/alunos/" + aluno + "/situacao";
        api.patch(situacao, treinador, Map.of("ativo", false), 200);
        jdbc.update("update aluno set inativado_em = inativado_em - interval '10 days' where id = ?", aluno);
        recuarSituacao(10);
        api.patch(situacao, treinador, Map.of("ativo", false), 200);

        assertThat(jdbc.queryForObject("select inativado_em < now() - interval '9 days' from aluno where id = ?", Boolean.class, aluno)).isTrue();
        JsonNode pausas = api.get(rota, treinador, 200).path("pausas");
        assertThat(pausas).hasSize(1);
        assertThat(pausas.at("/0/de").asString()).isEqualTo(hoje.minusDays(10).toString());
        assertThat(pausas.at("/0/ate").isNull()).isTrue();
    }

    @Test
    void cadastradoJaInativoEReativadoNaoFicaPausadoAntesDeExistir() throws Exception {
        // Como a importação faz: nasce inativo, sem evento de saída.
        jdbc.update("update aluno set ativo = false, criado_em = now() - interval '30 days', inativado_em = now() - interval '30 days' where id = ?", aluno);
        api.patch("/alunos/" + aluno + "/situacao", treinador, Map.of("ativo", true), 200);

        JsonNode pausas = api.get(rota + "?de=" + hoje.minusDays(90), treinador, 200).path("pausas");
        assertThat(pausas).hasSize(1);
        assertThat(pausas.at("/0/de").asString()).isEqualTo(hoje.minusDays(30).toString());
        assertThat(pausas.at("/0/ate").asString()).isEqualTo(hoje.minusDays(1).toString());
    }

    @Test
    void planoExcluidoFechaNoDiaDaExclusaoTambemPelaPasta() throws Exception {
        String plano = publicar(ApiDeTeste.treino(), 30);
        String pasta = api.post("/alunos/" + aluno + "/pastas", treinador, Map.of("titulo", "Período fictício",
                "inicio", hoje.minusDays(10).toString(), "fim", hoje.plusDays(10).toString()), 200).path("id").asString();
        jdbc.update("update plano_treino set pasta_id = ?::uuid where id = ?::uuid", pasta, plano);
        api.delete("/pastas/" + pasta, treinador, 204);

        JsonNode programacao = api.get(rota, treinador, 200).path("programacao");
        assertThat(programacao).hasSize(1);
        assertThat(programacao.at("/0/ate").asString()).isEqualTo(hoje.toString());
        assertThat(programacao.at("/0/planoVersaoId").isNull()).isFalse();

        // Sem o evento (exclusão antiga, já fora da auditoria) o trecho vem sem base, nunca com um previsto inventado.
        jdbc.update("delete from auditoria where acao = 'PLANO_EXCLUIDO' and entidade_id = ?::uuid", plano);
        assertThat(api.get(rota, treinador, 200).at("/programacao/0/planoVersaoId").isNull()).isTrue();
    }

    @Test
    void semDadoSensivelNaoVemMedidaNemPesoESemTreinoNaoVemProgramacao() throws Exception {
        publicar(ApiDeTeste.treino(), 5);
        api.post("/alunos/" + aluno + "/pesos", treinador, Map.of("data", hoje.toString(), "pesoKg", 70), 200);
        assertThat(api.get(rota, treinador, 200).path("pesos")).hasSize(1);

        JsonNode semSensivel = api.get(rota, membro(Set.of("ALUNO_LER", "REGISTRO_LER"), false), 200);
        assertThat(semSensivel.path("pesos").isNull()).isTrue();
        assertThat(semSensivel.path("avaliacoes").isNull()).isTrue();
        assertThat(semSensivel.path("programacao").isNull()).isTrue();
        assertThat(semSensivel.path("pausas").isNull()).isTrue();
    }

    @Test
    void semPermissao403EOutraConsultoriaOuAlunoDeOutroResponsavel404() throws Exception {
        api.get(rota, membro(Set.of("ALUNO_LER", "TREINO_LER"), false), 403);
        api.get(rota, api.convidarEEntrar(treinador, aluno), 403);
        api.get(rota, api.novoTreinador(), 404);
        api.get(rota, membro(Set.of("ALUNO_LER", "REGISTRO_LER"), true), 404);
        api.get("/alunos/" + UUID.randomUUID() + "/relatorio", treinador, 404);
    }

    /** Publica um treino e recua a publicação {@code dias} dias (só no banco do teste). */
    private String publicar(ApiDeTeste.TreinoDeTeste treino, int dias) throws Exception {
        String plano = api.publicarTreino(treinador, aluno, treino.conteudo()).path("plano").path("id").asString();
        jdbc.update("update plano_treino_versao set publicado_em = publicado_em - make_interval(days => ?) where plano_id = ?::uuid", dias, plano);
        return plano;
    }

    /** Publica a versão {@code numero} com liberação daqui a cinco dias e recua a publicação e o evento dela. */
    private void agendar(String plano, int numero, int dias) throws Exception {
        long versao = api.get("/planos-treino/" + plano, treinador, 200).at("/plano/versao").asLong();
        api.post("/planos-treino/" + plano + "/publicar", treinador,
                Map.of("versao", versao, "confirmarAvisos", true, "liberarEm", hoje.plusDays(5).toString()), 200);
        jdbc.update("update plano_treino_versao set publicado_em = publicado_em - make_interval(days => ?) where plano_id = ?::uuid and numero = ?",
                dias, plano, numero);
        jdbc.update("update auditoria set criado_em = criado_em - make_interval(days => ?) where entidade_id = ?::uuid and acao = 'PLANO_AGENDADO' "
                + "and criado_em > now() - interval '1 hour'", dias, plano);
    }

    private void recuarSituacao(int dias) {
        jdbc.update("update auditoria set criado_em = criado_em - make_interval(days => ?) where acao = 'ALUNO_SITUACAO' and entidade_id = ?", dias, aluno);
    }

    private String versaoDe(String plano) {
        return jdbc.queryForObject("select id from plano_treino_versao where plano_id = ?::uuid", UUID.class, plano).toString();
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
