package br.com.treinos.api.whatsapp;

import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conversas.ConversasDaFila;
import br.com.treinos.api.conversas.ConversasRetencao;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Sobre o aluno", vínculo à mão e desfazer, criar interessado, esconder conversa e achar a conversa pelo cadastro
 * (Mensagens, T-005): outra consultoria dá 404, sem cadastro só o dono vê, a trava dos próprios vale, e cada bloco do "Sobre"
 * pede a permissão da rota de origem.
 */
class ConversasSobreIntegrationTest extends WhatsAppIntegrationTestBase {

    private static final String RECADO = "Texto ficticio que nao pode vazar";
    private static final List<String> BLOCOS = List.of("ultimoTreino", "atualizacao", "plano", "compromisso", "observacoes");

    @Autowired private ConversasDaFila fila;
    @Autowired private ConversasRetencao retencao;

    private String numero;

    private void ligar() throws Exception {
        numero = idDaMeta();
        META.numeroNaConta(numero, "+55 45 90000-1234");
        api.put("/whatsapp/conversas/conexao", admin, Map.of("phoneNumberId", numero, "wabaId", idDaMeta(), "accessToken", token), 200);
    }

    private static String celular() {
        return "(45) 9" + ThreadLocalRandom.current().nextInt(7000, 9999) + "-" + ThreadLocalRandom.current().nextInt(1000, 9999);
    }

    private static String destino(String telefone) {
        return "55" + telefone.replaceAll("\\D", "");
    }

    private void receber(String de) throws Exception {
        Map<String, Object> valor = Map.of("messaging_product", "whatsapp", "metadata", Map.of("phone_number_id", numero),
                "contacts", List.of(Map.of("wa_id", de, "profile", Map.of("name", "Contato Fictício"))),
                "messages", List.of(Map.of("from", de, "id", "wamid." + UUID.randomUUID(), "type", "text",
                        "timestamp", String.valueOf(Instant.now().getEpochSecond()), "text", Map.of("body", RECADO))));
        assertThat(avisar(json.writeValueAsString(Map.of("object", "whatsapp_business_account", "entry",
                List.of(Map.of("id", "1", "changes", List.of(Map.of("field", "messages", "value", valor)))))))).isEqualTo(200);
        fila.rodar();
    }

    /** Uma mensagem daquele destino; devolve o id da conversa dele. */
    private String escreve(String de) throws Exception {
        receber(de);
        return conversas(admin).stream().filter(c -> c.path("telefone").asString().equals(de)).findFirst().orElseThrow()
                .path("id").asString();
    }

