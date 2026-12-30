package br.com.treinos.api.inscricoes;

import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Primeiros passos das aceitas e "Chamar de novo em" das desistentes. */
class DepoisDoAceiteEDaPerdaIntegrationTest extends CrmDoDiaTesteBase {

    @Autowired private InscricaoRetencao retencao;

    private JsonNode aceita() throws Exception {
        return api.get("/inscricoes?situacao=ACEITA", admin, 200).path("itens").get(0);
    }

    private long pendentes(JsonNode quem) throws Exception {
        return api.get("/inscricoes?situacao=ACEITA&passoPendente=true", quem, 200).path("total").asLong();
    }

    @Test
    void primeirosPassosSaemDoQueExisteERespeitamPermissao() throws Exception {
        String id = inscrever("Aluno fictício dos passos");
        api.post("/inscricoes/" + id + "/aceitar", admin,
                mapa("convidar", false, "versao", versao(id), "semCobranca", true), 200);
        UUID aluno = UUID.fromString(aceita().path("alunoId").asString());

        JsonNode passos = aceita().path("primeirosPassos");
        assertThat(textos(passos.path("passos"), "passo"))
                .containsExactly("ENTROU_NO_APP", "TREINO_PUBLICADO", "PRIMEIRO_TREINO");
        assertThat(passos.path("proximo").asString()).isEqualTo("ENTROU_NO_APP");
        assertThat(pendentes(admin)).isEqualTo(1);

        JsonNode login = api.convidarEEntrar(admin, aluno);
        assertThat(aceita().path("primeirosPassos").path("proximo").asString()).isEqualTo("TREINO_PUBLICADO");
        api.publicarTreino(admin, aluno, ApiDeTeste.treino().conteudo());
        assertThat(aceita().path("primeirosPassos").path("proximo").asString()).isEqualTo("PRIMEIRO_TREINO");

        // Sem ver treino nem registro, esses passos não aparecem e não contam como pendentes.
        JsonNode membro = membro("ALUNO_LER", "INSCRICAO_LER");
        JsonNode dele = api.get("/inscricoes?situacao=ACEITA", membro, 200).path("itens").get(0).path("primeirosPassos");
        assertThat(textos(dele.path("passos"), "passo")).containsExactly("ENTROU_NO_APP");
        assertThat(pendentes(membro)).isZero();

        String versaoDoPlano = api.get("/aluno/painel", login, 200).path("treino").path("versaoId").asString();
        banco.update("insert into sessao_concluida(id,consultoria_id,aluno_id,plano_versao_id,sessao_uid,data,concluida,resultado,"
                + "alterado_no_aparelho_em,criado_em,atualizado_em) select ?, consultoria_id, id, ?::uuid, ?, ?, true, "
                + "'COMPLETA', now(), now(), now() from aluno where id = ?", UUID.randomUUID(), versaoDoPlano, UUID.randomUUID(),
                LocalDate.now(Fuso.BRASILIA), aluno);
        JsonNode prontos = aceita().path("primeirosPassos");
        assertThat(prontos.path("proximo").isNull()).isTrue();
        assertThat(pendentes(admin)).isZero();
    }

