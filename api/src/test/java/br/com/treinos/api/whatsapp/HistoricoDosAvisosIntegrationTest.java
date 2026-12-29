package br.com.treinos.api.whatsapp;

import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** O histórico dos avisos para o treinador: campos e motivos, filtros, totais do mês, isolamento, trava, permissão e financeiro. */
class HistoricoDosAvisosIntegrationTest extends WhatsAppIntegrationTestBase {

    @Test
    void listaComMotivoEmPortuguesSemTelefoneTextoNemCodigoCru() throws Exception {
        AlunoDeTeste aluno = alunoComTelefone(admin, "Aluna Fictícia Histórico");
        Instant agora = Instant.now();
        linha(admin, aluno.id(), "ANTES", "CANCELADO", "SEM_TELEFONE", null, agora.minusSeconds(30));
        linha(admin, aluno.id(), "NO_DIA", "FALHOU", null, "META_132001", agora.minusSeconds(20));
        linha(admin, aluno.id(), "COMPROMISSO_NOVO", "LIDO", null, null, agora.minusSeconds(10));

        JsonNode pagina = api.get("/whatsapp/avisos", admin, 200);

        assertThat(pagina.path("total").asLong()).isEqualTo(3);
        assertThat(pagina.path("itens").get(0).path("situacao").asString()).isEqualTo("LIDO");
        assertThat(pagina.path("itens").get(0).path("motivo").isNull()).isTrue();
        assertThat(pagina.path("itens").get(0).path("alunoNome").asString()).isEqualTo("Aluna Fictícia Histórico");
        assertThat(pagina.path("itens").get(1).path("motivo").asString()).isEqualTo("Modelo não aprovado pela Meta");
        assertThat(pagina.path("itens").get(2).path("motivo").asString()).isEqualTo("Aluno sem telefone");
        assertThat(pagina.toString()).doesNotContain(aluno.telefone(), aluno.destino(), "wamid", "META_", "SEM_TELEFONE",
                "codigoErro", "idExterno", "referenciaId");
    }

    @Test
    void filtraPorSituacaoTipoAlunoEPeriodoEPaginaSemRepetirNemPerder() throws Exception {
        UUID um = api.criarAluno(admin, "Aluno Fictício Um");
        UUID dois = api.criarAluno(admin, "Aluno Fictício Dois");
        // 23h30 de 10/03 em Brasília já é dia 11 em UTC: conta no dia 10.
        linha(admin, um, "ANTES", "ENVIADO", null, null, Instant.parse("2026-03-11T02:30:00Z"));
        linha(admin, um, "NO_DIA", "LIDO", null, null, Instant.parse("2026-03-11T03:00:00Z"));
        linha(admin, dois, "NO_DIA", "ENVIADO", null, null, Instant.parse("2026-03-12T12:00:00Z"));

        assertThat(total("?de=2026-03-10&ate=2026-03-10")).isEqualTo(1);
        assertThat(total("?de=2026-03-11")).isEqualTo(2);
        assertThat(total("?situacao=ENVIADO")).isEqualTo(2);
        assertThat(total("?tipo=NO_DIA")).isEqualTo(2);
        assertThat(total("?alunoId=" + um)).isEqualTo(2);
        assertThat(total("?alunoId=" + um + "&tipo=NO_DIA&situacao=LIDO")).isEqualTo(1);
        api.get("/whatsapp/avisos?situacao=XPTO", admin, 400);
        api.get("/whatsapp/avisos?tipo=XPTO", admin, 400);
        api.get("/whatsapp/avisos?de=2026-03-12&ate=2026-03-10", admin, 400);
        api.get("/whatsapp/avisos?ate=%2B999999999-12-31", admin, 400);

        // Mesma data em várias linhas: o desempate pelo id não repete nem pula entre as páginas.
        Instant mesma = Instant.parse("2026-04-01T12:00:00Z");
        for (int i = 0; i < 3; i++) {
            linha(admin, um, "DEPOIS", "ENTREGUE", null, null, mesma);
        }
        List<String> vistos = new ArrayList<>();
        for (int p = 0; p < 3; p++) {
            JsonNode pagina = api.get("/whatsapp/avisos?tipo=DEPOIS&tamanho=1&pagina=" + p, admin, 200);
            assertThat(pagina.path("total").asLong()).isEqualTo(3);
            vistos.add(pagina.path("itens").get(0).path("id").asString());
        }
        assertThat(vistos).doesNotHaveDuplicates();
    }

    @Test
    void totaisSaoDoMesCorrenteEIgnoramOsFiltros() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Totais");
        Instant inicioDoMes = LocalDate.now(Fuso.BRASILIA).withDayOfMonth(1).atStartOfDay(Fuso.BRASILIA).toInstant();
        for (String situacao : List.of("ENVIADO", "ENTREGUE", "LIDO", "FALHOU", "CANCELADO", "PENDENTE")) {
            linha(admin, aluno, "ANTES", situacao, null, null, Instant.now());
        }
        linha(admin, aluno, "ANTES", "LIDO", null, null, inicioDoMes.minus(1, ChronoUnit.MINUTES));

