package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.LimiteDoTreinadorDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Importação assistida de ponta a ponta (modo {@code regras}, sem provedor): isolamento por consultoria, permissões por
 * parte gravada (403 antes de qualquer efeito), aluno de outra consultoria, vários alunos numa sessão, erro isolado por
 * grupo, retenção e anonimização. Só dados fictícios; nomes únicos porque os testes dividem um Postgres.
 */
@AutoConfigureMockMvc
class ImportacaoAssistidaIntegrationTest extends AbstractIntegrationTest {

    private static final String BASE = "/importacoes/assistidas/sessoes";
    private static final String PLANO = "\nPeso: 82.5 kg\n\nTreino A - Peito e Tríceps\n1. Supino reto - 4x10 - 60s\n"
            + "2. Tríceps corda - 3x12 - 45s\n\nCafé da Manhã\n3 un Ovos inteiros\n50g Aveia em flocos\n";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;
    @Autowired
    private ImportacaoAssistidaRetencao retencao;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ------------------------------------------------------------------------------------------------ ajudantes

    private static String nomeUnico() {
        StringBuilder b = new StringBuilder();
        for (char c : UUID.randomUUID().toString().replace("-", "").substring(0, 10).toCharArray()) {
            b.append(Character.isDigit(c) ? (char) ('k' + (c - '0')) : c);
        }
        return "Fulano " + Character.toUpperCase(b.charAt(0)) + b.substring(1);
    }

    private String novaSessao(JsonNode login) throws Exception {
        return api.post(BASE, login, Map.of("objetivo", "CADASTROS_E_PLANOS_ATUAIS"), 200).path("id").asString();
    }

    /** Sessão processada pelo modo {@code regras}, um arquivo de texto por conteúdo (um grupo por arquivo). */
    private String sessaoProcessada(JsonNode login, String... textos) throws Exception {
        String id = novaSessao(login);
        int n = 0;
        for (String texto : textos) {
            n++;
            api.post(BASE + "/" + id + "/textos", login, Map.of("titulo", "Texto " + n, "conteudo", texto), 200);
        }
        api.post(BASE + "/" + id + "/processar", login, null, 202);
        return aguardarProcessamento(login, id);
    }