    @Test
    void anamnesePedidaENoPassoEPedePermissao() throws Exception {
        JsonNode q = api.post("/questionarios", admin,
                Map.of("nome", "Anamnese fictícia", "origem", "VAZIO", "finalidade", "ANAMNESE"), 200);
        JsonNode salvo = api.put("/questionarios/" + q.path("id").asString(), admin, Map.of("nome", "Anamnese fictícia",
                "versao", q.path("versao").asLong(), "conteudo", Map.of("instrucoes", List.of(), "secoes", List.of(Map.of(
                        "uid", "s1", "titulo", "Geral", "perguntas",
                        List.of(Map.of("id", "t", "tipo", "TEXTO", "rotulo", "Pergunta fictícia")))))), 200);
        api.post("/questionarios/" + q.path("id").asString() + "/publicar", admin,
                Map.of("versao", salvo.path("versao").asLong(), "confirmarAvisos", true), 200);

        String id = inscrever("Aluno fictício da anamnese");
        api.post("/inscricoes/" + id + "/aceitar", admin, mapa("convidar", false, "versao", versao(id),
                "semCobranca", true, "anamneseQuestionarioId", q.path("id").asString()), 200);
        JsonNode login = api.convidarEEntrar(admin, UUID.fromString(aceita().path("alunoId").asString()));
        assertThat(aceita().path("primeirosPassos").path("proximo").asString()).isEqualTo("ANAMNESE_RESPONDIDA");

        // Sem ver a anamnese ou o dado sensível, o passo não aparece.
        for (JsonNode quem : List.of(membro("ALUNO_LER", "INSCRICAO_LER", "ALUNO_SENSIVEL_LER"),
                membro("ALUNO_LER", "INSCRICAO_LER"))) {
            JsonNode dele = api.get("/inscricoes?situacao=ACEITA", quem, 200).path("itens").get(0).path("primeirosPassos");
            assertThat(textos(dele.path("passos"), "passo")).doesNotContain("ANAMNESE_RESPONDIDA");
        }

        JsonNode anamnese = api.get("/aluno/anamnese", login, 200);
        api.post("/aluno/anamnese/" + anamnese.path("id").asString() + "/enviar", login, Map.of("questionarioVersaoId",
                anamnese.path("questionarioVersaoId").asString(), "respostas", Map.of()), 200);
        assertThat(aceita().path("primeirosPassos").path("proximo").asString()).isEqualTo("TREINO_PUBLICADO");
    }

    private JsonNode desistir(String id, String situacao, LocalDate chamar, int status) throws Exception {
        return api.post("/inscricoes/" + id + "/encerrar", admin, mapa("situacao", situacao, "motivo", "PRECO",
                "versao", versao(id), "chamarDeNovoEm", chamar.toString()), status);
    }

    @Test
    void chamarDeNovoApareceNoDiaNaoReabreSozinhaENaoEstendeARetencao() throws Exception {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        String id = inscrever("Desistente fictício");
        assertThat(desistir(id, "DESISTIU", hoje, 422).path("codigo").asString()).isEqualTo("INSCRICAO_INVALIDA");
        desistir(id, "DESISTIU", hoje.plusDays(180), 422);
        desistir(id, "RECUSADA", hoje.plusDays(10), 422);
        assertThat(desistir(id, "DESISTIU", hoje.plusDays(10), 200).path("chamarDeNovoEm").asString())
                .isEqualTo(hoje.plusDays(10).toString());
        assertThat(api.get("/inscricoes/para-fazer", admin, 200).path("total").asLong()).isZero();

        banco.update("update inscricao set chamar_de_novo_em = ? where id = ?::uuid", java.sql.Date.valueOf(hoje), id);
        JsonNode item = api.get("/inscricoes/para-fazer", admin, 200).path("itens").get(0);
        assertThat(item.path("motivo").asString()).isEqualTo("CHAMAR_DE_NOVO");
        assertThat(item.path("acao").asString()).isEqualTo("REABRIR_E_CHAMAR");
        assertThat(item.path("motivoEncerramento").asString()).isEqualTo("PRECO");
        assertThat(detalhe(id).path("situacao").asString()).isEqualTo("DESISTIU");
        assertThat(api.get("/inscricoes/para-fazer", api.novoTreinador(), 200).path("total").asLong()).isZero();

        JsonNode reaberta = api.post("/inscricoes/" + id + "/reabrir", admin,
                mapa("motivo", "Voltar a falar", "versao", versao(id)), 200);
        assertThat(reaberta.path("chamarDeNovoEm").isNull()).isTrue();

        desistir(id, "DESISTIU", hoje.plusDays(10), 200);
        envelhecer(id, Duration.ofDays(181));
        retencao.limpar(Instant.now().minus(InscricaoRetencao.PRAZO));
        api.get("/inscricoes/" + id, admin, 404);
    }
}