        JsonNode mes = api.get("/whatsapp/avisos?situacao=PENDENTE", admin, 200).path("mes");

        assertThat(mes.path("enviados").asLong()).isEqualTo(3);
        assertThat(mes.path("lidos").asLong()).isEqualTo(1);
        assertThat(mes.path("comFalha").asLong()).isEqualTo(1);
    }

    @Test
    void outraConsultoriaNaoVeNada() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Isolado");
        linha(admin, aluno, "ANTES", "LIDO", null, null, Instant.now());
        JsonNode outra = novaConsultoria();

        JsonNode pagina = api.get("/whatsapp/avisos", outra, 200);

        assertThat(pagina.path("total").asLong()).isZero();
        assertThat(pagina.path("mes").path("enviados").asLong()).isZero();
        api.get("/whatsapp/avisos?alunoId=" + aluno, outra, 404);
        api.get("/alunos/" + aluno + "/avisos-pelo-whatsapp", outra, 404);
    }

    @Test
    void comATravaListaTotaisFiltroEFichaSoDosProprios() throws Exception {
        JsonNode travado = membro(Set.of("WHATSAPP_ALTERAR", "ALUNO_LER"), true);
        UUID meu = UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno Próprio Fictício",
                "responsavelId", travado.path("usuario").path("id").asString()), 200).path("id").asString());
        UUID alheio = api.criarAluno(admin, "Aluno Alheio Fictício");
        linha(admin, meu, "COMPROMISSO_NOVO", "LIDO", null, null, Instant.now());
        linha(admin, alheio, "COMPROMISSO_NOVO", "LIDO", null, null, Instant.now());
        linha(admin, alheio, "COMPROMISSO_CANCELADO", "FALHOU", null, "META_190", Instant.now());

        JsonNode pagina = api.get("/whatsapp/avisos", travado, 200);

        assertThat(pagina.path("total").asLong()).isEqualTo(1);
        assertThat(pagina.path("itens").get(0).path("alunoId").asString()).isEqualTo(meu.toString());
        assertThat(pagina.path("mes").path("enviados").asLong()).isEqualTo(1);
        assertThat(pagina.path("mes").path("comFalha").asLong()).isZero();
        api.get("/whatsapp/avisos?alunoId=" + alheio, travado, 404);
        api.get("/alunos/" + alheio + "/avisos-pelo-whatsapp", travado, 404);
        api.get("/alunos/" + meu + "/avisos-pelo-whatsapp", travado, 200);
    }

    @Test
    void semFinanceiroLerOAvisoDeCobrancaNaoApareceNemConta() throws Exception {
        Set<String> semFinanceiro = Set.of("WHATSAPP_ALTERAR", "ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR");
        Set<String> comFinanceiro = Set.of("WHATSAPP_ALTERAR", "ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR", "FINANCEIRO_LER");
        JsonNode sem = membro(semFinanceiro, false);
        JsonNode com = membro(comFinanceiro, false);
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Cobrança");
        UUID soCobranca = api.criarAluno(admin, "Aluno Fictício Só Cobrança");
        // O compromisso é o mais antigo: o "último aviso" de quem não vê cobrança tem de pular as três mais novas.
        Instant agora = Instant.now();
        linha(admin, aluno, "COMPROMISSO_NOVO", "LIDO", null, null, agora.minusSeconds(40));
        linha(admin, aluno, "ANTES", "LIDO", null, null, agora.minusSeconds(30));
        linha(admin, aluno, "NO_DIA", "FALHOU", null, "META_190", agora.minusSeconds(20));
        linha(admin, aluno, "DEPOIS", "CANCELADO", "EXPIRADO", null, agora.minusSeconds(10));
        linha(admin, soCobranca, "DEPOIS", "ENVIADO", null, null, agora);

        JsonNode pagina = api.get("/whatsapp/avisos?tamanho=1", sem, 200);
        assertThat(pagina.path("total").asLong()).isEqualTo(1);
        assertThat(pagina.path("itens").get(0).path("tipo").asString()).isEqualTo("COMPROMISSO_NOVO");
        assertThat(pagina.path("mes").path("enviados").asLong()).isEqualTo(1);
        assertThat(pagina.path("mes").path("lidos").asLong()).isEqualTo(1);
        assertThat(pagina.path("mes").path("comFalha").asLong()).isZero();
        assertThat(api.get("/whatsapp/avisos?pagina=1&tamanho=1", sem, 200).path("itens").size()).isZero();
        assertThat(api.get("/whatsapp/avisos?tipo=ANTES", sem, 200).path("total").asLong()).isZero();
        assertThat(api.get("/whatsapp/avisos?alunoId=" + soCobranca, sem, 200).path("total").asLong()).isZero();
        assertThat(api.get("/alunos/" + aluno + "/avisos-pelo-whatsapp", sem, 200).path("ultimoAviso").path("tipo")
                .asString()).isEqualTo("COMPROMISSO_NOVO");
        assertThat(api.get("/alunos/" + soCobranca + "/avisos-pelo-whatsapp", sem, 200).path("ultimoAviso").isNull())
                .isTrue();
        JsonNode exportados = api.get("/alunos/" + aluno + "/exportacao", sem, 200).path("avisosPeloWhatsApp")
                .path("envios");
        assertThat(exportados.size()).isEqualTo(1);
        assertThat(exportados.get(0).path("tipo").asString()).isEqualTo("COMPROMISSO_NOVO");
        assertThat(api.get("/alunos/" + aluno + "/exportacao", sem, 200).path("secoesOmitidas").toString())
                .contains("avisosPeloWhatsApp.cobranca");

        JsonNode completa = api.get("/whatsapp/avisos", com, 200);
        assertThat(completa.path("total").asLong()).isEqualTo(5);
        assertThat(completa.path("mes").path("enviados").asLong()).isEqualTo(3);
        assertThat(completa.path("mes").path("lidos").asLong()).isEqualTo(2);
        assertThat(completa.path("mes").path("comFalha").asLong()).isEqualTo(1);
        assertThat(api.get("/alunos/" + aluno + "/avisos-pelo-whatsapp", com, 200).path("ultimoAviso").path("tipo")
                .asString()).isEqualTo("DEPOIS");
        assertThat(api.get("/alunos/" + aluno + "/exportacao", com, 200).path("avisosPeloWhatsApp").path("envios").size())
                .isEqualTo(4);
    }

    @Test
    void semAPermissaoDoWhatsAppOuDeVerAlunosE403() throws Exception {
        AlunoDeTeste aluno = alunoComTelefone(admin, "Aluno Fictício Permissão");
        for (JsonNode quem : List.of(membro(Set.of("ALUNO_LER"), false), membro(Set.of("WHATSAPP_ALTERAR"), false),
                aluno.login())) {
            api.get("/whatsapp/avisos", quem, 403);
            api.get("/alunos/" + aluno.id() + "/avisos-pelo-whatsapp", quem, 403);
        }
    }

    @Test
    void aFichaDizSeOAlunoLigouEQualFoiOUltimoAviso() throws Exception {
        AlunoDeTeste aluno = alunoComTelefone(admin, "Aluna Fictícia Ficha");
        String caminho = "/alunos/" + aluno.id() + "/avisos-pelo-whatsapp";
        JsonNode antes = api.get(caminho, admin, 200);
        assertThat(antes.path("ligado").asBoolean()).isFalse();
        assertThat(antes.path("ultimoAviso").isNull()).isTrue();

        conectar(admin, token);
        autorizar(aluno, true, 200);
        linha(admin, aluno.id(), "ANTES", "LIDO", null, null, Instant.now().minusSeconds(60));
        linha(admin, aluno.id(), "NO_DIA", "CANCELADO", "EXPIRADO", null, Instant.now());
        JsonNode depois = api.get(caminho, admin, 200);

        assertThat(depois.path("ligado").asBoolean()).isTrue();
        assertThat(depois.path("ultimoAviso").path("tipo").asString()).isEqualTo("NO_DIA");
        assertThat(depois.path("ultimoAviso").path("motivo").asString()).isEqualTo("Passou do prazo de envio");
        assertThat(depois.toString()).doesNotContain(aluno.telefone(), aluno.destino());
    }

    private long total(String consulta) throws Exception {
        return api.get("/whatsapp/avisos" + consulta, admin, 200).path("total").asLong();
    }

    private JsonNode membro(Set<String> permissoes, boolean soProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** Uma linha da fila direto no banco; o pendente fica para amanhã, para nenhum job o enviar. */
    private void linha(JsonNode quem, UUID aluno, String tipo, String situacao, String motivo, String codigoErro,
                       Instant criadoEm) {
        jdbc.update("insert into whatsapp_envio (id, consultoria_id, aluno_id, tipo, referencia_id, situacao, motivo, "
                        + "codigo_erro, id_externo, criado_em, proxima_tentativa) "
                        + "values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now() + interval '1 day')",
                UUID.randomUUID(), consultoriaDe(quem), aluno, tipo, UUID.randomUUID(), situacao, motivo, codigoErro,
                "wamid." + UUID.randomUUID(), OffsetDateTime.ofInstant(criadoEm, ZoneOffset.UTC));
    }
}