    private String aguardarProcessamento(JsonNode login, String id) throws Exception {
        long fim = System.currentTimeMillis() + 10_000;
        while (System.currentTimeMillis() < fim) {
            JsonNode s = detalhe(login, id);
            if (!"PROCESSANDO".equals(s.path("estado").asString())) {
                return id;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("Processamento assíncrono não terminou no prazo.");
    }

    private JsonNode detalhe(JsonNode login, String sessaoId) throws Exception {
        return api.get(BASE + "/" + sessaoId, login, 200);
    }

    private JsonNode confirmar(JsonNode login, String sessaoId, int esperado) throws Exception {
        JsonNode det = detalhe(admin, sessaoId);
        int revisao = det.path("revisao").asInt();
        String hashPrevia = det.path("hashPrevia").asString("");
        List<String> gruposIds = new java.util.ArrayList<>();
        for (JsonNode g : det.path("grupos")) {
            if (!"IMPORTADO".equals(g.path("estado").asString()) && !"IGNORAR".equals(g.path("destino").asString())) {
                gruposIds.add(g.path("id").asString());
            }
        }
        return api.post(BASE + "/" + sessaoId + "/confirmar", login,
                Map.of("gruposIds", gruposIds, "revisaoEsperada", revisao,
                        "hashPrevia", hashPrevia, "chaveIdempotencia", UUID.randomUUID().toString()),
                esperado);
    }

    private long alunosComNome(String nome) {
        return banco.queryForObject("select count(*) from aluno where lower(nome) = lower(?)", Long.class, nome);
    }

    private UUID aluno(JsonNode login, String nome, String email) throws Exception {
        Map<String, Object> corpo = email == null ? Map.of("nome", nome) : Map.of("nome", nome, "email", email);
        return UUID.fromString(api.post("/alunos", login, corpo, 200).path("id").asString());
    }

    private void inativar(UUID aluno) throws Exception {
        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
    }

    // ------------------------------------------------------------------------------------- situação do aluno (15/12)

    @Test
    void situacaoEmDuvidaSoGravaComAEscolhaAtivoOuInativo() throws Exception {
        String pausado = nomeUnico();
        String trancou = nomeUnico();
        String sessao = sessaoProcessada(admin,
                "Aluno: " + pausado + "\nSituação: Pausado\nPeso: 80 kg em 12/03/2026\n",
                "Aluno: " + trancou + "\nStatus: Trancou\nPeso: 70 kg em 13/03/2026\n");
        Map<String, JsonNode> porPalavra = new java.util.HashMap<>();
        for (JsonNode d : detalhe(admin, sessao).path("duvidas")) {
            if ("SITUACAO_DO_ALUNO".equals(d.path("tipo").asString())) {
                porPalavra.put(d.path("termoOriginal").asString(), d);
            }
        }
        assertThat(porPalavra).containsOnlyKeys("Pausado", "Trancou");
        assertThat(detalhe(admin, sessao).path("grupos")).allMatch(g -> "COM_DUVIDAS".equals(g.path("estado").asString()));

        // Sem a escolha nada é gravado.
        JsonNode recusa = confirmar(admin, sessao, 422);
        assertThat(recusa.path("codigo").asString()).isEqualTo("SITUACAO_DO_ALUNO_PENDENTE");
        assertThat(alunosComNome(pausado) + alunosComNome(trancou)).isZero();

        api.post(BASE + "/" + sessao + "/respostas", admin, Map.of("duvidaId", porPalavra.get("Pausado").path("id").asString(),
                "respostaEscolhida", "INATIVO", "salvarNoDicionario", false, "tipo", "SITUACAO_DO_ALUNO",
                "termoOriginal", "Pausado"), 200);
        api.post(BASE + "/" + sessao + "/respostas", admin, Map.of("duvidaId", porPalavra.get("Trancou").path("id").asString(),
                "respostaEscolhida", "ATIVO", "salvarNoDicionario", false, "tipo", "SITUACAO_DO_ALUNO",
                "termoOriginal", "Trancou"), 200);

        confirmar(admin, sessao, 200);
        assertThat(banco.queryForObject("select ativo from aluno where lower(nome) = lower(?)", Boolean.class, pausado))
                .isFalse();
        assertThat(banco.queryForObject("select ativo from aluno where lower(nome) = lower(?)", Boolean.class, trancou))
                .isTrue();
    }

    // ------------------------------------------------------------------------------------------------ isolamento

    @Test
    void sessaoDeOutraConsultoriaDa404EmTodasAsRotas() throws Exception {
        String sessao = sessaoProcessada(admin, "Aluno: " + nomeUnico() + "\n");
        JsonNode grupo = detalhe(admin, sessao).path("grupos").get(0);
        JsonNode outra = api.novoTreinador();

        api.get(BASE + "/" + sessao, outra, 404);
        api.post(BASE + "/" + sessao + "/textos", outra, Map.of("titulo", "x", "conteudo", "y"), 404);
        api.post(BASE + "/" + sessao + "/processar", outra, null, 404);
        api.put(BASE + "/" + sessao + "/grupos/" + grupo.path("id").asString(), outra, Map.of("destino", "IGNORAR"), 404);
        api.post(BASE + "/" + sessao + "/confirmar", outra, Map.of("gruposIds", List.of("grupo-1"),
                "revisaoEsperada", 1, "hashPrevia", "h", "chaveIdempotencia", "k"), 404);
        // O dono segue vendo a sua.
        assertThat(detalhe(admin, sessao).path("estado").asString()).isEqualTo("REVISANDO");
    }

    @Test
    void alunoDeOutraConsultoriaInativoOuAnonimizadoNaoVincula() throws Exception {
        String nomeGrupo = nomeUnico();
        String sessao = sessaoProcessada(admin, "Aluno: " + nomeGrupo + "\n");
        String grupo = detalhe(admin, sessao).path("grupos").get(0).path("id").asString();
        String rota = BASE + "/" + sessao + "/grupos/" + grupo;

        // Aluno de outra consultoria: 404, nunca vaza que existe.
        JsonNode outra = api.novoTreinador();
        UUID alheio = aluno(outra, nomeUnico(), null);
        api.put(rota, admin, Map.of("destino", "VINCULAR_EXISTENTE", "alunoExistenteId", alheio), 404);

        // Inativo: 409.
        UUID inativo = aluno(admin, nomeUnico(), null);
        inativar(inativo);
        JsonNode recusa = api.put(rota, admin, Map.of("destino", "VINCULAR_EXISTENTE", "alunoExistenteId", inativo), 409);
        assertThat(recusa.path("codigo").asString()).isEqualTo("ALUNO_INATIVO");

        // Anonimizado: 409 (e a ficha dele deixa de ser candidata).
        String nomeAnonimizado = nomeUnico();
        UUID anonimizado = aluno(admin, nomeAnonimizado, null);
        inativar(anonimizado);
        api.post("/alunos/" + anonimizado + "/anonimizar", admin, Map.of("nomeConfirmado", nomeAnonimizado), 200);
        recusa = api.put(rota, admin, Map.of("destino", "VINCULAR_EXISTENTE", "alunoExistenteId", anonimizado), 409);
        assertThat(recusa.path("codigo").asString()).isEqualTo("ALUNO_ANONIMIZADO");

        // Nada foi vinculado.
        assertThat(detalhe(admin, sessao).path("grupos").get(0).path("alunoExistenteId").isNull()
                || detalhe(admin, sessao).path("grupos").get(0).path("alunoExistenteId").isMissingNode()).isTrue();
    }

    // ------------------------------------------------------------------------------------------------ permissões

    @Test
    void membroSemAsPermissoesDoPlanoLevaDa403AntesDeQualquerEfeito() throws Exception {
        String nome = nomeUnico();
        String sessao = sessaoProcessada(admin, "Aluno: " + nome + PLANO);
        String nomeDetectado = detalhe(admin, sessao).path("grupos").get(0).path("nomeDetectado").asString();
        LimiteDoTreinadorDeTeste.Membro membro = new LimiteDoTreinadorDeTeste(api, admin, banco).membro();

        // ALUNO_LER + ALUNO_ALTERAR deixam ver e revisar, mas o grupo tem peso, treino e dieta: 403, nada gravado.
        confirmar(membro.login(), sessao, 403);
        assertThat(alunosComNome(nomeDetectado)).isZero();
        assertThat(detalhe(admin, sessao).path("estado").asString()).isEqualTo("REVISANDO");

        // O administrador confirma: o peso sem data é ignorado (a data nunca é inventada).
        JsonNode r = confirmar(admin, sessao, 200);
        assertThat(r.path("situacao").asString()).isEqualTo("CONCLUIDA");
        assertThat(r.path("alunosCriados").asInt()).isEqualTo(1);
        assertThat(r.path("treinosCriados").asInt()).isEqualTo(1);
        assertThat(r.path("dietasCriadas").asInt()).isEqualTo(1);
        assertThat(r.path("pesosGravados").asInt()).isZero();
        assertThat(r.path("pesosIgnorados").asInt()).isEqualTo(1);
        assertThat(alunosComNome(nomeDetectado)).isEqualTo(1);
    }

    @Test
    void soComPesoOMembroSemSensivelLevaDa403ENaoVeOPesoNoGet() throws Exception {
        String sessao = sessaoProcessada(admin, "Aluno: " + nomeUnico() + "\nPeso: 80 kg em 12/03/2026\n");
        LimiteDoTreinadorDeTeste.Membro membro = new LimiteDoTreinadorDeTeste(api, admin, banco).membro();

        JsonNode doAdmin = detalhe(admin, sessao).path("grupos").get(0);
        assertThat(doAdmin.path("pesos")).hasSize(1);
        JsonNode doMembro = detalhe(membro.login(), sessao).path("grupos").get(0);
        assertThat(doMembro.path("pesos")).isEmpty();

        confirmar(membro.login(), sessao, 403);
        assertThat(detalhe(admin, sessao).path("estado").asString()).isEqualTo("REVISANDO");
    }

    // ------------------------------------------------------------------------------------------------ gravação

    @Test
    void variosAlunosNumaSessaoSaemEsqueletoDepoisDeGravados() throws Exception {
        String sessao = sessaoProcessada(admin,
                "Aluno: " + nomeUnico() + "\nPeso: 80 kg em 12/03/2026\n",
                "Aluno: " + nomeUnico() + "\nPeso: 70 kg em 13/03/2026\n");
        JsonNode antes = detalhe(admin, sessao);
        assertThat(antes.path("grupos")).hasSize(2);
        String n1 = antes.path("grupos").get(0).path("nomeDetectado").asString();
        String n2 = antes.path("grupos").get(1).path("nomeDetectado").asString();
        // Bytes do arquivo ficam retidos durante a revisão.
        assertThat(banco.queryForObject("select count(*) from importacao_arquivo where sessao_id = ?::uuid "
                + "and conteudo_bytes is not null", Long.class, sessao)).isEqualTo(2);

        JsonNode r = confirmar(admin, sessao, 200);

        assertThat(r.path("situacao").asString()).isEqualTo("CONCLUIDA");
        // Após conclusão integral da sessão, os bytes dos arquivos são apagados.
        assertThat(banco.queryForObject("select count(*) from importacao_arquivo where sessao_id = ?::uuid "
                + "and conteudo_bytes is not null", Long.class, sessao)).isZero();
        assertThat(comNomeOuHash(sessao)).isZero();
        assertThat(r.path("gruposImportados").asInt()).isEqualTo(2);
        assertThat(r.path("alunosCriados").asInt()).isEqualTo(2);
        assertThat(r.path("pesosGravados").asInt()).isEqualTo(2);
        assertThat(alunosComNome(n1)).isEqualTo(1);
        assertThat(alunosComNome(n2)).isEqualTo(1);
        JsonNode depois = detalhe(admin, sessao);
        assertThat(depois.path("estado").asString()).isEqualTo("CONCLUIDA");
        for (JsonNode g : depois.path("grupos")) {
            assertThat(g.path("estado").asString()).isEqualTo("IMPORTADO");
            assertThat(g.path("nomeDetectado").asString()).doesNotContain("Fulano");
            assertThat(g.path("pesos")).isEmpty();
            assertThat(g.path("cadastro").isNull()).isTrue();
        }
        // Reenviar depois de concluída: 409, sem gravar de novo.
        api.post(BASE + "/" + sessao + "/confirmar", admin, Map.of("gruposIds", List.of("grupo-1"),
                "revisaoEsperada", 1, "hashPrevia", "h", "chaveIdempotencia", "k-pos"), 409);
        assertThat(alunosComNome(n1)).isEqualTo(1);
        // Auditoria com resumo fixo (nunca nome, peso nem código do aluno).
        assertThat(banco.queryForObject("select count(*) from auditoria where acao = 'IMPORTACAO_ASSISTIDA_CONCLUIDA'",
                Long.class)).isGreaterThanOrEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from auditoria where acao = 'IMPORTACAO_ASSISTIDA_CONCLUIDA' "
                + "and resumo <> 'Importou dados pela importação assistida.'", Long.class)).isZero();
    }