    private List<JsonNode> conversas(JsonNode quem) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/whatsapp/conversas", quem, 200).path("conversas").forEach(lista::add);
        return lista;
    }

    private String aluno(String nome, String telefone) throws Exception {
        return api.post("/alunos", admin, Map.of("nome", nome + " " + UUID.randomUUID(), "telefone", telefone), 200)
                .path("id").asString();
    }

    private static String rota(String conversa, String fim) {
        return "/whatsapp/conversas/" + conversa + "/" + fim;
    }

    private JsonNode sobre(String conversa, JsonNode quem, int esperado) throws Exception {
        return api.get(rota(conversa, "sobre"), quem, esperado);
    }

    private JsonNode vincular(String conversa, JsonNode quem, Map<String, ?> corpo, int esperado) throws Exception {
        return api.put(rota(conversa, "vinculo"), quem, corpo, esperado);
    }

    private JsonNode porCadastro(JsonNode quem, String campo, String id, int esperado) throws Exception {
        return api.post("/whatsapp/conversas/por-cadastro", quem, Map.of(campo, id), esperado);
    }

    private JsonNode membro(boolean soProprios, String... permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", Set.of(permissoes),
                "soAlunosProprios", soProprios), 200).path("id").asString();
        return entrar(perfil);
    }

    private JsonNode outroAdministrador() throws Exception {
        return entrar(jdbc.queryForObject("select id::text from perfil where consultoria_id = ? and nome = 'Administrador'",
                String.class, consultoriaDe(admin)));
    }

    private JsonNode entrar(String perfil) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static String idDe(JsonNode quem) {
        return quem.path("usuario").path("id").asString();
    }

    @Test
    void ligarAoAlunoEDesfazer() throws Exception {
        ligar();
        String conversa = escreve(destino(celular()));
        String aluno = aluno("Aluno Fictício Ligado", celular());
        JsonNode outro = outroAdministrador();
        JsonNode estranho = novaConsultoria();

        sobre(conversa, outro, 404);
        vincular(conversa, outro, Map.of("alunoId", aluno), 404);
        vincular(conversa, estranho, Map.of("alunoId", aluno), 404);
        vincular(conversa, admin, Map.of("alunoId", UUID.randomUUID()), 404);
        String deOutra = api.post("/alunos", estranho, Map.of("nome", "Aluno Fictício de Outra Consultoria", "telefone", celular()), 200)
                .path("id").asString();
        vincular(conversa, admin, Map.of("alunoId", deOutra), 404);
        porCadastro(admin, "alunoId", deOutra, 404);
        vincular(conversa, admin, Map.of("alunoId", aluno, "inscricaoId", UUID.randomUUID()), 422);

        assertThat(vincular(conversa, admin, Map.of("alunoId", aluno), 200).path("vinculo").asString()).isEqualTo("ALUNO");
        assertThat(sobre(conversa, admin, 200).path("podeDesfazer").asBoolean()).isTrue();
        assertThat(sobre(conversa, outro, 200).path("podeDesfazer").asBoolean()).isFalse();
        sobre(conversa, estranho, 404);
        // Já ligada: não troca sem desfazer.
        vincular(conversa, admin, Map.of("alunoId", aluno("Aluno Fictício Outro", celular())), 404);
        // Quem não conectou o número não devolve a conversa para o dono.
        vincular(conversa, outro, Map.of(), 403);
        vincular(conversa, estranho, Map.of(), 404);

        assertThat(vincular(conversa, admin, Map.of(), 200).path("vinculo").asString()).isEqualTo("SEM_CADASTRO");
        assertThat(conversas(outro)).isEmpty();
        sobre(conversa, outro, 404);
        assertThat(auditorias(consultoriaDe(admin), "WHATSAPP_CONVERSA_VINCULADA")).isEqualTo(1);
        assertThat(auditorias(consultoriaDe(admin), "WHATSAPP_CONVERSA_DESVINCULADA")).isEqualTo(1);
    }

    @Test
    void esconderSoSemCadastroESomeDeTudo() throws Exception {
        ligar();
        String destino = destino(celular());
        String conversa = escreve(destino);
        JsonNode outro = outroAdministrador();
        JsonNode estranho = novaConsultoria();
        api.post(rota(conversa, "esconder"), outro, null, 404);
        api.post(rota(conversa, "esconder"), estranho, null, 404);
        String aluno = aluno("Aluno Fictício Escondido", celular());
        vincular(conversa, admin, Map.of("alunoId", aluno), 200);
        api.post(rota(conversa, "esconder"), admin, null, 409);
        vincular(conversa, admin, Map.of(), 200);

        api.post(rota(conversa, "esconder"), admin, null, 204);

        assertThat(conversas(admin)).isEmpty();
        api.get("/whatsapp/conversas/" + conversa, admin, 404);
        api.get(rota(conversa, "mensagens"), admin, 404);
        sobre(conversa, admin, 404);
        assertThat(api.post("/whatsapp/conversas/buscar", admin, Map.of("termo", destino.substring(6)), 200).path("conversas"))
                .isEmpty();
        // Mensagem nova do contato escondido não traz a conversa de volta nem conta como não lida.
        receber(destino);
        assertThat(conversas(admin)).isEmpty();
        assertThat(api.get("/whatsapp/conversas/contadores", admin, 200).path("naoLidas").asInt()).isZero();
    }

    @Test
    void doisAlunosComOMesmoNumeroPergunta() throws Exception {
        ligar();
        String telefone = celular();
        String um = aluno("Aluno Fictício Um", telefone);
        String dois = aluno("Aluno Fictício Dois", telefone);
        String conversa = escreve(destino(telefone));

        JsonNode candidatos = sobre(conversa, admin, 200).path("candidatos");
        assertThat(candidatos).hasSize(2);
        assertThat(candidatos.findValuesAsString("alunoId")).containsExactlyInAnyOrder(um, dois);
        assertThat(porCadastro(admin, "alunoId", um, 200).path("conversaId").asString()).isEqualTo(conversa);
        // Sem cadastro, só o dono acha.
        assertThat(porCadastro(outroAdministrador(), "alunoId", um, 200).path("conversaId").isNull()).isTrue();
        vincular(conversa, admin, Map.of("alunoId", dois), 200);
        assertThat(porCadastro(admin, "alunoId", dois, 200).path("conversaId").asString()).isEqualTo(conversa);
        // Ligada a um, não aparece como a conversa do outro.
        assertThat(porCadastro(admin, "alunoId", um, 200).path("conversaId").isNull()).isTrue();
    }

    @Test
    void travaDosPropriosNoVinculoENaBusca() throws Exception {
        ligar();
        String telefone = celular();
        String conversa = escreve(destino(celular()));
        String aluno = aluno("Aluno Fictício de Colega", telefone);
        JsonNode colega = membro(true, "ALUNO_LER", "WHATSAPP_CONVERSAS_VER");
        jdbc.update("update aluno set responsavel_id = ?::uuid where id = ?::uuid", idDe(colega), aluno);
        jdbc.update("update usuario set perfil_id = (select perfil_id from usuario where id = ?::uuid) where id = ?::uuid",
                idDe(membro(true, "ALUNO_LER", "WHATSAPP_CONVERSAS_VER", "WHATSAPP_CONVERSAS_RESPONDER")), idDe(admin));

        vincular(conversa, admin, Map.of("alunoId", aluno), 404);
        porCadastro(admin, "alunoId", aluno, 404);
        assertThat(sobre(conversa, admin, 200).path("vinculo").asString()).isEqualTo("SEM_CADASTRO");
        porCadastro(novaConsultoria(), "alunoId", aluno, 404);
    }

    @Test
    void criarInteressadoUmaVezSoComOTelefoneDaConversa() throws Exception {
        ligar();
        String telefone = celular();
        // A Meta costuma mandar o número brasileiro sem o nono dígito.
        String de = destino(telefone);
        String conversa = escreve(de.substring(0, 4) + de.substring(5));
        JsonNode semInscricoes = membro(false, "ALUNO_LER", "INSCRICAO_LER", "WHATSAPP_CONVERSAS_VER",
                "WHATSAPP_CONVERSAS_RESPONDER");
        api.post(rota(conversa, "interessado"), semInscricoes, Map.of("nome", "Pessoa Fictícia"), 403);
        api.post(rota(conversa, "interessado"), novaConsultoria(), Map.of("nome", "Pessoa Fictícia"), 404);
        api.post(rota(conversa, "interessado"), admin, Map.of("nome", " "), 400);

        JsonNode ligada = api.post(rota(conversa, "interessado"), admin, Map.of("nome", "Pessoa Fictícia Nova"), 200);
        assertThat(ligada.path("vinculo").asString()).isEqualTo("INTERESSADO");
        String inscricao = ligada.path("inscricaoId").asString();
        assertThat(api.get("/inscricoes/" + inscricao, admin, 200).path("whatsapp").asString()).isEqualTo(telefone);
        // Toque duplo: a mesma inscrição.
        assertThat(api.post(rota(conversa, "interessado"), admin, Map.of("nome", "Pessoa Fictícia Nova"), 200)
                .path("inscricaoId").asString()).isEqualTo(inscricao);
        assertThat(jdbc.queryForObject("select count(*) from inscricao where consultoria_id = ?", Integer.class,
                consultoriaDe(admin))).isEqualTo(1);
        assertThat(porCadastro(admin, "inscricaoId", inscricao, 200).path("conversaId").asString()).isEqualTo(conversa);
        assertThat(sobre(conversa, admin, 200).path("interessado").path("nome").asString()).isEqualTo("Pessoa Fictícia Nova");
        porCadastro(membro(false, "ALUNO_LER", "WHATSAPP_CONVERSAS_VER"), "inscricaoId", inscricao, 403);
        // Inscrição de outra consultoria não existe para esta, e vice-versa.
        porCadastro(novaConsultoria(), "inscricaoId", inscricao, 404);
        vincular(conversa, admin, Map.of(), 200);
        // Desfeito e pedido de novo, o nome digitado agora vale: não volta a inscrição antiga em silêncio.
        JsonNode deNovo = api.post(rota(conversa, "interessado"), admin, Map.of("nome", "Pessoa Fictícia Corrigida"), 200);
        assertThat(deNovo.path("inscricaoId").asString()).isNotEqualTo(inscricao);
        assertThat(api.get("/inscricoes/" + deNovo.path("inscricaoId").asString(), admin, 200).path("nome").asString())
                .isEqualTo("Pessoa Fictícia Corrigida");
        vincular(conversa, admin, Map.of(), 200);
        String deOutra = api.post("/inscricoes", novaConsultoria(), Map.of("pedidoId", UUID.randomUUID(), "nome", "Pessoa Fictícia de Fora",
                "whatsapp", celular()), 201).path("id").asString();
        vincular(conversa, admin, Map.of("inscricaoId", deOutra), 404);
    }

    @Test
    void cadaBlocoDoSobrePedeAPermissaoDaOrigem() throws Exception {
        ligar();
        String telefone = celular();
        String aluno = aluno("Aluno Fictício do Painel", telefone);
        jdbc.update("update aluno set observacoes = 'Observação fictícia' where id = ?::uuid", aluno);
        String conversa = escreve(destino(telefone));

        JsonNode tudo = sobre(conversa, admin, 200);
        assertThat(tudo.path("aluno").path("nome").asString()).startsWith("Aluno Fictício do Painel");
        assertThat(BLOCOS).allSatisfy(bloco -> assertThat(tudo.has(bloco)).as(bloco).isTrue());
        assertThat(tudo.path("observacoes").path("texto").asString()).isEqualTo("Observação fictícia");

        Map<List<String>, List<String>> casos = Map.of(
                List.of(), List.of(),
                List.of("REGISTRO_LER"), List.of("ultimoTreino"),
                List.of("FINANCEIRO_LER"), List.of("plano"),
                List.of("AGENDA_LER"), List.of("compromisso"),
                List.of("ALUNO_SENSIVEL_LER"), List.of("observacoes"),
                List.of("ALUNO_SENSIVEL_LER", "ATUALIZACAO_LER"), List.of("atualizacao", "observacoes"));
        for (var caso : casos.entrySet()) {
            List<String> permissoes = new ArrayList<>(List.of("ALUNO_LER", "WHATSAPP_CONVERSAS_VER"));
            permissoes.addAll(caso.getKey());
            JsonNode visto = sobre(conversa, membro(false, permissoes.toArray(String[]::new)), 200);
            assertThat(BLOCOS.stream().filter(visto::has).toList()).as(caso.getKey().toString())
                    .containsExactlyInAnyOrderElementsOf(caso.getValue());
        }
    }

    // ---- Escondidas, apagar e a retenção de 180 dias ----

    private List<JsonNode> escondidas(JsonNode quem) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/whatsapp/conversas?filtro=ESCONDIDAS", quem, 200).path("conversas").forEach(lista::add);
        return lista;
    }

    private int conversasNoBanco(String conversa) {
        return jdbc.queryForObject("select count(*) from whatsapp_conversa where id = ?::uuid", Integer.class, conversa);
    }

    private void envelhecer(String conversa, Instant mensagem, Instant recebida) {
        jdbc.update("update whatsapp_conversa set ultima_mensagem_em = ?, ultima_recebida_em = ? where id = ?::uuid",
                Timestamp.from(mensagem), recebida == null ? null : Timestamp.from(recebida), conversa);
    }

    @Test
    void escondidaSoODonoVeETrazDeVolta() throws Exception {
        ligar();
        String conversa = escreve(destino(celular()));
        JsonNode outro = outroAdministrador();
        JsonNode estranho = novaConsultoria();
        assertThat(escondidas(admin)).isEmpty();
        api.post(rota(conversa, "esconder"), admin, null, 204);

        assertThat(escondidas(admin)).extracting(c -> c.path("id").asString()).containsExactly(conversa);
        assertThat(escondidas(outro)).isEmpty();
        assertThat(escondidas(estranho)).isEmpty();
        api.get("/whatsapp/conversas?filtro=ESCONDIDAS", membro(false, "ALUNO_LER"), 403);
        api.delete(rota(conversa, "esconder"), outro, 404);
        api.delete(rota(conversa, "esconder"), estranho, 404);
        api.delete(rota(conversa, "esconder"), membro(false, "ALUNO_LER", "WHATSAPP_CONVERSAS_VER"), 403);

        api.delete(rota(conversa, "esconder"), admin, 204);

        assertThat(escondidas(admin)).isEmpty();
        assertThat(conversas(admin)).extracting(c -> c.path("id").asString()).containsExactly(conversa);
        api.delete(rota(conversa, "esconder"), admin, 404);
        assertThat(auditorias(consultoriaDe(admin), "WHATSAPP_CONVERSA_REEXIBIDA")).isEqualTo(1);
    }

    @Test
    void apagarSoAConversaDeQuemNaoEAlunoESoQuemConectou() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        String destino = destino(celular());
        String conversa = escreve(destino);
        JsonNode outro = outroAdministrador();
        JsonNode estranho = novaConsultoria();
        String caminho = "/whatsapp/conversas/" + conversa;
        api.delete(caminho, outro, 404);
        api.delete(caminho, estranho, 404);
        api.delete(caminho, membro(false, "ALUNO_LER", "WHATSAPP_CONVERSAS_VER"), 403);

        // De aluno: ligada ou só com o telefone dele (inclusive sem o nono dígito) fica até o cadastro sair.
        String telefone = celular();
        String doAluno = escreve(destino(telefone).replaceFirst("^(\\d{4})9", "$1"));
        String aluno = aluno("Aluno Fictício Fica", telefone);
        assertThat(sobre(doAluno, admin, 200).path("podeApagar").asBoolean()).isFalse();
        api.delete("/whatsapp/conversas/" + doAluno, admin, 409);
        vincular(doAluno, admin, Map.of("alunoId", aluno), 200);
        api.delete("/whatsapp/conversas/" + doAluno, admin, 409);

        // De interessado: quem vê mas não conectou o número não apaga; a inscrição continua.
        String interessado = escreve(destino(celular()));
        String inscricao = api.post(rota(interessado, "interessado"), admin, Map.of("nome", "Pessoa Fictícia Apagada"), 200)
                .path("inscricaoId").asString();
        assertThat(sobre(interessado, outro, 200).path("podeApagar").asBoolean()).isFalse();
        api.delete("/whatsapp/conversas/" + interessado, outro, 403);
        assertThat(sobre(interessado, admin, 200).path("podeApagar").asBoolean()).isTrue();
        api.delete("/whatsapp/conversas/" + interessado, admin, 204);
        assertThat(conversasNoBanco(interessado)).isZero();
        api.get("/inscricoes/" + inscricao, admin, 200);

        // O que ainda está na caixa do webhook sai junto: a conversa não volta sozinha.
        avisarSemAplicar(destino);
        assertThat(sobre(conversa, admin, 200).path("podeApagar").asBoolean()).isTrue();
        api.delete(caminho, admin, 204);
        fila.rodar();

        assertThat(conversas(admin)).extracting(c -> c.path("id").asString()).containsExactly(doAluno);
        assertThat(jdbc.queryForObject("select count(*) from whatsapp_mensagem where conversa_id = ?::uuid", Integer.class,
                conversa)).isZero();
        api.get(caminho, admin, 404);
        api.delete(caminho, admin, 404);
        assertThat(auditorias(consultoria, "WHATSAPP_CONVERSA_APAGADA")).isEqualTo(2);
        for (String segredo : new String[] {destino, RECADO, "Contato Fictício", "Pessoa Fictícia Apagada"}) {
            assertThat(jdbc.queryForObject("select count(*) from auditoria a where a.consultoria_id = ? "
                    + "and a.acao = 'WHATSAPP_CONVERSA_APAGADA' and a::text like ?", Integer.class, consultoria,
                    "%" + segredo + "%")).isZero();
        }

        // Escreveu de novo: começa outra conversa.
        assertThat(escreve(destino)).isNotEqualTo(conversa);
    }

    @Test
    void semAlunoParadaHaMaisDe180DiasSaiPeloDiaDeBrasilia() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        // 23h em Brasília já é o dia seguinte em UTC: o corte tem de ser o de Brasília.
        Instant agora = hoje.atTime(23, 0).atZone(Fuso.BRASILIA).toInstant();
        Instant corte = hoje.minusDays(180).atStartOfDay(Fuso.BRASILIA).toInstant();
        Instant vencida = corte.minusSeconds(1);

        String velha = escreve(destino(celular()));
        envelhecer(velha, vencida, vencida);
        String noPrazo = escreve(destino(celular()));
        envelhecer(noPrazo, corte, corte);
        String reagiu = escreve(destino(celular())); // reação não sobe a conversa, mas é mensagem
        envelhecer(reagiu, vencida, corte);
        String escondida = escreve(destino(celular()));
        api.post(rota(escondida, "esconder"), admin, null, 204);
        envelhecer(escondida, vencida, null);
        String interessado = escreve(destino(celular()));
        api.post(rota(interessado, "interessado"), admin, Map.of("nome", "Pessoa Fictícia Parada"), 200);
        envelhecer(interessado, vencida, vencida);

        String telefoneLigado = celular();
        String ligada = escreve(destino(telefoneLigado));
        vincular(ligada, admin, Map.of("alunoId", aluno("Aluno Fictício Antigo", telefoneLigado)), 200);
        envelhecer(ligada, vencida, vencida);
        // Virou aluno no meio do prazo: a conversa continua sem vínculo, mas o número agora é de aluno.
        String telefoneNovo = celular();
        String virou = escreve(destino(telefoneNovo).replaceFirst("^(\\d{4})9", "$1"));
        aluno("Aluno Fictício Novo", telefoneNovo);
        envelhecer(virou, vencida, vencida);
        // A inscrição virou aluno e a conversa não foi levada junto.
        String aceita = escreve(destino(celular()));
        String inscricao = api.post(rota(aceita, "interessado"), admin, Map.of("nome", "Pessoa Fictícia Aceita"), 200)
                .path("inscricaoId").asString();
        jdbc.update("update inscricao set situacao = 'ACEITA', aluno_id = ?::uuid where id = ?::uuid",
                aluno("Aluno Fictício Aceito", celular()), inscricao);
        envelhecer(aceita, vencida, vencida);

        retencao.limpar(agora);

        for (String saiu : new String[] {velha, escondida, interessado}) {
            assertThat(conversasNoBanco(saiu)).as(saiu).isZero();
        }
        for (String ficou : new String[] {noPrazo, reagiu, ligada, virou, aceita}) {
            assertThat(conversasNoBanco(ficou)).as(ficou).isEqualTo(1);
        }
        assertThat(jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = "
                + "'WHATSAPP_CONVERSA_APAGADA' and usuario_id is null", Integer.class, consultoria)).isEqualTo(3);
    }

    private void avisarSemAplicar(String de) throws Exception {
        Map<String, Object> valor = Map.of("messaging_product", "whatsapp", "metadata", Map.of("phone_number_id", numero),
                "messages", List.of(Map.of("from", de, "id", "wamid." + UUID.randomUUID(), "type", "text",
                        "timestamp", String.valueOf(Instant.now().getEpochSecond()), "text", Map.of("body", RECADO))));
        assertThat(avisar(json.writeValueAsString(Map.of("object", "whatsapp_business_account", "entry",
                List.of(Map.of("id", "1", "changes", List.of(Map.of("field", "messages", "value", valor)))))))).isEqualTo(200);
    }
}
