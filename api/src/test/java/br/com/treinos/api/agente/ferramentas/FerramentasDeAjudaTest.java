package br.com.treinos.api.agente.ferramentas;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** A busca na Ajuda com perguntas reais, sobre o arquivo gerado de {@code conteudo.ts}; sem Spring nem provedor de IA. */
class FerramentasDeAjudaTest {

    private final JsonMapper json = JsonMapper.builder().build();

    private JsonNode buscar(Set<String> desligados, String busca, String guia) {
        var entrada = json.createObjectNode().put("busca", busca);
        if (guia != null) entrada.put("guia", guia);
        var ferramenta = new FerramentasDeAjuda(json, desligados).ferramentas().getFirst();
        JsonNode r = ferramenta.executor().executar(entrada, new ContextoDoAgente(null, ""));
        assertThat(r.toString().length()).as("tamanho do resultado de: %s", busca).isLessThan(8_000);
        return r;
    }

    private List<String> achados(String busca) {
        List<String> l = new ArrayList<>();
        buscar(Set.of(), busca, null).path("resultados")
                .forEach(t -> l.add(t.path("guia").asText() + "/" + t.path("titulo").asText()));
        return l;
    }

    @Test
    void perguntasReaisAchamOTopicoCerto() {
        assertThat(achados("Como funciona a Gamificação?")).first().isEqualTo("treinador/Gamificação");
        assertThat(achados("gamificacao niveis")).contains("treinador/Gamificação", "aluno/Elo e XP");
        assertThat(achados("patente")).contains("aluno/Elo e XP").doesNotContain("treinador/Criar uma automação");
        assertThat(achados("como mando o acesso pro aluno?")).anyMatch(a -> a.contains("acesso"));
        assertThat(achados("o que o aluno vê no treino?")).isNotEmpty().allMatch(a -> a.startsWith("aluno/"));
        assertThat(achados("como crio um desafio?")).first().isEqualTo("treinador/Campeonatos");
        assertThat(achados("como crio uma automação?")).first().isEqualTo("treinador/Criar uma automação");
        assertThat(achados("onde mudo a logo")).first().isEqualTo("treinador/Marca e logo");
        assertThat(achados("não estou achando as tags")).contains("treinador/Tags dos alunos");
    }

    @Test
    void oQueNaoExisteVoltaVazio() {
        var r = buscar(Set.of(), "como funciona o banco de horas?", null);

        assertThat(r.path("resultados")).isEmpty();
        assertThat(r.path("observacao").asText()).contains("Nada na ajuda");
    }

    @Test
    void recursoDesligadoNaoSaiNaAjudaEVaiNomeado() {
        assertThat(achados("google agenda")).anyMatch(a -> a.endsWith("/Google Agenda"));

        var r = buscar(Set.of("googleAgenda", "dominioDeEmail"), "google agenda", null);

        assertThat(r.path("resultados").toString()).doesNotContain("Conectar ao Google");
        assertThat(r.path("desligadoNestaInstalacao").toString()).contains("Google Agenda", "domínio de e-mail");
        assertThat(buscar(Set.of("contratos"), "contrato digital assinar", "TREINADOR").path("resultados").toString())
                .doesNotContain("Contratos digitais");
    }

    @Test
    void mensagensDoWhatsAppDesligadasNemNomeadas() {
        assertThat(achados("prazo de 24 horas mensagens whatsapp")).contains("treinador/O prazo de 24 horas");

        var r = buscar(Set.of("whatsappConversas"), "prazo de 24 horas mensagens whatsapp", null);

        assertThat(r.toString()).doesNotContain("O prazo de 24 horas", "Mensagens (WhatsApp)", "desligadoNestaInstalacao");
    }

    @Test
    void guiaPedidoFiltra() {
        var r = buscar(Set.of(), "ranking", "ALUNO");

        assertThat(r.path("resultados")).isNotEmpty();
        r.path("resultados").forEach(t -> assertThat(t.path("guia").asText()).isEqualTo("aluno"));
    }
}