    @Test
    void erroDeUmGrupoNaoDerrubaOsOutrosNemVazaMensagem() throws Exception {
        String email = ApiDeTeste.emailUnico("ja-existe");
        UUID existente = aluno(admin, nomeUnico(), email);
        String bom = nomeUnico();
        String sessao = sessaoProcessada(admin,
                "Aluno: " + nomeUnico() + "\nE-mail: " + email + "\n",
                "Aluno: " + bom + "\n");
        JsonNode grupos = detalhe(admin, sessao).path("grupos");
        JsonNode comEmail = grupos.get(0);
        // Um único aluno ativo tem o e-mail: o servidor vincula sozinho (nunca por nome).
        assertThat(comEmail.path("destino").asString()).isEqualTo("VINCULAR_EXISTENTE");
        assertThat(comEmail.path("alunoExistenteId").asString()).isEqualTo(existente.toString());
        // O treinador força "criar": o e-mail repetido é 409 ALUNO_JA_EXISTE só nesse grupo.
        api.put(BASE + "/" + sessao + "/grupos/" + comEmail.path("id").asString(), admin,
                Map.of("destino", "CRIAR_ALUNO"), 200);

        JsonNode r = confirmar(admin, sessao, 200);

        assertThat(r.path("situacao").asString()).isEqualTo("CONCLUIDA_COM_ERROS");
        assertThat(r.path("gruposImportados").asInt()).isEqualTo(1);
        assertThat(r.path("gruposComErro").asInt()).isEqualTo(1);
        JsonNode depois = detalhe(admin, sessao);
        assertThat(depois.path("estado").asString()).isEqualTo("REVISANDO");
        assertThat(depois.path("grupos").get(0).path("estado").asString()).isEqualTo("ERRO");
        assertThat(depois.path("grupos").get(0).path("erroCodigo").asString()).isEqualTo("ALUNO_JA_EXISTE");
        assertThat(depois.path("grupos").get(1).path("estado").asString()).isEqualTo("IMPORTADO");
        assertThat(depois.toString()).doesNotContain("Já existe um aluno");
    }

    // ------------------------------------------------------------------------------------------------ retenção e anonimização

    @Test
    void retencaoApagaSessaoVencidaEMantemAsDemais() throws Exception {
        String vencida = sessaoProcessada(admin, "Aluno: " + nomeUnico() + "\n");
        String valida = sessaoProcessada(admin, "Aluno: " + nomeUnico() + "\n");
        banco.update("update importacao_sessao set expira_em = ? where id = ?::uuid",
                java.sql.Timestamp.from(Instant.now().minusSeconds(86_400)), vencida);

        assertThat(retencao.limpar(Instant.now())).isGreaterThanOrEqualTo(1);

        api.get(BASE + "/" + vencida, admin, 404);
        assertThat(banco.queryForObject("select count(*) from importacao_arquivo where sessao_id = ?::uuid", Long.class,
                vencida)).isZero();
        assertThat(detalhe(admin, valida).path("estado").asString()).isEqualTo("REVISANDO");
    }

    @Test
    void anonimizarOAlunoLimpaOGrupoLigadoAEleENaoOMantemComoCandidato() throws Exception {
        String nome = nomeUnico();
        UUID alvo = aluno(admin, nome, null);
        // Pesos diferentes no mesmo dia: o mesmo nome lido sem conflito juntaria os dois grupos sozinho (D6).
        String sessao = sessaoProcessada(admin, "Aluno: " + nome + "\nPeso: 80 kg em 12/03/2026\n",
                "Aluno: " + nome + "\nPeso: 81 kg em 12/03/2026\n");
        JsonNode grupos = detalhe(admin, sessao).path("grupos");
        // Mesmo nome só gera candidato: o treinador escolhe, o servidor não vincula sozinho.
        assertThat(grupos.get(0).path("destino").asString()).isEqualTo("CRIAR_ALUNO");
        assertThat(grupos.get(0).path("candidatos")).hasSize(1);
        assertThat(grupos.get(0).path("candidatos").get(0).path("motivo").asString()).isEqualTo("NOME");
        api.put(BASE + "/" + sessao + "/grupos/" + grupos.get(0).path("id").asString(), admin,
                Map.of("destino", "VINCULAR_EXISTENTE", "alunoExistenteId", alvo), 200);

        inativar(alvo);
        api.post("/alunos/" + alvo + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);

        JsonNode depois = detalhe(admin, sessao).path("grupos");
        assertThat(depois.get(0).path("estado").asString()).isEqualTo("IGNORADO");
        assertThat(depois.get(0).path("nomeDetectado").asString()).doesNotContain("Fulano");
        assertThat(depois.get(0).path("pesos")).isEmpty();
        assertThat(depois.get(1).path("candidatos")).isEmpty();
        assertThat(depois.toString()).doesNotContain(alvo.toString());
    }

    // ------------------------------------------------------------------------------------------------ blocos 2 e 3

    @Test
    void semSugestoesHardcodedECandidatosReaisDaBiblioteca() throws Exception {
        // Sugestão segura (15/12): o mesmo movimento, sem variante que o termo não diz; o equipamento a mais não briga.
        String sufixo = "z" + UUID.randomUUID().toString().substring(0, 6);
        String nomeExercicio = "Puxada Neutra na Polia " + sufixo;
        String exId = api.post("/exercicios", admin, Map.of("nome", nomeExercicio, "modalidade", "MAQUINA"), 200)
                .path("id").asString();

        String sessao = sessaoProcessada(admin,
                "Aluno: " + nomeUnico() + "\nTreino A - Costas\n1. Puxada neutra " + sufixo + " 4x10\n");
        JsonNode det = detalhe(admin, sessao);
        JsonNode duvidas = det.path("duvidas");
        assertThat(duvidas).isNotEmpty();
        JsonNode primeira = duvidas.get(0);
        assertThat(primeira.path("ocorrenciaIds")).isNotEmpty();
        assertThat(det.toString()).doesNotContain("Puxada frontal pronada");
        assertThat(det.toString()).doesNotContain("Arroz branco cozido");

        boolean achouDaBiblioteca = false;
        for (JsonNode s : primeira.path("sugestoes")) {
            if (exId.equals(s.path("referenciaId").asString())) {
                achouDaBiblioteca = true;
                assertThat(s.path("origem").asString()).isEqualTo("BIBLIOTECA");
                assertThat(s.path("nota").asDouble()).isGreaterThanOrEqualTo(0.8);
            }
        }
        assertThat(achouDaBiblioteca).isTrue();
    }

    /**
     * O caso que antes virava sugestão (15/12): "Puxada neutra" com só "Puxada Neutra Barra Reta" na biblioteca. "Reta" é
     * variante que o termo não diz, então não é segura: o termo fica sem sugestão ("Sem sugestão segura" na tela) e o
     * "Aceitar sugestões seguras" não o resolve.
     */
    @Test
    void varianteQueOTermoNaoDizNaoViraSugestaoNemEntraNoAceitar() throws Exception {
        String sufixo = "z" + UUID.randomUUID().toString().substring(0, 6);
        String exId = api.post("/exercicios", admin, Map.of("nome", "Puxada Neutra Barra Reta " + sufixo, "modalidade", "MAQUINA"), 200)
                .path("id").asString();

        String sessao = sessaoProcessada(admin,
                "Aluno: " + nomeUnico() + "\nTreino A - Costas\n1. Puxada neutra " + sufixo + " 4x10\n");
        JsonNode det = detalhe(admin, sessao);
        JsonNode duvida = null;
        for (JsonNode d : det.path("duvidas")) {
            if (d.path("termoOriginal").asString().contains(sufixo)) duvida = d;
        }
        assertThat(duvida).isNotNull();
        assertThat(duvida.path("sugestoes")).isEmpty();
        assertThat(det.toString()).doesNotContain(exId);

        JsonNode depois = api.post(BASE + "/" + sessao + "/respostas/sugestoes", admin,
                Map.of("revisaoEsperada", det.path("revisao").asLong()), 200);
        for (JsonNode d : depois.path("duvidas")) {
            if (d.path("termoOriginal").asString().contains(sufixo)) {
                assertThat(d.path("resolvida").asBoolean()).isFalse();
            }
        }
    }

