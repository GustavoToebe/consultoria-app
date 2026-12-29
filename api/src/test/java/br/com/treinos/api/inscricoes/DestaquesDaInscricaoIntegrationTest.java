package br.com.treinos.api.inscricoes;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Perguntas em destaque: escolha, filtro (com páginas e contagens), pergunta retirada, indicadores, permissão e isolamento. */
class DestaquesDaInscricaoIntegrationTest extends CrmDoDiaTesteBase {

    private static final Map<String, Object> ACADEMIA = Map.of("id", "academia", "tipo", "ESCOLHA_UNICA",
            "rotulo", "Academia fictícia", "opcoes", List.of(Map.of("id", "a", "rotulo", "Opção A"),
                    Map.of("id", "b", "rotulo", "Opção B")));
    private static final Map<String, Object> SONO = Map.of("id", "sono", "tipo", "SIM_NAO", "rotulo", "Dorme bem?");
    private static final Map<String, Object> LIVRE = Map.of("id", "livre", "tipo", "TEXTO", "rotulo", "Livre");

    private JsonNode publicar(JsonNode q, Object... perguntas) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", q.path("nome").asString());
        corpo.put("conteudo", Map.of("instrucoes", List.of(), "secoes", List.of(Map.of(
                "uid", q.path("rascunho").path("secoes").get(0).path("uid").asString(), "titulo", "Sobre você",
                "perguntas", List.of(perguntas)))));
        corpo.put("versao", q.path("versao").asLong());
        JsonNode salvo = api.put("/questionarios/" + q.path("id").asString(), admin, corpo, 200);
        return api.post("/questionarios/" + q.path("id").asString() + "/publicar", admin,
                Map.of("versao", salvo.path("versao").asLong(), "confirmarAvisos", true), 200);
    }

    /** Publica o formulário como padrão, abre o link dele e devolve o questionário. */
    private JsonNode formulario() throws Exception {
        JsonNode q = api.post("/questionarios", admin,
                Map.of("nome", "Formulário fictício", "origem", "VAZIO", "finalidade", "INSCRICAO"), 200);
        publicar(q, ACADEMIA, SONO, LIVRE);
        api.post("/questionarios/" + q.path("id").asString() + "/padrao", admin, null, 200);
        codigo = abrirLink();
        return api.get("/questionarios/" + q.path("id").asString(), admin, 200);
    }

    private String inscrever(String nome, Map<String, Object> respostas) throws Exception {
        String versao = api.get("/publico/inscricoes/" + codigo, null, 200).path("perguntas").path("versaoId").asString();
        return inscrever(mapa("nome", nome, "whatsapp", "11987650001", "questionarioVersaoId", versao,
                "respostas", respostas));
    }

    private JsonNode escolher(List<String> ids, int status) throws Exception {
        return api.put("/inscricoes/destaques", admin, Map.of("perguntaIds", ids), status);
    }

    private List<String> filtradas(String consulta) throws Exception {
        return textos(api.get("/inscricoes?situacao=TODAS&" + consulta, admin, 200).path("itens"), "nome");
    }

    @Test
    void escolhaFiltroPaginasPerguntaRetiradaEIndicadores() throws Exception {
        JsonNode q = formulario();
        // As inscrições chegam antes do destaque: vale para as antigas.
        inscrever("Ana fictícia", Map.of("academia", "a", "sono", true, "livre", "texto fictício"));
        inscrever("Bia fictícia", Map.of("academia", "b", "sono", false));
        inscrever("Caio fictício", Map.of());
        inscrever("Duda fictícia", Map.of("academia", "a"));

        JsonNode disponiveis = api.get("/inscricoes/destaques", admin, 200);
        assertThat(textos(disponiveis.path("disponiveis"), "perguntaId")).contains("academia", "sono").doesNotContain("livre");
        assertThat(escolher(List.of("livre"), 422).path("codigo").asString()).isEqualTo("DESTAQUE_INVALIDO");
        escolher(List.of("academia", "academia"), 422);
        escolher(List.of("academia", "sono", "x", "y"), 400);
        JsonNode escolhidas = escolher(List.of("academia", "sono"), 200);
        escolher(List.of("academia", "sono"), 200);
        assertThat(textos(escolhidas.path("escolhidas"), "perguntaId")).containsExactly("academia", "sono");

        assertThat(filtradas("destaque=academia:a")).containsExactlyInAnyOrder("Ana fictícia", "Duda fictícia");
        assertThat(filtradas("destaque=academia:a&destaque=academia:b")).hasSize(3);
        assertThat(filtradas("destaque=academia:a&destaque=sono:sim")).containsExactly("Ana fictícia");
        assertThat(filtradas("destaque=sono:nao")).containsExactly("Bia fictícia");
        assertThat(filtradas("destaque=academia:SEM_RESPOSTA")).containsExactly("Caio fictício");
        JsonNode segunda = api.get("/inscricoes?destaque=academia:a&tamanho=1&pagina=1", admin, 200);
        assertThat(segunda.path("total").asLong()).isEqualTo(2);
        assertThat(segunda.path("itens")).hasSize(1);
        assertThat(segunda.path("itens").get(0).path("destaques").get(0).path("texto").asString()).isEqualTo("Opção A");
        assertThat(api.get("/inscricoes/contagens?destaque=academia:a", admin, 200).path("todas").asLong()).isEqualTo(2);
        assertThat(api.get("/inscricoes?destaque=livre:x", admin, 400).path("codigo").asString()).isEqualTo("FILTRO_INVALIDO");

        JsonNode porResposta = api.get("/inscricoes/indicadores", admin, 200).path("porResposta");
        assertThat(textos(porResposta, "perguntaId")).containsExactly("academia", "sono");
        assertThat(porResposta.get(0).path("opcoes").valueStream()
                .filter(o -> "a".equals(o.path("valor").asString())).findFirst().orElseThrow()
                .path("entradas").asLong()).isEqualTo(2);

        // A pergunta sai do formulário: continua legível em quem respondeu e no filtro.
        publicar(api.get("/questionarios/" + q.path("id").asString(), admin, 200), SONO);
        JsonNode depois = api.get("/inscricoes/destaques", admin, 200).path("escolhidas").get(0);
        assertThat(depois.path("noFormulario").asBoolean()).isFalse();
        assertThat(depois.path("rotulo").asString()).isEqualTo("Academia fictícia");
        assertThat(depois.path("opcoes")).hasSize(2);
        assertThat(filtradas("destaque=academia:b")).containsExactly("Bia fictícia");
    }

    @Test
    void comATravaSoAsAceitasDosProprios() throws Exception {
        formulario();
        JsonNode travado = membroComPerfil(true, "ALUNO_LER", "ALUNO_SENSIVEL_LER", "INSCRICAO_LER");
        for (String nome : List.of("Dele fictício", "Alheio fictício")) {
            String id = inscrever(nome, Map.of("academia", "a"));
            api.post("/inscricoes/" + id + "/aceitar", admin,
                    mapa("convidar", false, "versao", versao(id), "semCobranca", true), 200);
        }
        banco.update("update aluno set responsavel_id = ?::uuid where id = (select aluno_id from inscricao "
                + "where nome = 'Dele fictício' and consultoria_id = (select consultoria_id from usuario where id = ?::uuid))",
                usuarioId(travado), usuarioId(travado));
        escolher(List.of("academia"), 200);

        assertThat(textos(api.get("/inscricoes?situacao=ACEITA&destaque=academia:a", travado, 200).path("itens"), "nome"))
                .containsExactly("Dele fictício");
        assertThat(api.get("/inscricoes/contagens?destaque=academia:a", travado, 200).path("todas").asLong()).isEqualTo(1);
        assertThat(textos(api.get("/inscricoes?situacao=ACEITA&passoPendente=true", travado, 200).path("itens"), "nome"))
                .containsExactly("Dele fictício");
        assertThat(api.get("/inscricoes/indicadores", travado, 200).path("porResposta").get(0).path("opcoes").valueStream()
                .filter(o -> "a".equals(o.path("valor").asString())).findFirst().orElseThrow()
                .path("entradas").asLong()).isEqualTo(1);
        // Segunda página do filtro de passo pendente.
        JsonNode segunda = api.get("/inscricoes?situacao=ACEITA&passoPendente=true&tamanho=1&pagina=1", admin, 200);
        assertThat(segunda.path("total").asLong()).isEqualTo(2);
        assertThat(segunda.path("itens")).hasSize(1);
    }

    @Test
    void respostaDaAceitaPedePermissaoSensivelEOutraConsultoriaNaoVe() throws Exception {
        formulario();
        String ana = inscrever("Ana fictícia", Map.of("academia", "a"));
        escolher(List.of("academia"), 200);
        api.post("/inscricoes/" + ana + "/aceitar", admin,
                mapa("convidar", false, "versao", versao(ana), "semCobranca", true), 200);
        assertThat(filtradas("destaque=academia:a")).containsExactly("Ana fictícia");

        JsonNode membro = membro("ALUNO_LER", "INSCRICAO_LER");
        assertThat(api.get("/inscricoes?situacao=ACEITA&destaque=academia:a", membro, 200).path("total").asLong()).isZero();
        JsonNode sem = api.get("/inscricoes?situacao=ACEITA&destaque=academia:SEM_RESPOSTA", membro, 200).path("itens");
        assertThat(sem.toString()).doesNotContain("Opção A");
        assertThat(api.get("/inscricoes/indicadores", membro, 200).path("porResposta")).isEmpty();
        api.put("/inscricoes/destaques", membro, Map.of("perguntaIds", List.of()), 403);

        JsonNode outro = api.novoTreinador();
        assertThat(api.get("/inscricoes/destaques", outro, 200).path("escolhidas")).isEmpty();
        api.get("/inscricoes?destaque=academia:a", outro, 400);
        api.put("/inscricoes/destaques", outro, Map.of("perguntaIds", List.of("academia")), 422);
    }
}
