package br.com.treinos.api.pagamentos;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * A mensalidade cobrada pela Kiwify nunca conta para a pausa automática, para o aviso prévio dela nem para o {@code avisoDePausa}
 * do "Meu plano" (se o webhook se perder, quem pagou seria pausado); continua no aviso ao treinador (pendência {@code ATRASO}) e
 * nos inadimplentes. Herda o contexto da Kiwify ligada (Kiwify de mentira). Dados fictícios; cada teste cria a própria consultoria.
 */
@AutoConfigureMockMvc
class PausaAutomaticaSemKiwifyIntegrationTest extends KiwifyDeTeste {

    @Autowired private PausaAutomaticaDeAcesso pausa;

    private void ligarPausaEAviso(Conta conta) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("ligado", false);
        corpo.put("diasAntes", 3);
        corpo.put("noDia", true);
        corpo.put("diasDepois", 3);
        corpo.put("atrasoAvisoLigado", true);
        corpo.put("atrasoAvisoDias", 3);
        corpo.put("pausaAutomaticaLigada", true);
        corpo.put("pausaAutomaticaDias", 10);
        api.put("/financeiro/lembretes", conta.login(), corpo, 200);
    }

    private String motivo(UUID aluno) {
        return jdbc.queryForObject("select acesso_desativado_motivo from aluno where id = ?", String.class, aluno);
    }

    private List<String> marcos(UUID aluno) {
        return jdbc.queryForList("select marco from aviso_de_atraso where aluno_id = ? order by criado_em", String.class, aluno);
    }

    @Test
    void soAVencidaDaKiwifyNaoAvisaNemPausaEAComumSim() throws Exception {
        Conta conta = novaConta();
        ligarPausaEAviso(conta);
        Assinante assinante = novoAssinante(conta);
        UUID aluno = assinante.aluno();
        JsonNode sessao = api.convidarEEntrar(conta.login(), aluno);
        // A mensalidade da Kiwify vencida há 20 dias, bem além do limite de 10.
        jdbc.update("update cobranca_aluno set vencimento = ?::date where id = ?", hoje.minusDays(20).toString(), assinante.cobranca());
        assertThat(cobrancasDe(conta, aluno, "ABERTA").get(0).get("cobrancaAutomatica").asString()).isEqualTo("KIWIFY");

        pausa.rodarNa(conta.consultoria(), hoje);
        pausa.rodarNa(conta.consultoria(), hoje.plusDays(5));
        assertThat(marcos(aluno)).as("nem aviso prévio").isEmpty();
        assertThat(motivo(aluno)).as("nem pausa").isNull();
        assertThat(api.get("/aluno/financeiro", sessao, 200).get("avisoDePausa").isNull()).isTrue();

        // Ela continua no aviso ao treinador e nos inadimplentes.
        JsonNode pendencias = api.get("/financeiro/pendencias-de-cobranca", conta.login(), 200);
        List<String> tipos = new ArrayList<>();
        pendencias.get("itens").forEach(i -> {
            if (i.get("alunoId").asString().equals(aluno.toString())) {
                tipos.add(i.get("tipo").asString());
            }
        });
        assertThat(tipos).containsExactly("ATRASO");
        assertThat(api.get("/financeiro/inadimplentes/por-aluno", conta.login(), 200).toString()).contains(aluno.toString());
        assertThat(api.get("/financeiro/inadimplentes", conta.login(), 200).toString()).contains(assinante.cobranca().toString());

        // Uma vencida comum (avulsa) também há 20 dias: essa conta. Aviso hoje (tardio), pausa 3 dias depois.
        api.post("/financeiro/cobrancas-avulsas", conta.login(), Map.of("pedidoId", UUID.randomUUID().toString(),
                "alunoIds", List.of(aluno.toString()), "descricao", "Cobrança fictícia", "valorCentavos", 5_000,
                "primeiroVencimento", hoje.plusDays(1).toString(), "parcelas", 1), 201);
        UUID avulsa = jdbc.queryForObject("select id from cobranca_aluno where aluno_id = ? and tipo = 'AVULSA'", UUID.class, aluno);
        jdbc.update("update cobranca_aluno set vencimento = ?::date where id = ?", hoje.minusDays(20).toString(), avulsa);

        pausa.rodarNa(conta.consultoria(), hoje);
        assertThat(jdbc.queryForList("select cobranca_id from aviso_de_atraso where aluno_id = ? and marco = 'PAUSA_AVISO_PREVIO'",
                UUID.class, aluno)).as("o aviso é da avulsa, nunca da Kiwify").containsExactly(avulsa);
        JsonNode aviso = api.get("/aluno/financeiro", sessao, 200).get("avisoDePausa");
        assertThat(aviso.get("valorCentavos").asLong()).isEqualTo(5_000);
        assertThat(aviso.get("pausaEm").asString()).isEqualTo(hoje.plusDays(3).toString());

        pausa.rodarNa(conta.consultoria(), hoje.plusDays(3));
        assertThat(motivo(aluno)).isEqualTo("ATRASO");
    }

    @Test
    void quitarAOutraCobrancaReativaMesmoComUmaVencidaDaKiwifyAindaAberta() throws Exception {
        Conta conta = novaConta();
        ligarPausaEAviso(conta);
        Assinante assinante = novoAssinante(conta);
        UUID aluno = assinante.aluno();
        api.convidarEEntrar(conta.login(), aluno);
        jdbc.update("update cobranca_aluno set vencimento = ?::date where id = ?", hoje.minusDays(20).toString(), assinante.cobranca());
        api.post("/financeiro/cobrancas-avulsas", conta.login(), Map.of("pedidoId", UUID.randomUUID().toString(),
                "alunoIds", List.of(aluno.toString()), "descricao", "Cobrança fictícia", "valorCentavos", 5_000,
                "primeiroVencimento", hoje.plusDays(1).toString(), "parcelas", 1), 201);
        UUID avulsa = jdbc.queryForObject("select id from cobranca_aluno where aluno_id = ? and tipo = 'AVULSA'", UUID.class, aluno);
        jdbc.update("update cobranca_aluno set vencimento = ?::date where id = ?", hoje.minusDays(20).toString(), avulsa);
        pausa.rodarNa(conta.consultoria(), hoje);
        pausa.rodarNa(conta.consultoria(), hoje.plusDays(3));
        assertThat(motivo(aluno)).isEqualTo("ATRASO");

        // Pagar a comum reativa: a vencida da Kiwify (webhook que o app não controla) não segura a pausa.
        long versao = jdbc.queryForObject("select versao from cobranca_aluno where id = ?", Long.class, avulsa);
        api.post("/cobrancas/" + avulsa + "/baixa-manual", conta.login(),
                Map.of("data", hoje.toString(), "forma", "PIX_DIRETO", "versao", versao), 200);
        assertThat(motivo(aluno)).as("reativado").isNull();
        assertThat(jdbc.queryForObject("select situacao from cobranca_aluno where id = ?", String.class, assinante.cobranca()))
                .as("a da Kiwify segue aberta e vencida").isEqualTo("ABERTA");
    }
}