    @Test
    void alimentosDaDietaEntramLigadosABibliotecaComValores() throws Exception {
        JsonNode outro = api.novoTreinador();
        String deFora = api.post("/alimentos", outro, Map.of("nome", "Alimento de fora fictício", "baseQuantidade", 100,
                "baseUnidade", "g", "proteina", 1, "carboidrato", 10, "gordura", 0), 200).path("id").asString();
        String sessao = sessaoProcessada(admin, "Aluno: " + nomeUnico()
                + "\nCafé da Manhã\n40g Ricota\n20g Whey Protein (pó)\n30g Xyzqk Wplm\n");
        JsonNode det = detalhe(admin, sessao);

        Map<String, JsonNode> duvidas = new java.util.HashMap<>();
        det.path("duvidas").forEach(d -> duvidas.put(d.path("termoOriginal").asString(), d));
        assertThat(duvidas).containsOnlyKeys("Ricota", "Whey Protein (pó)", "Xyzqk Wplm");
        JsonNode doWhey = duvidas.get("Whey Protein (pó)").path("sugestoes");
        assertThat(doWhey).hasSize(1);
        assertThat(doWhey.get(0).path("termo").asString()).as("o suplemento padrão, única sugestão").isEqualTo("Whey Protein");
        assertThat(duvidas.get("Xyzqk Wplm").path("sugestoes")).isEmpty();
        JsonNode sugestao = duvidas.get("Ricota").path("sugestoes").get(0);
        assertThat(sugestao.path("termo").asString()).isEqualTo("Queijo, ricota");

        api.post(BASE + "/" + sessao + "/respostas", admin, Map.of("duvidaId", duvidas.get("Whey Protein (pó)").path("id").asString(),
                "respostaEscolhida", "Whey Protein", "salvarNoDicionario", false, "tipo", "ALIMENTO_NAO_RECONHECIDO",
                "termoOriginal", "Whey Protein (pó)", "referenciaId", doWhey.get(0).path("referenciaId").asString()), 200);
        api.post(BASE + "/" + sessao + "/respostas", admin, Map.of("duvidaId", duvidas.get("Ricota").path("id").asString(),
                "respostaEscolhida", "Queijo, ricota", "salvarNoDicionario", false, "tipo", "ALIMENTO_NAO_RECONHECIDO",
                "termoOriginal", "Ricota", "referenciaId", sugestao.path("referenciaId").asString()), 200);
        // Id de alimento de outra consultoria vindo do cliente: não liga.
        api.post(BASE + "/" + sessao + "/respostas", admin, Map.of("duvidaId", duvidas.get("Xyzqk Wplm").path("id").asString(),
                "respostaEscolhida", "Alimento de fora fictício", "salvarNoDicionario", false, "tipo", "ALIMENTO_NAO_RECONHECIDO",
                "termoOriginal", "Xyzqk Wplm", "referenciaId", deFora), 200);

        JsonNode r = confirmar(admin, sessao, 200);
        String dietaId = r.path("alunos").get(0).path("dietaId").asString();
        JsonNode gravados = json.readTree(banco.queryForObject("select rascunho::text from plano_dieta where id = ?::uuid",
                String.class, dietaId)).path("refeicoes").get(0).path("opcoes").get(0).path("itens");
        UUID consultoria = banco.queryForObject("select consultoria_id from plano_dieta where id = ?::uuid", UUID.class, dietaId);

        JsonNode ricota = gravados.get(0);
        assertThat(ricota.path("manual").asBoolean()).isFalse();
        assertThat(ricota.path("nome").asString()).isEqualTo("Queijo, ricota");
        assertThat(ricota.path("kcal").decimalValue()).isEqualByComparingTo("55.892");
        assertThat(banco.queryForObject("select count(*) from alimento where id = ?::uuid and consultoria_id = ?", Long.class,
                ricota.path("alimentoId").asString(), consultoria)).as("copiado do catálogo para esta biblioteca").isEqualTo(1);
        JsonNode whey = gravados.get(1);
        assertThat(whey.path("manual").asBoolean()).isFalse();
        assertThat(whey.path("nome").asString()).isEqualTo("Whey Protein");
        assertThat(whey.path("kcal").decimalValue()).isEqualByComparingTo("82.667");
        JsonNode xyz = gravados.get(2);
        assertThat(xyz.path("alimentoId").isNull() || xyz.path("alimentoId").isMissingNode()).isTrue();
        assertThat(xyz.path("manual").asBoolean()).isTrue();
    }

