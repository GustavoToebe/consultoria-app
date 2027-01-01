package br.com.treinos.api.whatsapp;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.DataIntegrityViolationException;
import tools.jackson.databind.JsonNode;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * A conexão das conversas (Mensagens, PR 1) com a Meta de mentira: só o Administrador, uma consultoria não vê nem toma o número
 * da outra, o token e o número nunca aparecem em resposta, auditoria ou log, o {@code account_update} muda só a conexão certa e o
 * banco não deixa conversa nem mensagem apontar para outra consultoria.
 */
@ExtendWith(OutputCaptureExtension.class)
class ConversasConexaoIntegrationTest extends WhatsAppIntegrationTestBase {

    private static final String ROTA = "/whatsapp/conversas/conexao";
    private static final String EXIBICAO = "+55 45 90000-1234";

    private Map<String, Object> pedido(String numero, String conta, String accessToken, Long versao) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("phoneNumberId", numero);
        corpo.put("wabaId", conta);
        corpo.put("accessToken", accessToken);
        if (versao != null) {
            corpo.put("versao", versao);
        }
        return corpo;
    }

    private JsonNode ligar(JsonNode quem, String numero, String conta) throws Exception {
        META.numeroNaConta(numero, EXIBICAO);
        return api.put(ROTA, quem, pedido(numero, conta, token, null), 200);
    }

    @Test
    void conectaEDesconectaSemDevolverNemRegistrarOTokenEONumero(CapturedOutput saida) throws Exception {
        UUID consultoria = consultoriaDe(admin);
        assertThat(api.get("/eu", admin, 200).path("whatsappConversasHabilitado").asBoolean()).isTrue();
        JsonNode antes = api.get(ROTA, admin, 200);
        assertThat(antes.path("situacao").asString()).isEqualTo("NAO_CONECTADA");
        assertThat(antes.path("conexaoManual").asBoolean()).isTrue();

        String numero = idDaMeta();
        String conta = idDaMeta();
        JsonNode ligada = ligar(admin, numero, conta);
        assertThat(ligada.path("situacao").asString()).isEqualTo("CONECTADA");
        assertThat(ligada.path("numeroExibicao").asString()).isEqualTo(EXIBICAO);
        assertThat(ligada.toString()).doesNotContain(token).doesNotContain("v1:");
        assertThat(api.get(ROTA, admin, 200).toString()).doesNotContain(token).doesNotContain("v1:");
        assertThat(META.chamadasDe(token)).extracting(MetaFalsa.Chamada::metodo).containsExactly("GET", "POST");
        assertThat(META.chamadasDe(token).get(1).caminho()).endsWith("/" + conta + "/subscribed_apps");
        // A prova de que o token é do nosso aplicativo vai nas duas chamadas (HMAC do token com o app secret).
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("segredo-do-app-so-de-teste".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String prova = "appsecret_proof=" + HexFormat.of().formatHex(mac.doFinal(token.getBytes(StandardCharsets.UTF_8)));
        assertThat(META.chamadasDe(token).get(0).caminho()).endsWith("&" + prova);
        assertThat(META.chamadasDe(token).get(1).corpo()).isEqualTo(prova);
        assertThat((String) conversasDe(admin).get("token_cifrado")).startsWith("v1:conversas:").doesNotContain(token);

        api.delete(ROTA + "?versao=" + (ligada.path("versao").asLong() + 7), admin, 409);
        api.delete(ROTA + "?versao=" + ligada.path("versao").asLong(), admin, 204);
        api.delete(ROTA, admin, 204);
        JsonNode desligada = api.get(ROTA, admin, 200);
        assertThat(desligada.path("situacao").asString()).isEqualTo("DESCONECTADA");
        assertThat(desligada.path("motivo").asString()).isEqualTo("PELO_APP");
        assertThat(conversasDe(admin).get("token_cifrado")).isNull();
        assertThat(auditorias(consultoria, "WHATSAPP_CONVERSAS_CONECTADO")).isEqualTo(1);
        assertThat(auditorias(consultoria, "WHATSAPP_CONVERSAS_REMOVIDO")).isEqualTo(1);
        // Sem DELETE na Meta: a mesma conta pode servir os avisos.
        assertThat(META.chamadasDe(token)).extracting(MetaFalsa.Chamada::metodo).containsExactly("GET", "POST");

        for (String segredo : new String[] {token, "90000-1234"}) {
            assertThat(jdbc.queryForObject("select count(*) from auditoria a where a.consultoria_id = ? and a::text like ?",
                    Integer.class, consultoria, "%" + segredo + "%")).isZero();
            assertThat(saida.getAll()).doesNotContain(segredo);
        }
    }

    @Test
    void recusaOQueAMetaNaoConfirmaEAVersaoVelha() throws Exception {
        String numero = idDaMeta();
        String conta = idDaMeta();
        META.numeroNaConta(idDaMeta(), EXIBICAO);
        assertThat(api.put(ROTA, admin, pedido(numero, conta, token, null), 422).path("codigo").asString())
                .isEqualTo("WHATSAPP_CONEXAO_RECUSADA");
        META.numeroNaConta(numero, EXIBICAO);
        META.modo(MetaFalsa.Modo.TOKEN_INVALIDO);
        JsonNode recusada = api.put(ROTA, admin, pedido(numero, conta, token, null), 422);
        assertThat(recusada.toString()).doesNotContain(token);
        META.modo(MetaFalsa.Modo.OK);

        JsonNode curto = api.put(ROTA, admin, pedido(numero, conta, "curto demais", null), 422);
        assertThat(curto.path("codigo").asString()).isEqualTo("WHATSAPP_INVALIDO");
        assertThat(curto.toString()).doesNotContain("curto demais");
        // Caractere fora do ASCII (aspas curvas, reticências) é recusado aqui, antes de virar cabeçalho HTTP.
        api.put(ROTA, admin, pedido(numero, conta, token + "\u2026", null), 422);
        api.put(ROTA, admin, pedido("abc", conta, token, null), 422);
        api.put(ROTA, admin, pedido(numero, conta, token, 0L), 409);
        assertThat(api.get(ROTA, admin, 200).path("situacao").asString()).isEqualTo("NAO_CONECTADA");

        JsonNode ligada = api.put(ROTA, admin, pedido(numero, conta, token, null), 200);
        api.put(ROTA, admin, pedido(numero, conta, token, null), 409);
        assertThat(api.put(ROTA, admin, pedido(numero, conta, token, ligada.path("versao").asLong()), 200)
                .path("situacao").asString()).isEqualTo("CONECTADA");
    }

    @Test
    void soOAdministradorMesmoQueOutroPerfilTenhaAPermissao() throws Exception {
        JsonNode treinador = novaConsultoria();
        trocarPerfil(treinador, "Treinador");
        JsonNode comPermissao = novaConsultoria();
        trocarPerfil(comPermissao, "Treinador");
        jdbc.update("insert into perfil_permissao (perfil_id, codigo) select id, 'WHATSAPP_ALTERAR' from perfil "
                + "where consultoria_id = ? and nome = 'Treinador'", consultoriaDe(comPermissao));
        AlunoDeTeste aluno = alunoComTelefone(admin, "Aluno Fictício Conversas " + UUID.randomUUID());

        for (JsonNode quem : new JsonNode[] {treinador, comPermissao, aluno.login()}) {
            api.get(ROTA, quem, 403);
            api.put(ROTA, quem, pedido(idDaMeta(), idDaMeta(), token, null), 403);
            api.delete(ROTA, quem, 403);
        }
        api.get(ROTA, null, 401);
        api.put(ROTA, null, pedido(idDaMeta(), idDaMeta(), token, null), 401);
        assertThat(META.chamadasDe(token)).isEmpty();
    }

    @Test
    void umaConsultoriaNaoVeNemTomaONumeroDaOutra() throws Exception {
        String numero = idDaMeta();
        String conta = idDaMeta();
        ligar(admin, numero, conta);
        JsonNode outro = novaConsultoria();

        assertThat(api.get(ROTA, outro, 200).path("situacao").asString()).isEqualTo("NAO_CONECTADA");
        api.delete(ROTA, outro, 204);
        JsonNode emUso = api.put(ROTA, outro, pedido(numero, conta, token, null), 409);
        assertThat(emUso.path("codigo").asString()).isEqualTo("WHATSAPP_NUMERO_EM_USO");
        assertThat(emUso.toString()).doesNotContain(consultoriaDe(admin).toString()).doesNotContain("90000");
        assertThat(api.get(ROTA, admin, 200).path("situacao").asString()).isEqualTo("CONECTADA");

        // Desconectado, o número fica livre.
        api.delete(ROTA, admin, 204);
        api.put(ROTA, outro, pedido(numero, conta, token, null), 200);
        assertThat(api.get(ROTA, admin, 200).path("situacao").asString()).isEqualTo("DESCONECTADA");
    }

    @Test
    void contaRemovidaPeloCelularApagaOTokenSoDaContaCerta(CapturedOutput saida) throws Exception {
        String conta = idDaMeta();
        ligar(admin, idDaMeta(), conta);
        JsonNode outro = novaConsultoria();
        ligar(outro, idDaMeta(), idDaMeta());
        long agora = Instant.now().getEpochSecond();
        // Formato do PARTNER_REMOVED: entry.id é o parceiro e a conta vem em waba_info.
        String aviso = contaAtualizada(idDaMeta(), agora + 5, "PARTNER_REMOVED", ",\"waba_info\":{\"waba_id\":\"" + conta + "\"},"
                + "\"disconnection_info\":{\"reason\":\"PRIMARY_INACTIVITY\",\"initiated_by\":\"SYSTEM\"},\"phone_number\":\"5545900001234\"");

        assertThat(avisar(aviso, "outro-segredo")).isEqualTo(401);
        assertThat(conversasDe(admin).get("situacao")).isEqualTo("CONECTADA");
        assertThat(avisar(aviso)).isEqualTo(200);

        Map<String, Object> linha = conversasDe(admin);
        assertThat(linha.get("situacao")).isEqualTo("DESCONECTADA");
        assertThat(linha.get("motivo")).isEqualTo("PRIMARY_INACTIVITY");
        assertThat(linha.get("token_cifrado")).isNull();
        assertThat(conversasDe(outro).get("situacao")).isEqualTo("CONECTADA");
        // Repetido (a Meta reentrega) e conta desconhecida: 200 sem mudar nada.
        assertThat(avisar(aviso)).isEqualTo(200);
        assertThat(avisar(contaAtualizada(idDaMeta(), agora + 6, "ACCOUNT_DELETED", ""))).isEqualTo(200);
        assertThat(conversasDe(admin)).isEqualTo(linha);
        assertThat(conversasDe(outro).get("situacao")).isEqualTo("CONECTADA");
        // Sem token, um "reconectou" atrasado não reacende a conexão.
        assertThat(avisar(contaAtualizada(conta, agora + 9, "ACCOUNT_RECONNECTED", ""))).isEqualTo(200);
        assertThat(conversasDe(admin).get("situacao")).isEqualTo("DESCONECTADA");
        assertThat(saida.getAll()).doesNotContain("5545900001234");
    }

    @Test
    void numeroRemovidoNaoDerrubaOutroNumeroDaMesmaConta() throws Exception {
        String conta = idDaMeta();
        // Celular que existe sem o nono dígito (depois do 9 vem 6 a 9).
        String meu = idDaMeta();
        META.numeroNaConta(meu, "+55 45 98000-1234");
        api.put(ROTA, admin, pedido(meu, conta, token, null), 200);
        JsonNode outro = novaConsultoria();
        String numeroDoOutro = idDaMeta();
        META.numeroNaConta(numeroDoOutro, "+55 45 90000-5678");
        api.put(ROTA, outro, pedido(numeroDoOutro, conta, token, null), 200);
        long agora = Instant.now().getEpochSecond();

        // A Meta manda o número só com dígitos, e o brasileiro pode vir sem o nono.
        assertThat(avisar(contaAtualizada(idDaMeta(), agora + 5, "PARTNER_REMOVED", ",\"waba_info\":{\"waba_id\":\"" + conta
                + "\"},\"phone_number\":\"554580001234\""))).isEqualTo(200);

        assertThat(conversasDe(admin).get("situacao")).isEqualTo("DESCONECTADA");
        assertThat(conversasDe(outro).get("situacao")).isEqualTo("CONECTADA");
        assertThat(conversasDe(outro).get("token_cifrado")).isNotNull();
    }

    @Test
    void tokenDeOutroAplicativoNaoConecta() throws Exception {
        String numero = idDaMeta();
        META.numeroNaConta(numero, EXIBICAO);
        META.responder("appsecret_proof=", 400,
                "{\"error\":{\"message\":\"Invalid appsecret_proof provided in the API argument\",\"code\":100}}");

        assertThat(api.put(ROTA, admin, pedido(numero, idDaMeta(), token, null), 422).path("codigo").asString())
                .isEqualTo("WHATSAPP_CONEXAO_RECUSADA");
        assertThat(api.get(ROTA, admin, 200).path("situacao").asString()).isEqualTo("NAO_CONECTADA");
    }

    @Test
    void eventosDaContaForaDeOrdemEAntigosSaoIgnorados() throws Exception {
        String conta = idDaMeta();
        ligar(admin, idDaMeta(), conta);
        long agora = Instant.now().getEpochSecond();

        // De antes da conexão atual e evento que não interessa: nada muda.
        avisar(contaAtualizada(conta, agora - 3600, "ACCOUNT_DELETED", ""));
        avisar(contaAtualizada(conta, agora + 1, "VOLUME_BASED_PRICING_TIER_UPDATE", ""));
        assertThat(conversasDe(admin).get("situacao")).isEqualTo("CONECTADA");

        avisar(contaAtualizada(conta, agora + 10, "ACCOUNT_OFFBOARDED", ""));
        assertThat(conversasDe(admin).get("situacao")).isEqualTo("ATENCAO");
        assertThat(conversasDe(admin).get("token_cifrado")).isNotNull();
        avisar(contaAtualizada(conta, agora + 30, "ACCOUNT_RECONNECTED", ""));
        assertThat(conversasDe(admin).get("situacao")).isEqualTo("CONECTADA");
        // O desligamento anterior chegando depois não desfaz a reconexão.
        avisar(contaAtualizada(conta, agora + 20, "ACCOUNT_OFFBOARDED", ""));
        assertThat(conversasDe(admin).get("situacao")).isEqualTo("CONECTADA");
        avisar(contaAtualizada(conta, agora + 40, "ACCOUNT_RESTRICTION", ",\"restriction_info\":[]"));
        assertThat(conversasDe(admin).get("motivo")).isEqualTo("ACCOUNT_RESTRICTION");
    }

    @Test
    void oBancoNaoLigaConversaNemMensagemAOutraConsultoria() throws Exception {
        UUID minha = consultoriaDe(admin);
        UUID dono = UUID.fromString(admin.path("usuario").path("id").asString());
        JsonNode outro = novaConsultoria();
        UUID outra = consultoriaDe(outro);
        UUID meuAluno = api.criarAluno(admin, "Aluno Fictício Vínculo " + UUID.randomUUID());
        UUID alunoDeFora = api.criarAluno(outro, "Aluno Fictício De Fora " + UUID.randomUUID());
        String sql = "insert into whatsapp_conversa (id, consultoria_id, phone_number_id, dono_id, contato_telefone, aluno_id) "
                + "values (?, ?, '12345', ?, ?, ?)";
        UUID conversa = UUID.randomUUID();
        jdbc.update(sql, conversa, minha, dono, "5545900000001", meuAluno);

        assertThatThrownBy(() -> jdbc.update(sql, UUID.randomUUID(), minha, dono, "5545900000002", alunoDeFora))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(sql, UUID.randomUUID(), outra, dono, "5545900000003", null))
                .isInstanceOf(DataIntegrityViolationException.class);
        // Mesmo contato no mesmo número: uma conversa só.
        assertThatThrownBy(() -> jdbc.update(sql, UUID.randomUUID(), minha, dono, "5545900000001", null))
                .isInstanceOf(DataIntegrityViolationException.class);
        String mensagem = "insert into whatsapp_mensagem (id, consultoria_id, conversa_id, origem, tipo, situacao, id_meta, enviada_em) "
                + "values (?, ?, ?, 'CONTATO', 'TEXTO', 'RECEBIDA', ?, now())";
        jdbc.update(mensagem, UUID.randomUUID(), minha, conversa, "wamid.ficticio");
        assertThatThrownBy(() -> jdbc.update(mensagem, UUID.randomUUID(), outra, conversa, "wamid.outro"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(mensagem, UUID.randomUUID(), minha, conversa, "wamid.ficticio"))
                .isInstanceOf(DataIntegrityViolationException.class);

        // Apagar o aluno (desfazer importação) solta o vínculo e mantém a conversa.
        jdbc.update("delete from aluno where id = ?", meuAluno);
        assertThat(jdbc.queryForObject("select aluno_id from whatsapp_conversa where id = ?", UUID.class, conversa)).isNull();
    }
}
