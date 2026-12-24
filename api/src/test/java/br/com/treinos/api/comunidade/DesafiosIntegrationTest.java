package br.com.treinos.api.comunidade;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V218/V219: desafios da comunidade. Sete alunos fictícios com acesso; as sessões concluídas são gravadas direto (o que vale é a
 * sessão e a transição dela, V260), sobre a versão publicada de um treino de teste.
 */
@AutoConfigureMockMvc
class DesafiosIntegrationTest extends AbstractIntegrationTest {

    private static final String EQUIPE = "/comunidade/desafios";
    private static final String ALUNO = "/aluno/comunidade/desafios";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private ApuracaoDosDesafios apuracao;

    private ApiDeTeste api;
    private JsonNode admin;
    private final List<UUID> alunos = new ArrayList<>();
    private final List<JsonNode> logins = new ArrayList<>();
    private String versao;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        for (String nome : List.of("Ana Alfa", "Bia Beta", "Caio Gama", "Davi Delta", "Eva Epsilon", "Fabio Zeta", "Gil Eta")) {
            UUID aluno = api.criarAluno(admin, nome + " Fictício");
            alunos.add(aluno);
            logins.add(api.convidarEEntrar(admin, aluno));
        }
        api.publicarTreino(admin, alunos.getFirst(), ApiDeTeste.treino().conteudo());
        versao = api.get("/aluno/painel", logins.getFirst(), 200).get("treino").get("versaoId").asString();
    }

    // ---- ajudantes ----

    private Map<String, Object> corpo(String podId) {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("titulo", "Desafio de constância");
        c.put("premio", "Uma camiseta");
        c.put("empate", "Sorteio entre os empatados");
        c.put("inicio", hoje.minusDays(10).toString());
        c.put("fim", hoje.plusDays(5).toString());
        c.put("podId", podId);
        return c;
    }

    private String publicado(String podId) throws Exception {
        String id = api.post(EQUIPE, admin, corpo(podId), 200).get("id").asString();
        api.post(EQUIPE + "/" + id + "/publicar", admin, Map.of(), 200);
        return id;
    }

    private void aderir(int i, String desafio, LocalDate em) throws Exception {
        api.put(ALUNO + "/" + desafio + "/participacao", logins.get(i), Map.of(), 204);
        jdbc.update("update comunidade_desafio_participante set aderiu_em = ? where desafio_id = ?::uuid and aluno_id = ?",
                Timestamp.from(em.atTime(12, 0).atZone(Fuso.BRASILIA).toInstant()), desafio, alunos.get(i));
    }

    private UUID sessao(int i, LocalDate data, boolean concluida, boolean soGuia, Instant recebidaEm) {
        UUID uid = UUID.randomUUID();
        UUID id = linha(i, versao, uid, data, concluida, soGuia, recebidaEm, recebidaEm);
        if (concluida && !soGuia) {
            transicao(id, recebidaEm, true);
        }
        return uid;
    }

    private UUID linha(int i, String versaoId, UUID uid, LocalDate data, boolean concluida, boolean soGuia, Instant criadaEm,
                       Instant gravadaEm) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into sessao_concluida(id,consultoria_id,aluno_id,plano_versao_id,sessao_uid,data,concluida,resultado,"
                + "so_guia,alterado_no_aparelho_em,criado_em,atualizado_em) select ?, consultoria_id, id, ?::uuid, ?, ?, ?, ?::varchar, ?, "
                + "now(), ?, ? from aluno where id = ?", id, versaoId, uid, data, concluida, concluida ? "COMPLETA" : null,
                soGuia, Timestamp.from(criadaEm), Timestamp.from(gravadaEm), alunos.get(i));
        return id;
    }

    private void transicao(UUID sessaoId, Instant em, boolean exato) {
        jdbc.update("insert into sessao_concluida_transicao(consultoria_id, sessao_concluida_id, treino_concluido, em, em_exato) "
                + "select consultoria_id, id, true, ?, ? from sessao_concluida where id = ?", Timestamp.from(em), exato, sessaoId);
    }

    private void treinos(int i, int quantos) {
        for (int d = 1; d <= quantos; d++) {
            sessao(i, hoje.minusDays(d), true, false, Instant.now());
        }
    }

    private JsonNode doDesafio(JsonNode lista, String id) {
        for (JsonNode d : lista) {
            if (d.get("id").asString().equals(id)) {
                return d;
            }
        }
        return null;
    }

    private JsonNode equipe(String id) throws Exception {
        return doDesafio(api.get(EQUIPE, admin, 200), id);
    }

    private JsonNode aluno(int i, String id) throws Exception {
        return doDesafio(api.get(ALUNO, logins.get(i), 200), id);
    }

    private static List<String> placar(JsonNode desafio) {
        List<String> r = new ArrayList<>();
        desafio.get("placar").forEach(l -> r.add(l.get("posicao").asInt() + " " + l.get("nome").asString() + " " + l.get("treinos").asInt()));
        return r;
    }

    private int contar(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    /** A sessão do treino publicado, enviada pela rota do aluno (o servidor marca a hora de agora). */
    private void enviar(UUID id, String sessaoUid, LocalDate data, boolean concluida, String comentario, Instant alteradoEm)
            throws Exception {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versao);
        r.put("sessaoUid", sessaoUid);
        r.put("data", data.toString());
        r.put("concluida", concluida);
        r.put("resultado", concluida ? "COMPLETA" : null);
        r.put("comentario", comentario);
        r.put("alteradoNoAparelhoEm", alteradoEm.toString());
        api.post("/aluno/sessoes-concluidas", logins.getFirst(), Map.of("registros", List.of(r)), 200);
    }

    /** Relógio do teste: o que o servidor acabou de gravar desta sessão (e a transição que criou) passa a ser de {@code em}. */
    private void chegouEm(LocalDate data, Instant em) {
        jdbc.update("update sessao_concluida set criado_em = least(criado_em, ?), atualizado_em = ? where aluno_id = ? and data = ?",
                Timestamp.from(em), Timestamp.from(em), alunos.getFirst(), data);
        jdbc.update("update sessao_concluida_transicao set em = ? where id = (select max(t.id) from sessao_concluida_transicao t "
                + "join sessao_concluida s on s.id = t.sessao_concluida_id where s.aluno_id = ? and s.data = ?)",
                Timestamp.from(em), alunos.getFirst(), data);
    }

    /** Membro da equipe com o perfil pedido, já logado. */
    private JsonNode membro(String email, Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", email, "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private String sessaoDoTreino() throws Exception {
        return api.get("/aluno/painel", logins.getFirst(), 200).get("treino").get("conteudo").get("sessoes").get(0).get("uid")
                .asString();
    }

    private List<Boolean> transicoes(LocalDate data) {
        return jdbc.queryForList("select t.treino_concluido from sessao_concluida_transicao t join sessao_concluida s "
                + "on s.id = t.sessao_concluida_id where s.aluno_id = ? and s.data = ? order by t.id", Boolean.class,
                alunos.getFirst(), data);
    }

    /** Termina o desafio há 5 dias; devolve o corte (fim + 1 dia + 48 h, Brasília). */
    private Instant terminado(String id) {
        jdbc.update("update comunidade_desafio set inicio = ?, fim = ? where id = ?::uuid", hoje.minusDays(12), hoje.minusDays(5), id);
        return hoje.minusDays(4).atStartOfDay(Fuso.BRASILIA).toInstant().plus(48, ChronoUnit.HOURS);
    }

    // ---- testes ----

    @Test
    void editarANotaDepoisDoCorteNaoTiraOTreinoDoPlacar() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje.minusDays(12));
        Instant corte = terminado(id);
        String sessaoUid = sessaoDoTreino();
        LocalDate ultimoDia = hoje.minusDays(5);
        api.marcarSerie(logins.getFirst(), versao, sessaoUid, ultimoDia);
        UUID registro = UUID.randomUUID();
        Instant noAparelho = Instant.now().minusSeconds(600);
        enviar(registro, sessaoUid, ultimoDia, true, null, noAparelho);
        chegouEm(ultimoDia, corte.minusSeconds(3600));
        enviar(registro, sessaoUid, ultimoDia, true, "Nota fictícia.", noAparelho.plusSeconds(60));

        apuracao.apurar(corte.plusSeconds(1));

        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 1");
        assertThat(transicoes(ultimoDia)).as("editar a nota não é uma nova conclusão").containsExactly(true);
    }

    @Test
    void reenvioPreservaOInstanteEReabrirOuConcluirDeNovoSaoTransicoesDistintas() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje.minusDays(12));
        Instant corte = terminado(id);
        String uid = sessaoDoTreino();
        LocalDate reabreDepois = hoje.minusDays(8);
        LocalDate concluiDeNovoDepois = hoje.minusDays(7);
        LocalDate concluiDeNovoAntes = hoje.minusDays(6);
        Instant t = Instant.now().minusSeconds(600);
        Map<LocalDate, UUID> ids = new LinkedHashMap<>();
        for (LocalDate dia : List.of(reabreDepois, concluiDeNovoDepois, concluiDeNovoAntes)) {
            api.marcarSerie(logins.getFirst(), versao, uid, dia);
            ids.put(dia, UUID.randomUUID());
            enviar(ids.get(dia), uid, dia, true, null, t);
            chegouEm(dia, corte.minusSeconds(36_000));
        }

        // Reenvio igual, depois edição de nota: uma transição só, com o instante da primeira aceitação.
        enviar(ids.get(reabreDepois), uid, reabreDepois, true, null, t);
        enviar(ids.get(reabreDepois), uid, reabreDepois, true, "Nota fictícia.", t.plusSeconds(1));
        assertThat(transicoes(reabreDepois)).containsExactly(true);
        assertThat(jdbc.queryForObject("select count(*) from sessao_concluida_transicao t join sessao_concluida s "
                + "on s.id = t.sessao_concluida_id where s.aluno_id = ? and s.data = ? and t.em = ?", Integer.class, alunos.getFirst(),
                reabreDepois, Timestamp.from(corte.minusSeconds(36_000)))).isEqualTo(1);
        // Reaberta depois do corte: no corte valia.
        enviar(ids.get(reabreDepois), uid, reabreDepois, false, null, t.plusSeconds(2));
        // Reaberta antes do corte e concluída de novo só depois dele: no corte não valia.
        enviar(ids.get(concluiDeNovoDepois), uid, concluiDeNovoDepois, false, null, t.plusSeconds(3));
        chegouEm(concluiDeNovoDepois, corte.minusSeconds(100));
        enviar(ids.get(concluiDeNovoDepois), uid, concluiDeNovoDepois, true, null, t.plusSeconds(4));
        // Reaberta e concluída de novo antes do corte: vale.
        enviar(ids.get(concluiDeNovoAntes), uid, concluiDeNovoAntes, false, null, t.plusSeconds(5));
        chegouEm(concluiDeNovoAntes, corte.minusSeconds(200));
        enviar(ids.get(concluiDeNovoAntes), uid, concluiDeNovoAntes, true, null, t.plusSeconds(6));
        chegouEm(concluiDeNovoAntes, corte.minusSeconds(100));
        assertThat(transicoes(concluiDeNovoDepois)).containsExactly(true, false, true);

        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 2");
        apuracao.apurar(corte.plusSeconds(1));
        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 2");
        assertThat(equipe(id).get("paraConferir")).isEmpty();
    }

    @Test
    void oCorteEAAdesaoValemNoFusoDeBrasiliaEASessaoContaUmaVez() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje.minusDays(12));
        Instant corte = terminado(id);
        // Aderiu às 23h30 de Brasília (já é o dia seguinte em UTC): o dia da adesão ainda conta, a véspera não.
        LocalDate adesao = hoje.minusDays(9);
        jdbc.update("update comunidade_desafio_participante set aderiu_em = ? where desafio_id = ?::uuid",
                Timestamp.from(adesao.atTime(23, 30).atZone(Fuso.BRASILIA).toInstant()), id);
        sessao(0, adesao.minusDays(1), true, false, corte.minusSeconds(1));
        UUID contada = sessao(0, adesao, true, false, corte.minusSeconds(1));
        sessao(0, hoje.minusDays(6), true, false, corte);
        // A mesma sessão no mesmo dia registrada noutra versão do plano não soma.
        api.publicarTreino(admin, alunos.getFirst(), ApiDeTeste.treino().conteudo());
        String outraVersao = jdbc.queryForObject("select v.id::text from plano_treino_versao v join plano_treino p on p.id = v.plano_id "
                + "where p.aluno_id = ? and v.id <> ?::uuid limit 1", String.class, alunos.getFirst(), versao);
        transicao(linha(0, outraVersao, contada, adesao, true, false, corte.minusSeconds(1), corte.minusSeconds(1)),
                corte.minusSeconds(1), true);

        apuracao.apurar(corte.plusSeconds(1));

        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 1");
    }

    @Test
    void semOHorarioDaConclusaoVaiParaConferenciaEARevisaoNaoReabreOPremio() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje.minusDays(12));
        aderir(1, id, hoje.minusDays(12));
        Instant corte = terminado(id);
        // Registros anteriores à V260: só se sabe a última gravação. Antes do corte prova a conclusão; depois, não.
        transicao(linha(0, versao, UUID.randomUUID(), hoje.minusDays(7), true, false, corte.minusSeconds(9000),
                corte.minusSeconds(60)), corte.minusSeconds(60), false);
        LocalDate duvidoso = hoje.minusDays(6);
        transicao(linha(0, versao, UUID.randomUUID(), duvidoso, true, false, corte.minusSeconds(9000), corte.plusSeconds(60)),
                corte.plusSeconds(60), false);
        // Criado já depois do corte: chegou tarde com certeza, não há o que conferir.
        transicao(linha(1, versao, UUID.randomUUID(), duvidoso, true, false, corte.plusSeconds(60), corte.plusSeconds(60)),
                corte.plusSeconds(60), false);

        JsonNode aberto = equipe(id);
        assertThat(aberto.get("situacao").asString()).isEqualTo("PROVISORIO");
        assertThat(placar(aberto)).containsExactly("1 Ana Alfa Fictício 1", "2 Bia Beta Fictício 0");
        assertThat(aberto.get("paraConferir")).hasSize(1);
        assertThat(aberto.get("paraConferir").get(0).get("nome").asString()).isEqualTo("Ana Alfa Fictício");
        assertThat(aberto.get("paraConferir").get(0).get("data").asString()).isEqualTo(duvidoso.toString());
        assertThat(aluno(0, id).get("paraConferir")).isEmpty();

        // Fecha depois da gravação duvidosa (corte + 60 s): a lista para conferir é a do fechamento.
        apuracao.apurar(corte.plusSeconds(120));
        api.post(EQUIPE + "/" + id + "/premio-entregue", admin, Map.of(), 200);
        String entregue = equipe(id).get("premioEntregueEm").asString(); // relido do banco (microssegundos)
        JsonNode revisado = api.put(EQUIPE + "/" + id + "/revisao", admin, Map.of("texto", "Treino conferido com a aluna."), 200);
        assertThat(revisado.get("situacao").asString()).isEqualTo("ENCERRADO");
        assertThat(revisado.get("premioEntregueEm").asString()).isEqualTo(entregue);
        assertThat(placar(revisado)).containsExactly("1 Ana Alfa Fictício 1", "2 Bia Beta Fictício 0");
        assertThat(revisado.get("paraConferir")).hasSize(1);
    }

    @Test
    void semTransicaoOQueEstavaConcluidoNoCorteContaMesmoDepoisDeEditado() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje.minusDays(12));
        Instant corte = terminado(id);
        String uid = sessaoDoTreino();
        LocalDate dia = hoje.minusDays(6);
        api.marcarSerie(logins.getFirst(), versao, uid, dia);
        UUID registro = UUID.randomUUID();
        Instant noAparelho = Instant.now().minusSeconds(600);
        enviar(registro, uid, dia, true, null, noAparelho);
        chegouEm(dia, corte.minusSeconds(3600));
        jdbc.update("delete from sessao_concluida_transicao where sessao_concluida_id = ?", registro); // como grava a API anterior
        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 1");

        enviar(registro, uid, dia, true, "Nota fictícia.", noAparelho.plusSeconds(60));

        assertThat(jdbc.queryForList("select treino_concluido and not em_exato and em = ? from sessao_concluida_transicao "
                + "where sessao_concluida_id = ?", Boolean.class, Timestamp.from(corte.minusSeconds(3600)), registro))
                .containsExactly(true);
        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 1");
        assertThat(equipe(id).get("paraConferir")).isEmpty();
    }

    @Test
    void reabertaSemTransicaoAntesDoCorteNaoContaNemDepoisDeEditada() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje.minusDays(12));
        Instant corte = terminado(id);
        String uid = sessaoDoTreino();
        LocalDate dia = hoje.minusDays(6);
        // Transição "concluída" copiada pela V260; a API anterior reabriu a linha antes do corte, sem transição.
        UUID registro = linha(0, versao, UUID.fromString(uid), dia, false, false, corte.minusSeconds(9000), corte.minusSeconds(3600));
        transicao(registro, corte.minusSeconds(7200), false);
        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 0");

        enviar(registro, uid, dia, false, "Nota fictícia.", Instant.now().plusSeconds(60));

        assertThat(transicoes(dia)).containsExactly(true, false);
        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 0");
        assertThat(equipe(id).get("paraConferir")).isEmpty();
    }

    @Test
    void concluidaSemTransicaoDepoisDoCorteVaiParaConferirEAListaCongelaNoFechamento() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje.minusDays(12));
        Instant corte = terminado(id);
        String uid = sessaoDoTreino();
        LocalDate dia = hoje.minusDays(6);
        UUID registro = linha(0, versao, UUID.fromString(uid), dia, true, false, corte.minusSeconds(9000), corte.plusSeconds(60));
        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 0");
        assertThat(equipe(id).get("paraConferir")).hasSize(1);
        assertThat(equipe(id).get("paraConferir").get(0).get("data").asString()).isEqualTo(dia.toString());

        apuracao.apurar(corte.plusSeconds(120));
        // Gravada depois do fechamento: não entra na lista de um resultado já congelado.
        linha(0, versao, UUID.randomUUID(), hoje.minusDays(7), true, false, corte.minusSeconds(9000), corte.plusSeconds(600));
        // A edição depois do fechamento guarda o estado antigo como transição: a duvidosa continua na lista.
        enviar(registro, uid, dia, true, "Nota fictícia.", Instant.now().plusSeconds(60));

        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 0");
        assertThat(equipe(id).get("paraConferir")).hasSize(1);
        assertThat(equipe(id).get("paraConferir").get(0).get("data").asString()).isEqualTo(dia.toString());
    }

    @Test
    void paraConferirPedeRegistroLerESoTrazAlunoDeNomeCompletoVisivel() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje.minusDays(12));
        aderir(1, id, hoje.minusDays(12));
        Instant corte = terminado(id);
        for (int i = 0; i < 2; i++) {
            linha(i, versao, UUID.randomUUID(), hoje.minusDays(6), true, false, corte.minusSeconds(9000), corte.plusSeconds(60));
        }
        assertThat(equipe(id).get("paraConferir")).hasSize(2);

        String email = ApiDeTeste.emailUnico("membro");
        JsonNode semRegistro = membro(email, Set.of("TREINO_LER"), false);
        assertThat(doDesafio(api.get(EQUIPE, semRegistro, 200), id).get("paraConferir")).isEmpty();

        String emailTravado = ApiDeTeste.emailUnico("travado");
        JsonNode travado = membro(emailTravado, Set.of("TREINO_LER", "REGISTRO_LER"), true);
        jdbc.update("update aluno set responsavel_id = (select id from usuario where email = ?) where id = ?", emailTravado,
                alunos.getFirst());
        JsonNode lista = doDesafio(api.get(EQUIPE, travado, 200), id).get("paraConferir");
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).get("nome").asString()).isEqualTo("Ana Alfa Fictício");
    }

    @Test
    void seteParticipantesDezenoveTreinosEmpateViradaDeDiaEAdesaoTardia() throws Exception {
        String id = publicado(null);
        for (int i = 0; i < 7; i++) {
            aderir(i, id, hoje.minusDays(10));
        }
        // Davi aderiu há 2 dias: conta o do dia da adesão e o de ontem, não o da véspera.
        jdbc.update("update comunidade_desafio_participante set aderiu_em = ? where aluno_id = ?",
                Timestamp.from(hoje.minusDays(2).atStartOfDay(Fuso.BRASILIA).toInstant()), alunos.get(3));
        JsonNode xpAntes = api.get("/aluno/gamificacao", logins.get(6), 200);
        treinos(0, 5);
        treinos(1, 5);
        treinos(2, 4);
        treinos(3, 3);
        treinos(4, 2);
        treinos(5, 1);
        // O primeiro dia conta, a véspera não; descartado, só guia e a mesma sessão em outra versão não somam.
        sessao(6, hoje.minusDays(11), true, false, Instant.now());
        sessao(6, hoje.minusDays(1), false, false, Instant.now());
        sessao(6, hoje.minusDays(1), true, true, Instant.now());

        JsonNode d = equipe(id);
        assertThat(d.get("situacao").asString()).isEqualTo("EM_ANDAMENTO");
        assertThat(d.get("participantes").asInt()).isEqualTo(7);
        assertThat(placar(d)).containsExactly("1 Ana Alfa Fictício 5", "1 Bia Beta Fictício 5", "3 Caio Gama Fictício 4",
                "4 Davi Delta Fictício 2", "4 Eva Epsilon Fictício 2", "6 Fabio Zeta Fictício 1", "7 Gil Eta Fictício 0");

        sessao(6, hoje.minusDays(10), true, false, Instant.now());
        // Colega só pelo nome que a Comunidade mostra (o primeiro) e nada além de colocação, nome e treinos.
        JsonNode meu = aluno(6, id);
        assertThat(meu.get("participando").asBoolean()).isTrue();
        assertThat(placar(meu)).contains("1 Ana 5", "6 Fabio 1", "6 Gil 1");
        assertThat(meu.get("placar").get(0).propertyNames()).containsExactlyInAnyOrder("posicao", "nome", "treinos", "voce");
        assertThat(api.get("/aluno/gamificacao", logins.get(6), 200).get("xp").asInt())
                .as("XP só muda pelos treinos, não por participar").isGreaterThanOrEqualTo(xpAntes.get("xp").asInt());
    }

    @Test
    void naoAderidoNaoVeNomesEQuemSaiSomeDoPlacar() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje);
        JsonNode xp = api.get("/aluno/gamificacao", logins.get(1), 200);
        JsonNode fora = aluno(1, id);
        assertThat(fora.get("participantes").asInt()).isEqualTo(1);
        assertThat(fora.get("participando").asBoolean()).isFalse();
        assertThat(fora.get("placar")).isEmpty();

        api.put(ALUNO + "/" + id + "/participacao", logins.get(1), Map.of(), 204);
        api.put(ALUNO + "/" + id + "/participacao", logins.get(1), Map.of(), 204);
        assertThat(aluno(1, id).get("placar")).hasSize(2);
        assertThat(api.get("/aluno/gamificacao", logins.get(1), 200)).as("aderir não muda XP").isEqualTo(xp);
        api.delete(ALUNO + "/" + id + "/participacao", logins.get(1), 204);
        api.delete(ALUNO + "/" + id + "/participacao", logins.get(1), 204);
        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 0");
    }

    @Test
    void sincronizacaoDentroEForaDaToleranciaCongelaUmaVezSo() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje.minusDays(10));
        aderir(1, id, hoje.minusDays(10));
        api.post(EQUIPE + "/" + id + "/premio-entregue", admin, Map.of(), 409);
        // Último dia = ontem: a tolerância de 48 h ainda corre.
        jdbc.update("update comunidade_desafio set fim = ? where id = ?::uuid", hoje.minusDays(1), id);
        Instant prazo = hoje.atStartOfDay(Fuso.BRASILIA).toInstant().plus(48, ChronoUnit.HOURS);
        sessao(0, hoje.minusDays(1), true, false, Instant.now());
        sessao(1, hoje.minusDays(1), true, false, prazo.plusSeconds(3600));
        // Enviado a tempo como não concluído e concluído depois do prazo: também não conta.
        UUID tardia = sessao(1, hoje.minusDays(3), false, false, Instant.now());
        jdbc.update("update sessao_concluida set concluida = true, resultado = 'COMPLETA', atualizado_em = ? where sessao_uid = ?",
                Timestamp.from(prazo.plusSeconds(3600)), tardia);
        transicao(jdbc.queryForObject("select id from sessao_concluida where sessao_uid = ?", UUID.class, tardia),
                prazo.plusSeconds(3600), true);
        JsonNode provisorio = equipe(id);
        assertThat(provisorio.get("situacao").asString()).isEqualTo("PROVISORIO");
        assertThat(Instant.parse(provisorio.get("sincronizaAte").asString())).isEqualTo(prazo);
        assertThat(placar(provisorio)).containsExactly("1 Ana Alfa Fictício 1", "2 Bia Beta Fictício 0");
        assertThat(api.put(ALUNO + "/" + id + "/participacao", logins.get(2), Map.of(), 409).get("codigo").asString())
                .isEqualTo("DESAFIO_ENCERRADO");

        apuracao.apurar(prazo.minusSeconds(1));
        assertThat(equipe(id).get("situacao").asString()).isEqualTo("PROVISORIO");
        apuracao.apurar(prazo.plusSeconds(1));
        apuracao.apurar(prazo.plusSeconds(2));
        // Depois de congelado, treino novo não muda o resultado.
        sessao(1, hoje.minusDays(2), true, false, Instant.now());
        JsonNode fechado = equipe(id);
        assertThat(fechado.get("situacao").asString()).isEqualTo("ENCERRADO");
        assertThat(placar(fechado)).containsExactly("1 Ana Alfa Fictício 1", "2 Bia Beta Fictício 0");
        assertThat(contar("select count(*) from comunidade_mural_post where texto like 'O campeonato %' and consultoria_id = "
                + "(select consultoria_id from aluno where id = ?)", alunos.getFirst())).isEqualTo(1);
        assertThat(contar("select count(*) from notificacao where tipo = 'DESAFIO_RESULTADO' and chave = ?", id)).isEqualTo(2);
        api.delete(ALUNO + "/" + id + "/participacao", logins.get(0), 409);
        api.post(EQUIPE + "/" + id + "/cancelar", admin, Map.of(), 409);

        api.put(EQUIPE + "/" + id + "/revisao", admin, Map.of("texto", " "), 422);
        assertThat(api.put(EQUIPE + "/" + id + "/revisao", admin, Map.of("texto", "Prêmio dividido."), 200).get("revisao").asString())
                .isEqualTo("Prêmio dividido.");
        assertThat(api.post(EQUIPE + "/" + id + "/premio-entregue", admin, Map.of(), 200).get("premioEntregueEm").isNull()).isFalse();
        assertThat(api.get("/alunos/" + alunos.getFirst() + "/exportacao", admin, 200).get("comunidade").get("desafios").get(0)
                .get("treinos").asInt()).isEqualTo(1);
    }

    @Test
    void rascunhoPublicacaoCancelamentoEPermissoes() throws Exception {
        JsonNode erro = api.post(EQUIPE, admin, Map.of("titulo", " ", "fim", hoje.toString()), 422);
        assertThat(erro.get("codigo").asString()).isEqualTo("DESAFIO_INVALIDO");
        List<String> campos = new ArrayList<>();
        erro.get("fieldErrors").forEach(f -> campos.add(f.get("field").asString()));
        assertThat(campos).containsExactlyInAnyOrder("titulo", "premio", "empate", "inicio");

        String id = api.post(EQUIPE, admin, corpo(null), 200).get("id").asString();
        assertThat(aluno(0, id)).as("rascunho não aparece ao aluno").isNull();
        api.put(ALUNO + "/" + id + "/participacao", logins.get(0), Map.of(), 404);
        api.put(EQUIPE + "/" + id, admin, corpo(null), 200);
        api.post(EQUIPE + "/" + id + "/publicar", admin, Map.of(), 200);
        assertThat(api.put(EQUIPE + "/" + id, admin, corpo(null), 409).get("codigo").asString()).isEqualTo("DESAFIO_PUBLICADO");
        api.delete(EQUIPE + "/" + id, admin, 409);
        assertThat(contar("select count(*) from notificacao where tipo = 'DESAFIO' and chave = ?", id)).isEqualTo(7);
        assertThat(contar("select count(*) from comunidade_mural_post where texto like 'Novo campeonato:%' and not fixado and "
                + "consultoria_id = (select consultoria_id from aluno where id = ?)", alunos.getFirst())).isEqualTo(1);
        assertThat(contar("select count(*) from auditoria where entidade_id = ?::uuid and resumo like '%constância%'", id)).isZero();

        aderir(0, id, hoje);
        api.post(EQUIPE + "/" + id + "/cancelar", admin, Map.of(), 200);
        assertThat(aluno(0, id).get("situacao").asString()).isEqualTo("CANCELADO");
        assertThat(aluno(1, id)).as("cancelado só a quem tinha aderido").isNull();

        String outroRascunho = api.post(EQUIPE, admin, corpo(null), 200).get("id").asString();
        api.delete(EQUIPE + "/" + outroRascunho, admin, 204);

        String perfil = api.post("/perfis", admin,
                Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", Set.of("TREINO_LER")), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode leitor = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.get(EQUIPE, leitor, 200);
        api.post(EQUIPE, leitor, corpo(null), 403);
        api.get(EQUIPE, logins.get(0), 403);

        JsonNode outra = api.novoTreinador();
        assertThat(api.get(EQUIPE, outra, 200)).isEmpty();
        api.put(EQUIPE + "/" + id, outra, corpo(null), 404);
        api.post(EQUIPE + "/" + id + "/cancelar", outra, Map.of(), 404);
        UUID deFora = api.criarAluno(outra, "Outro Fictício");
        api.put(ALUNO + "/" + id + "/participacao", api.convidarEEntrar(outra, deFora), Map.of(), 404);
    }

    @Test
    void membroTravadoVeOsAlunosDeOutroPeloNomeQueOsColegasVeem() throws Exception {
        String id = publicado(null);
        aderir(0, id, hoje);
        aderir(1, id, hoje);
        String perfil = api.post("/perfis", admin, Map.of("nome", "Travado " + UUID.randomUUID(),
                "permissoes", Set.of("TREINO_LER", "COMUNIDADE_MODERAR"), "soAlunosProprios", true), 200).get("id").asString();
        String email = ApiDeTeste.emailUnico("travado");
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", email, "perfilId", perfil), 200);
        JsonNode travado = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        jdbc.update("update aluno set responsavel_id = (select id from usuario where email = ?) where id = ?", email, alunos.getFirst());

        assertThat(placar(doDesafio(api.get(EQUIPE, travado, 200), id))).containsExactly("1 Ana Alfa Fictício 0", "1 Bia 0");
        assertThat(placar(equipe(id))).containsExactly("1 Ana Alfa Fictício 0", "1 Bia Beta Fictício 0");
        assertThat(placar(api.post(EQUIPE + "/" + id + "/cancelar", travado, Map.of(), 200))).isEmpty();
        String outro = publicado(null);
        aderir(1, outro, hoje);
        jdbc.update("update comunidade_desafio set fim = ?, inicio = ? where id = ?::uuid", hoje.minusDays(5), hoje.minusDays(10), outro);
        apuracao.apurar(Instant.now());
        // Detalhe devolvido por uma ação, já congelado: o mesmo recorte.
        assertThat(placar(api.post(EQUIPE + "/" + outro + "/premio-entregue", travado, Map.of(), 200))).containsExactly("1 Bia 0");
    }

    @Test
    void falhaAoFecharUmDesafioNaoDesfazOsOutros() throws Exception {
        String quebrado = publicado(null);
        String bom = publicado(null);
        jdbc.update("update comunidade_desafio set fim = ?, inicio = ? where id in (?::uuid, ?::uuid)", hoje.minusDays(5),
                hoje.minusDays(10), quebrado, bom);
        jdbc.execute("create function falhar_no_teste() returns trigger language plpgsql as $$ begin raise exception 'teste'; end $$");
        try {
            jdbc.execute("create trigger falhar_no_teste before update on comunidade_desafio for each row when (old.id = '" + quebrado
                    + "') execute function falhar_no_teste()");
            apuracao.apurar(Instant.now());
            assertThat(equipe(bom).get("situacao").asString()).isEqualTo("ENCERRADO");
            assertThat(equipe(quebrado).get("situacao").asString()).isEqualTo("PROVISORIO");
        } finally {
            jdbc.execute("drop function falhar_no_teste() cascade");
        }
    }

    @Test
    void desafioDeGrupoSoParaOGrupoESairDoGrupoTiraDoPlacar() throws Exception {
        String pod = api.post("/comunidade/pods", admin, Map.of("nome", "Turma " + UUID.randomUUID().toString().substring(0, 8)), 200)
                .get("id").asString();
        api.put("/alunos/" + alunos.get(0) + "/pod", admin, Map.of("podId", pod), 204);
        api.put("/alunos/" + alunos.get(1) + "/pod", admin, Map.of("podId", pod), 204);
        api.post(EQUIPE, admin, corpo(UUID.randomUUID().toString()), 404);
        String id = publicado(pod);
        assertThat(contar("select count(*) from notificacao where tipo = 'DESAFIO' and chave = ?", id)).isEqualTo(2);
        assertThat(aluno(2, id)).isNull();
        api.put(ALUNO + "/" + id + "/participacao", logins.get(2), Map.of(), 404);
        aderir(0, id, hoje);
        aderir(1, id, hoje);
        Map<String, Object> semGrupo = new LinkedHashMap<>();
        semGrupo.put("podId", null);
        api.put("/alunos/" + alunos.get(1) + "/pod", admin, semGrupo, 204);
        assertThat(aluno(1, id)).isNull();
        assertThat(placar(aluno(0, id))).containsExactly("1 Ana 0");
        api.delete("/comunidade/pods/" + pod, admin, 204);
        assertThat(equipe(id)).as("o desafio do grupo sai com o grupo, nunca vira geral").isNull();
    }
}