    @Test
    void responderABERevogarDecisaoReconstroiDoValorExtraido() throws Exception {
        String sessao = sessaoProcessada(admin,
                "Aluno: " + nomeUnico() + "\nTreino A\n1. Supino inclinado halteres 4x10\n");
        JsonNode det = detalhe(admin, sessao);
        String duvidaId = det.path("duvidas").get(0).path("id").asString();
        String valorExtraido = det.path("duvidas").get(0).path("termoOriginal").asString();

        // Resposta A -> B
        JsonNode aposB = api.post(BASE + "/" + sessao + "/respostas", admin,
                Map.of("duvidaId", duvidaId, "respostaEscolhida", "Supino Inclinado B", "salvarNoDicionario", false), 200);
        assertThat(aposB.path("grupos").get(0).path("treino").path("sessoes").get(0).path("exercicios").get(0)
                .path("nome").asString()).isEqualTo("Supino Inclinado B");
        assertThat(aposB.path("decisoes")).hasSize(1);
        assertThat(aposB.path("decisoes").get(0).path("ativa").asBoolean()).isTrue();

        // Re-responder B -> C
        JsonNode aposC = api.post(BASE + "/" + sessao + "/respostas", admin,
                Map.of("duvidaId", duvidaId, "respostaEscolhida", "Supino Inclinado C", "salvarNoDicionario", false), 200);
        assertThat(aposC.path("grupos").get(0).path("treino").path("sessoes").get(0).path("exercicios").get(0)
                .path("nome").asString()).isEqualTo("Supino Inclinado C");
        assertThat(aposC.path("decisoes")).hasSize(2);
        assertThat(aposC.path("decisoes").get(0).path("ativa").asBoolean()).isFalse();
        assertThat(aposC.path("decisoes").get(1).path("ativa").asBoolean()).isTrue();

        // Revogar com revisão desatualizada -> 409 CONFLITO_EDICAO
        String decisaoC = aposC.path("decisoes").get(1).path("decisaoId").asString();
        int rev = aposC.path("revisao").asInt();
        JsonNode conflitoRev = api.post(BASE + "/" + sessao + "/respostas/" + decisaoC + "/revogar", admin,
                Map.of("revisaoEsperada", rev - 1), 409);
        assertThat(conflitoRev.path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");

        // Revogar C -> volta exatamente para valorExtraido
        JsonNode aposRevogar = api.post(BASE + "/" + sessao + "/respostas/" + decisaoC + "/revogar", admin,
                Map.of("revisaoEsperada", rev), 200);
        assertThat(aposRevogar.path("grupos").get(0).path("treino").path("sessoes").get(0).path("exercicios").get(0)
                .path("nome").asString()).isEqualTo(valorExtraido);
        assertThat(aposRevogar.path("duvidas").get(0).path("resolvida").asBoolean()).isFalse();
    }

    @Test
    void colarEnsinaOTermoAoDicionarioDaConsultoriaETrocaOValorDoMesmoTermo() throws Exception {
        String termo = "Frango grelh " + UUID.randomUUID().toString().substring(0, 8);
        api.post("/importacoes/assistidas/apelidos", admin, Map.of("tipo", "ALIMENTO_NAO_RECONHECIDO",
                "termoOriginal", termo, "valorMapeado", "Frango, peito, grelhado"), 200);
        api.post("/importacoes/assistidas/apelidos", admin, Map.of("tipo", "ALIMENTO_NAO_RECONHECIDO",
                "termoOriginal", termo.toUpperCase(Locale.ROOT), "valorMapeado", "Frango, filé, grelhado"), 200);

        List<JsonNode> doTermo = new java.util.ArrayList<>();
        api.get("/importacoes/assistidas/apelidos", admin, 200).forEach(a -> {
            if (a.path("termoOriginal").asString().equalsIgnoreCase(termo)) {
                doTermo.add(a);
            }
        });
        // Mesmo termo (sem diferença de caixa) é uma linha só, com o valor mais novo.
        assertThat(doTermo).hasSize(1);
        assertThat(doTermo.get(0).path("valorMapeado").asString()).isEqualTo("Frango, filé, grelhado");
        assertThat(doTermo.get(0).path("tipo").asString()).isEqualTo("ALIMENTO_NAO_RECONHECIDO");

        // Outra consultoria não vê o dicionário desta.
        JsonNode outra = api.novoTreinador();
        assertThat(api.get("/importacoes/assistidas/apelidos", outra, 200)).noneSatisfy(a ->
                assertThat(a.path("termoOriginal").asString()).isEqualToIgnoringCase(termo));
    }

    @Test
    void colarSoEnsinaExercicioEAlimentoEOTermoPrecisaEstarCompleto() throws Exception {
        api.post("/importacoes/assistidas/apelidos", admin, Map.of("tipo", "OUTRO", "termoOriginal", "abc",
                "valorMapeado", "Abc"), 400);
        api.post("/importacoes/assistidas/apelidos", admin, Map.of("tipo", "EXERCICIO", "termoOriginal", "  ",
                "valorMapeado", "Supino"), 400);
        api.post("/importacoes/assistidas/apelidos", admin, Map.of("tipo", "EXERCICIO", "termoOriginal", "Supino",
                "valorMapeado", "x".repeat(161)), 400);
        api.post("/importacoes/assistidas/apelidos", admin, Map.of("tipo", "EXERCICIO", "termoOriginal", "Supino"), 400);
    }

    @Test
    void rotasDoColarEDoDicionarioExigemSessaoEAPermissaoCerta() throws Exception {
        String apelidos = "/importacoes/assistidas/apelidos";
        Map<String, Object> apelido = Map.of("tipo", "EXERCICIO", "termoOriginal", "Sup reto " + UUID.randomUUID(),
                "valorMapeado", "Supino reto");

        // Sem sessão (sem token): 401 em todas, inclusive a leitura de dieta de PDF e o dicionário.
        api.post(BASE, null, null, 401);
        api.post(apelidos, null, apelido, 401);
        api.get(apelidos, null, 401);
        api.delete(apelidos + "/" + UUID.randomUUID(), null, 401);
        lerDieta(null, 401);
        lerTexto(null, 401);

        // Só ler aluno: 403 ao ensinar, remover, criar sessão de leitura e ler dieta; ALUNO_ALTERAR ensina.
        var leitor = new LimiteDoTreinadorDeTeste(api, admin, banco).membro(java.util.Set.of("ALUNO_LER"));
        api.post(apelidos, leitor.login(), apelido, 403);
        api.delete(apelidos + "/" + UUID.randomUUID(), leitor.login(), 403);
        api.post(BASE, leitor.login(), null, 403);
        lerDieta(leitor.login(), 403);
        lerTexto(leitor.login(), 403);
        // Quem altera treino (e não aluno nem dieta) passa da permissão: o PDF vazio dá 400.
        lerTexto(new LimiteDoTreinadorDeTeste(api, admin, banco).membro(java.util.Set.of("TREINO_LER", "TREINO_ALTERAR")).login(), 400);
        api.get(apelidos, leitor.login(), 200);
        api.post(apelidos, new LimiteDoTreinadorDeTeste(api, admin, banco).membro().login(), apelido, 200);

        // Tenant: o apelido de outra consultoria não se remove (404).
        String id = api.get(apelidos, admin, 200).get(0).path("id").asString();
        api.delete(apelidos + "/" + id, api.novoTreinador(), 404);
    }

    private long comNomeOuHash(String sessao) {
        return banco.queryForObject("select count(*) from importacao_arquivo where sessao_id = ?::uuid "
                + "and (nome_original <> 'arquivo' or hash_sha256 <> '')", Long.class, sessao);
    }

    private void lerDieta(JsonNode login, int esperado) throws Exception {
        enviarPdfQuebrado("ler-dieta", login, esperado);
    }

    private void lerTexto(JsonNode login, int esperado) throws Exception {
        enviarPdfQuebrado("ler-texto", login, esperado);
    }

    private void enviarPdfQuebrado(String rota, JsonNode login, int esperado) throws Exception {
        var req = org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .multipart("/importacoes/assistidas/" + rota)
                .file(new org.springframework.mock.web.MockMultipartFile("arquivo", "dieta.pdf", "application/pdf",
                        "%PDF-1.4\n".getBytes(java.nio.charset.StandardCharsets.US_ASCII)))
                .header("X-Treinos-Cliente", "nativo");
        if (login != null) {
            req.header(org.springframework.http.HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login));
        }
        mvc.perform(req).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().is(esperado));
    }

    @Test
    void apelidoDeExercicioComOTipoDaDuvidaEntraNoDicionario() throws Exception {
        // O app manda o tipo da dúvida ("EXERCICIO_NAO_RECONHECIDO", 25 caracteres); a coluna tem 24 (09/12).
        String sessao = sessaoProcessada(admin, "Aluno: " + nomeUnico() + "\nTreino A\n1. Puxada frent fictícia 4x10\n");
        JsonNode duvida = detalhe(admin, sessao).path("duvidas").get(0);
        api.post(BASE + "/" + sessao + "/respostas", admin, Map.of("duvidaId", duvida.path("id").asString(),
                "respostaEscolhida", "Puxada frontal", "salvarNoDicionario", true, "tipo", duvida.path("tipo").asString(),
                "termoOriginal", duvida.path("termoOriginal").asString()), 200);

        JsonNode apelidos = api.get("/importacoes/assistidas/apelidos", admin, 200);
        assertThat(apelidos).anySatisfy(a -> {
            assertThat(a.path("tipo").asString()).isEqualTo("EXERCICIO");
            assertThat(a.path("valorMapeado").asString()).isEqualTo("Puxada frontal");
        });
    }

    @Test
    void confirmacaoTravadaValidacoesEIdempotencia() throws Exception {
        String sessao = sessaoProcessada(admin, "Aluno: " + nomeUnico() + "\n");
        JsonNode det = detalhe(admin, sessao);
        String grupoId = det.path("grupos").get(0).path("id").asString();
        int rev = det.path("revisao").asInt();
        String hash = det.path("hashPrevia").asString();

        // SELECAO_VAZIA -> 400
        JsonNode vazia = api.post(BASE + "/" + sessao + "/confirmar", admin,
                Map.of("gruposIds", List.of(), "revisaoEsperada", rev, "hashPrevia", hash, "chaveIdempotencia", "k1"), 400);
        assertThat(vazia.path("codigo").asString()).isEqualTo("SELECAO_VAZIA");

        // IDs duplicados -> 400 SELECAO_INVALIDA
        JsonNode duplicada = api.post(BASE + "/" + sessao + "/confirmar", admin,
                Map.of("gruposIds", List.of(grupoId, grupoId), "revisaoEsperada", rev, "hashPrevia", hash, "chaveIdempotencia", "k1b"), 400);
        assertThat(duplicada.path("codigo").asString()).isEqualTo("SELECAO_INVALIDA");

        // PREVIA_DESATUALIZADA -> 409
        JsonNode hashErrado = api.post(BASE + "/" + sessao + "/confirmar", admin,
                Map.of("gruposIds", List.of(grupoId), "revisaoEsperada", rev, "hashPrevia", "hash-velho", "chaveIdempotencia", "k2"), 409);
        assertThat(hashErrado.path("codigo").asString()).isEqualTo("PREVIA_DESATUALIZADA");

        // Confirmar com sucesso usando chaveIdempotencia
        String chave = "idem-" + UUID.randomUUID();
        JsonNode ok1 = api.post(BASE + "/" + sessao + "/confirmar", admin,
                Map.of("gruposIds", List.of(grupoId), "revisaoEsperada", rev, "hashPrevia", hash, "chaveIdempotencia", chave), 200);
        JsonNode ok2 = api.post(BASE + "/" + sessao + "/confirmar", admin,
                Map.of("gruposIds", List.of(grupoId), "revisaoEsperada", rev, "hashPrevia", hash, "chaveIdempotencia", chave), 200);
        assertThat(ok2).isEqualTo(ok1);

        // Mesma chave com payload diferente -> 409 IDEMPOTENCIA_CONFLITANTE
        JsonNode conflito = api.post(BASE + "/" + sessao + "/confirmar", admin,
                Map.of("gruposIds", List.of("outro-grupo"), "revisaoEsperada", rev, "hashPrevia", hash, "chaveIdempotencia", chave), 409);
        assertThat(conflito.path("codigo").asString()).isEqualTo("IDEMPOTENCIA_CONFLITANTE");
    }

    @Test
    void listarSessoesCancelarEConteudoDoArquivoComPermissoes() throws Exception {
        String sessao = sessaoProcessada(admin, "Aluno: " + nomeUnico() + "\n");
        JsonNode lista = api.get(BASE, admin, 200);
        assertThat(lista.toString()).contains(sessao);

        String arquivoId = detalhe(admin, sessao).path("arquivos").get(0).path("id").asString();
        String rotaConteudo = BASE + "/" + sessao + "/arquivos/" + arquivoId + "/conteudo";

        // Membro sem permissão sensível/treino/dieta -> 403
        LimiteDoTreinadorDeTeste.Membro membro = new LimiteDoTreinadorDeTeste(api, admin, banco).membro();
        api.get(rotaConteudo, membro.login(), 403);

        // Outro tenant -> 404
        JsonNode outra = api.novoTreinador();
        api.get(rotaConteudo, outra, 404);

        // Admin -> 200 com Cache-Control: no-store
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(rotaConteudo)
                        .header("Authorization", ApiDeTeste.bearer(admin)))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                        .string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));

        // Aberta, a revisão segue com o nome do arquivo.
        assertThat(comNomeOuHash(sessao)).isEqualTo(1);

        // Cancelar sessão -> limpa bytes, nome e hash; depois /conteudo dá 404 CONTEUDO_INDISPONIVEL
        JsonNode cancelada = api.post(BASE + "/" + sessao + "/cancelar", admin, null, 200);
        assertThat(cancelada.path("estado").asString()).isEqualTo("CANCELADA");
        JsonNode semConteudo = api.get(rotaConteudo, admin, 404);
        assertThat(semConteudo.path("codigo").asString()).isEqualTo("CONTEUDO_INDISPONIVEL");
        assertThat(comNomeOuHash(sessao)).isZero();
        assertThat(cancelada.path("arquivos").get(0).path("nomeOriginal").asString()).isEqualTo("arquivo");
        assertThat(cancelada.path("grupos")).allSatisfy(g -> assertThat(g.path("treino").isNull()).isTrue());
    }

    // ------------------------------------------------------------------------------------------------ leva 4 (28/11)

    private static final String TREINO = "\nTreino A - Peito\n1. Supino reto - 4x10 - 60s\n";

    @Test
    void sessaoSemCorpoEMesmoAlunoEmDoisArquivosViraUmGrupoComOModoDeCadaArquivo() throws Exception {
        String id = api.post(BASE, admin, null, 200).path("id").asString();
        String nome = nomeUnico();
        api.post(BASE + "/" + id + "/textos", admin, Map.of("titulo", "Texto 1",
                "conteudo", "Aluno: " + nome + "\nPeso: 80 kg em 12/03/2026\n"), 200);
        api.post(BASE + "/" + id + "/textos", admin, Map.of("titulo", "Texto 2",
                "conteudo", "Aluno: " + nome.toUpperCase(java.util.Locale.ROOT) + TREINO), 200);
        api.post(BASE + "/" + id + "/processar", admin, null, 202);
        aguardarProcessamento(admin, id);

        JsonNode det = detalhe(admin, id);
        assertThat(det.has("objetivo")).isFalse();
        assertThat(det.path("grupos")).hasSize(1);
        JsonNode g = det.path("grupos").get(0);
        assertThat(g.path("arquivosOrigem")).hasSize(2);
        assertThat(g.path("pesos")).hasSize(1);
        assertThat(g.path("treino").isObject()).isTrue();
        assertThat(g.path("possivelMesmoAluno").asBoolean(true)).isFalse();
        for (JsonNode arq : det.path("arquivos")) {
            assertThat(arq.path("modo").asString()).isEqualTo("REGRAS");
        }
    }

    @Test
    void mesmoNomeComDoisTreinosFicaSeparadoEOSegundoAlunoDaMesmoNomeNaSessao() throws Exception {
        String nome = nomeUnico();
        String sessao = sessaoProcessada(admin, "Aluno: " + nome + TREINO, "Aluno: " + nome + TREINO);
        JsonNode grupos = detalhe(admin, sessao).path("grupos");
        assertThat(grupos).hasSize(2);
        String g1 = grupos.get(0).path("id").asString();
        String g2 = grupos.get(1).path("id").asString();
        String detectado = grupos.get(0).path("nomeDetectado").asString();
        assertThat(grupos.get(0).path("possivelMesmoAluno").asBoolean()).isTrue();
        assertThat(grupos.get(0).path("possiveisParceiros").get(0).path("grupoId").asString()).isEqualTo(g2);

        JsonNode recusa = api.post(BASE + "/" + sessao + "/grupos/" + g1 + "/juntar", admin, Map.of("comGrupoId", g2), 409);
        assertThat(recusa.path("codigo").asString()).isEqualTo("GRUPOS_COM_DOIS_PLANOS");
        api.post(BASE + "/" + sessao + "/grupos/" + g1 + "/juntar", api.novoTreinador(), Map.of("comGrupoId", g2), 404);

        JsonNode r = confirmar(admin, sessao, 200);

        assertThat(r.path("situacao").asString()).isEqualTo("CONCLUIDA_COM_ERROS");
        assertThat(alunosComNome(detectado)).isEqualTo(1);
        JsonNode depois = detalhe(admin, sessao).path("grupos");
        assertThat(depois.get(1).path("estado").asString()).isEqualTo("ERRO");
        assertThat(depois.get(1).path("erroCodigo").asString()).isEqualTo("MESMO_NOME_NA_SESSAO");
        // A resposta diz quem foi gravado e onde, para "Abrir ficha" e "Abrir rascunho do treino".
        assertThat(r.path("alunos")).hasSize(1);
        JsonNode gravado = r.path("alunos").get(0);
        assertThat(gravado.path("criado").asBoolean()).isTrue();
        assertThat(gravado.path("nome").asString()).isEqualTo(detectado);
        assertThat(gravado.path("pastaId").asString()).isNotBlank();
        assertThat(gravado.path("treinoId").asString()).isNotBlank();
        assertThat(gravado.path("dietaId").isNull() || gravado.path("dietaId").isMissingNode()).isTrue();
        // Uma linha no histórico das importações, sem nome de arquivo; a sessão não guarda o nome do aluno.
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class,
                gravado.path("alunoId").asString());
        assertThat(banco.queryForObject("select count(*) from importacao where consultoria_id = ? and destino = 'assistida' "
                + "and nome_arquivo = '' and situacao = 'CONCLUIDA_COM_ERROS'", Long.class, consultoria)).isEqualTo(1);
        assertThat(banco.queryForObject("select progresso_json::text from importacao_sessao where id = ?::uuid",
                String.class, sessao)).doesNotContain(detectado);
        // Gravar de novo o que deu erro (outra confirmação): o nome criado antes ainda conta.
        JsonNode outra = confirmar(admin, sessao, 200);
        assertThat(outra.path("situacao").asString()).isEqualTo("FALHOU");
        assertThat(alunosComNome(detectado)).isEqualTo(1);
        assertThat(detalhe(admin, sessao).path("grupos").get(1).path("erroCodigo").asString())
                .isEqualTo("MESMO_NOME_NA_SESSAO");
    }

    @Test
    void treinadorJuntaGruposComEmailsDiferentesEOEmailDoGrupoDoCaminhoFica() throws Exception {
        String nome = nomeUnico();
        String email1 = ApiDeTeste.emailUnico("juntar-um");
        String email2 = ApiDeTeste.emailUnico("juntar-dois");
        String sessao = sessaoProcessada(admin, "Aluno: " + nome + "\nE-mail: " + email1 + "\n",
                "Aluno: " + nome + "\nE-mail: " + email2 + TREINO);
        JsonNode grupos = detalhe(admin, sessao).path("grupos");
        assertThat(grupos).hasSize(2);
        String g1 = grupos.get(0).path("id").asString();
        String g2 = grupos.get(1).path("id").asString();

        JsonNode junto = api.post(BASE + "/" + sessao + "/grupos/" + g1 + "/juntar", admin, Map.of("comGrupoId", g2), 200);

        assertThat(junto.path("grupos")).hasSize(1);
        JsonNode g = junto.path("grupos").get(0);
        assertThat(g.path("id").asString()).isEqualTo(g1);
        assertThat(g.path("arquivosOrigem")).hasSize(2);
        assertThat(g.path("cadastro").path("email").asString()).isEqualTo(email1);
        assertThat(g.path("treino").isObject()).isTrue();
        // O grupo que entrou sumiu: juntar de novo com ele é 404.
        api.post(BASE + "/" + sessao + "/grupos/" + g1 + "/juntar", admin, Map.of("comGrupoId", g2), 404);
    }

    @Test
    void emailETelefoneDoGrupoSaoConferidosComoNoAceite() throws Exception {
        String sessao = sessaoProcessada(admin, "Aluno: " + nomeUnico() + "\n");
        String rota = BASE + "/" + sessao + "/grupos/" + detalhe(admin, sessao).path("grupos").get(0).path("id").asString();

        JsonNode recusa = api.put(rota, admin, Map.of("email", "sem-arroba"), 400);
        assertThat(recusa.path("codigo").asString()).isEqualTo("EMAIL_INVALIDO");
        assertThat(recusa.toString()).doesNotContain("sem-arroba");
        assertThat(api.put(rota, admin, Map.of("telefone", "12"), 400).path("codigo").asString())
                .isEqualTo("TELEFONE_INVALIDO");

        String email = ApiDeTeste.emailUnico("grupo");
        JsonNode cadastro = api.put(rota, admin, Map.of("email", email, "telefone", "11987654321"), 200)
                .path("grupos").get(0).path("cadastro");
        assertThat(cadastro.path("email").asString()).isEqualTo(email);
        assertThat(cadastro.path("telefone").asString()).isEqualTo("(11) 98765-4321");
    }

    /** Confirma só {@code grupoId} com a chave dada, sem conferir o status (as corridas aceitam 200 ou 409). */
    private org.springframework.test.web.servlet.MvcResult confirmarSo(String sessaoId, String grupoId, int revisao,
                                                                       String hashPrevia) throws Exception {
        return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .post(BASE + "/" + sessaoId + "/confirmar")
                        .header("X-Treinos-Cliente", "nativo")
                        .header(org.springframework.http.HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content(api.paraJson(Map.of("gruposIds", List.of(grupoId), "revisaoEsperada", revisao,
                                "hashPrevia", hashPrevia, "chaveIdempotencia", UUID.randomUUID().toString()))))
                .andReturn();
    }

    @Test
    void duasConfirmacoesAoMesmoTempoComChavesDiferentesNaoCriamDoisAlunosDeMesmoNome() throws Exception {
        String nome = nomeUnico();
        // Dois treinos: o mesmo nome fica em dois grupos (conflito de conteúdo, não junta sozinho).
        String sessao = sessaoProcessada(admin, "Aluno: " + nome + TREINO, "Aluno: " + nome + TREINO);
        JsonNode det = detalhe(admin, sessao);
        assertThat(det.path("grupos")).hasSize(2);
        String detectado = det.path("grupos").get(0).path("nomeDetectado").asString();
        int revisao = det.path("revisao").asInt();
        String hash = det.path("hashPrevia").asString("");
        String g1 = det.path("grupos").get(0).path("id").asString();
        String g2 = det.path("grupos").get(1).path("id").asString();

        java.util.concurrent.CountDownLatch largada = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.ExecutorService duas = java.util.concurrent.Executors.newFixedThreadPool(2);
        try {
            java.util.concurrent.Future<org.springframework.test.web.servlet.MvcResult> a = duas.submit(() -> {
                largada.await();
                return confirmarSo(sessao, g1, revisao, hash);
            });
            java.util.concurrent.Future<org.springframework.test.web.servlet.MvcResult> b = duas.submit(() -> {
                largada.await();
                return confirmarSo(sessao, g2, revisao, hash);
            });
            largada.countDown();
            // A que chega depois ou vê o aluno criado (MESMO_NOME_NA_SESSAO, lido sob a trava da sessão) ou acha a
            // prévia mudada (409): nunca grava um segundo aluno com o mesmo nome.
            assertThat(List.of(a.get().getResponse().getStatus(), b.get().getResponse().getStatus()))
                    .allMatch(s -> s == 200 || s == 409);
        } finally {
            duas.shutdownNow();
        }

        assertThat(alunosComNome(detectado)).isEqualTo(1);
        JsonNode grupos = detalhe(admin, sessao).path("grupos");
        long importados = 0;
        for (JsonNode g : grupos) {
            if ("IMPORTADO".equals(g.path("estado").asString())) {
                importados++;
            } else if ("ERRO".equals(g.path("estado").asString())) {
                assertThat(g.path("erroCodigo").asString()).isEqualTo("MESMO_NOME_NA_SESSAO");
            }
        }
        assertThat(importados).isEqualTo(1);
        // O progresso guarda só o id do aluno criado, nunca o nome.
        String progresso = banco.queryForObject("select progresso_json::text from importacao_sessao where id = ?::uuid",
                String.class, sessao);
        assertThat(progresso).contains("alunosCriados").doesNotContain(detectado);
    }

    @Test
    void textosSemNomeComOTituloPadraoOuOMesmoTituloNaoSeJuntamSozinhos() throws Exception {
        String dieta = "\nCafé da Manhã\n3 un Ovos inteiros\n";
        for (String titulo : new String[] {null, "Maria Ficticia"}) {
            String id = novaSessao(admin);
            // Treino num e dieta no outro: sem conflito, só o nome lido do conteúdo juntaria os dois.
            for (String conteudo : List.of(TREINO, dieta)) {
                api.post(BASE + "/" + id + "/textos", admin, titulo == null ? Map.of("conteudo", conteudo)
                        : Map.of("titulo", titulo, "conteudo", conteudo), 200);
            }
            api.post(BASE + "/" + id + "/processar", admin, null, 202);
            JsonNode grupos = detalhe(admin, aguardarProcessamento(admin, id)).path("grupos");
            assertThat(grupos).hasSize(2);
            // Sem conflito de conteúdo: separados só porque o nome não veio do conteúdo.
            assertThat(grupos.get(0).path("treino").isObject()).isTrue();
            assertThat(grupos.get(0).path("dieta").isObject()).isFalse();
            assertThat(grupos.get(1).path("treino").isObject()).isFalse();
            assertThat(grupos.get(1).path("dieta").isObject()).isTrue();
        }
    }

    @Test
    void listaDeAlunosCriadosIlegivelNaoLiberaOAlunoNovo() throws Exception {
        String nome = nomeUnico();
        String sessao = sessaoProcessada(admin, "Aluno: " + nome + TREINO);
        String detectado = detalhe(admin, sessao).path("grupos").get(0).path("nomeDetectado").asString();
        banco.update("update importacao_sessao set progresso_json = jsonb_set(progresso_json, '{alunosCriados}', "
                + "'[\"nao-e-uuid\"]'::jsonb) where id = ?::uuid", sessao);

        JsonNode r = confirmar(admin, sessao, 200);

        // Falha fechada: sem saber quem já foi criado, o grupo fica com erro em vez de criar o aluno.
        assertThat(r.path("situacao").asString()).isEqualTo("FALHOU");
        assertThat(alunosComNome(detectado)).isZero();
        assertThat(detalhe(admin, sessao).path("grupos").get(0).path("estado").asString()).isEqualTo("ERRO");
    }

    /**
     * Risco conhecido: {@link ImportacaoAssistidaRetencao#soltarSessoesEmLeitura} percorre TODAS as consultorias do
     * Postgres compartilhado e solta toda sessão {@code PROCESSANDO}, inclusive a de outro teste que esteja lendo neste
     * instante (ele veria ERRO). Por isso o teste só confere {@code >= 1} e a própria sessão. Se aparecer intermitência
     * em outro teste da assistida, restringir a rotina por consultoria (parâmetro) no lote B.
     */
    @Test
    void sessaoPresaEmProcessandoViraErroPeloTempoEPelaRotinaDaSubida() throws Exception {
        String sessao = sessaoProcessada(admin, "Aluno: " + nomeUnico() + "\n");

        // A API caiu no meio da leitura: passou do corte, o estado efetivo é ERRO e dá para ler de novo.
        banco.update("update importacao_sessao set estado = 'PROCESSANDO', progresso_json = ?::jsonb where id = ?::uuid",
                "{\"aLer\":1,\"lidos\":0,\"processandoDesde\":\"" + Instant.now().minusSeconds(86_400) + "\"}", sessao);
        assertThat(detalhe(admin, sessao).path("estado").asString()).isEqualTo("ERRO");
        api.post(BASE + "/" + sessao + "/textos", admin, Map.of("titulo", "Mais", "conteudo", "Aluno: " + nomeUnico()), 200);

        // Sem a marca de início (ou antes do corte), só a rotina da subida solta a sessão.
        banco.update("update importacao_sessao set estado = 'PROCESSANDO', progresso_json = '{}'::jsonb where id = ?::uuid",
                sessao);
        assertThat(detalhe(admin, sessao).path("estado").asString()).isEqualTo("PROCESSANDO");
        assertThat(retencao.soltarSessoesEmLeitura()).isGreaterThanOrEqualTo(1);
        assertThat(detalhe(admin, sessao).path("estado").asString()).isEqualTo("ERRO");
        assertThat(banco.queryForObject("select estado from importacao_sessao where id = ?::uuid", String.class, sessao))
                .isEqualTo("RECEBENDO");
        api.post(BASE + "/" + sessao + "/processar", admin, null, 202);
        assertThat(detalhe(admin, aguardarProcessamento(admin, sessao)).path("estado").asString()).isEqualTo("REVISANDO");
    }

    // ------------------------------------------------------------------------------------------------ lote B (27/11)

    @Test
    void doisTextosColadosComOTituloPadraoESemNomeSaoDoisAlunosEOsDoisSaoGravados() throws Exception {
        String id = api.post(BASE, admin, null, 200).path("id").asString();
        api.post(BASE + "/" + id + "/textos", admin, Map.of("titulo", "Texto livre do WhatsApp", "conteudo", TREINO), 200);
        api.post(BASE + "/" + id + "/textos", admin, Map.of("titulo", "Texto livre do WhatsApp",
                "conteudo", "Peso: 80 kg em 12/03/2026\n"), 200);
        api.post(BASE + "/" + id + "/processar", admin, null, 202);
        aguardarProcessamento(admin, id);

        JsonNode grupos = detalhe(admin, id).path("grupos");
        assertThat(grupos).hasSize(2);
        assertThat(grupos.get(0).path("nomeDetectado").asString()).isNotEqualTo(grupos.get(1).path("nomeDetectado").asString());
        assertThat(grupos.get(0).path("origemDoNome").asString()).isEqualTo("TITULO_DO_TEXTO");
        // Sem o nome, criar o aluno fica travado ("Aluno 1" ocuparia vaga do plano): nada é gravado.
        JsonNode recusa = confirmar(admin, id, 422);
        assertThat(recusa.path("codigo").asString()).isEqualTo("NOME_DO_ALUNO_PENDENTE");
        assertThat(recusa.path("fieldErrors")).hasSize(2);
        assertThat(recusa.path("fieldErrors").get(0).path("message").asString())
                .isEqualTo("Informe o nome do aluno, vincule a um existente ou ignore.");

        // O treinador dá o nome de cada um (o banco é compartilhado: nada de "Aluno N" gravado).
        String um = nomeUnico();
        String outro = nomeUnico();
        api.put(BASE + "/" + id + "/grupos/" + grupos.get(0).path("id").asString(), admin, Map.of("nome", um), 200);
        JsonNode depois = api.put(BASE + "/" + id + "/grupos/" + grupos.get(1).path("id").asString(), admin,
                Map.of("nome", outro), 200);
        assertThat(depois.path("grupos").get(1).path("origemDoNome").asString()).isEqualTo("DIGITADO");
        JsonNode r = confirmar(admin, id, 200);
        assertThat(r.path("alunosCriados").asInt()).isEqualTo(2);
        assertThat(alunosComNome(um)).isEqualTo(1);
        assertThat(alunosComNome(outro)).isEqualTo(1);
    }

    @Test
    void doisArquivosSemNomeNoConteudoComOMesmoNomeDeArquivoGravamOsDoisAlunos() throws Exception {
        String nome = nomeUnico();
        String id = novaSessao(admin);
        for (String conteudo : List.of(TREINO, "\nTreino B - Costas\n1. Remada curvada - 4x10 - 60s\n")) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                            .multipart(BASE + "/" + id + "/arquivos")
                            .file(new org.springframework.mock.web.MockMultipartFile("arquivo", nome + ".txt",
                                    "text/plain", conteudo.getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                            .header("X-Treinos-Cliente", "nativo")
                            .header(org.springframework.http.HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        }
        api.post(BASE + "/" + id + "/processar", admin, null, 202);
        JsonNode grupos = detalhe(admin, aguardarProcessamento(admin, id)).path("grupos");
        assertThat(grupos).hasSize(2);
        assertThat(grupos.get(0).path("nomeDetectado").asString())
                .isEqualTo(grupos.get(1).path("nomeDetectado").asString());

        assertThat(grupos.get(0).path("origemDoNome").asString()).isEqualTo("NOME_DO_ARQUIVO");
        // O nome do arquivo não basta para criar: um vincula a um aluno existente, o outro fica ignorado.
        assertThat(confirmar(admin, id, 422).path("codigo").asString()).isEqualTo("NOME_DO_ALUNO_PENDENTE");
        UUID existente = aluno(admin, nomeUnico(), null);
        String rota = BASE + "/" + id + "/grupos/";
        api.put(rota + grupos.get(0).path("id").asString(), admin,
                Map.of("destino", "VINCULAR_EXISTENTE", "alunoExistenteId", existente), 200);
        api.put(rota + grupos.get(1).path("id").asString(), admin, Map.of("destino", "IGNORAR"), 200);

        JsonNode r = confirmar(admin, id, 200);

        assertThat(r.path("situacao").asString()).isEqualTo("CONCLUIDA");
        assertThat(r.path("alunosCriados").asInt()).isZero();
        assertThat(r.path("alunosVinculados").asInt()).isEqualTo(1);
        assertThat(alunosComNome(grupos.get(0).path("nomeDetectado").asString())).isZero();
    }

    @Test
    void doisArquivosSemNomeComONomeDoArquivoConfirmadoGravamOsDoisAlunosSemTravaPorNome() throws Exception {
        String nome = nomeUnico();
        String id = novaSessao(admin);
        for (String conteudo : List.of(TREINO, "\nTreino B - Costas\n1. Remada curvada - 4x10 - 60s\n")) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                            .multipart(BASE + "/" + id + "/arquivos")
                            .file(new org.springframework.mock.web.MockMultipartFile("arquivo", nome + ".txt",
                                    "text/plain", conteudo.getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                            .header("X-Treinos-Cliente", "nativo")
                            .header(org.springframework.http.HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        }
        api.post(BASE + "/" + id + "/processar", admin, null, 202);
        JsonNode grupos = detalhe(admin, aguardarProcessamento(admin, id)).path("grupos");
        // O treinador confirma o nome em cada um (o mesmo nos dois): DIGITADO destrava e não entra na trava por nome.
        String detectado = grupos.get(0).path("nomeDetectado").asString();
        for (JsonNode g : grupos) {
            api.put(BASE + "/" + id + "/grupos/" + g.path("id").asString(), admin, Map.of("nome", detectado), 200);
        }

        JsonNode r = confirmar(admin, id, 200);

        assertThat(r.path("situacao").asString()).isEqualTo("CONCLUIDA");
        assertThat(r.path("alunosCriados").asInt()).isEqualTo(2);
        assertThat(alunosComNome(detectado)).isEqualTo(2);
    }

    @Test
    void homonimoEmSessoesDiferentesCriaOsDoisAlunos() throws Exception {
        String nome = nomeUnico();
        String primeira = sessaoProcessada(admin, "Aluno: " + nome + TREINO);
        String segunda = sessaoProcessada(admin, "Aluno: " + nome + TREINO);

        confirmar(admin, primeira, 200);
        JsonNode r = confirmar(admin, segunda, 200);

        // A trava do "um aluno só" é o grupo da sessão (e o nome só dentro da mesma sessão): nome igual na consultoria pode.
        assertThat(r.path("alunosCriados").asInt()).isEqualTo(1);
        assertThat(alunosComNome(nome)).isEqualTo(2);
    }
}
