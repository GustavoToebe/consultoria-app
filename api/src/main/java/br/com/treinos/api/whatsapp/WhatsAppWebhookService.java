package br.com.treinos.api.whatsapp;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.CorpoExcedidoException;
import br.com.plataforma.comum.web.ForbiddenException;
import br.com.plataforma.comum.web.UnauthorizedException;
import br.com.treinos.api.conversas.ConversasProperties;
import br.com.treinos.api.conversas.EventosDaContaDaMeta;
import br.com.treinos.api.conversas.RecebimentoDaMeta;
import br.com.treinos.api.whatsapp.WhatsAppRepositorio.Achado;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * O webhook da Meta, um só para os avisos e para as conversas (é o mesmo aplicativo): responde se qualquer um dos dois estiver
 * ligado e cada parte só trata o que é dela ({@code statuses} dos avisos; {@code account_update}, mensagens e status das conversas). O app secret e o verify token vêm da configuração (nunca de resposta, log ou erro). O {@code POST} só é
 * interpretado depois de a assinatura {@code X-Hub-Signature-256} (HMAC-SHA256 do corpo cru com o app secret) bater, em tempo
 * constante; assinatura ausente, malformada ou errada é 401 sem gravar nada. Cada {@code status} atualiza a linha da fila pelo id
 * da mensagem na Meta, só para frente e só situação e data; id desconhecido é ignorado (a mensagem recebida do aluno é das conversas
 * ({@code RecebimentoDaMeta}), que só a guardam com a chave delas ligada). Corrida conhecida: um status que chega antes de o job gravar o id da mensagem não acha a linha
 * e é ignorado.
 */
@Service
public class WhatsAppWebhookService {

    /** Teto do corpo só com os avisos (a Meta manda poucos KiB; mais que isso não é dela). */
    static final int MAXIMO_DOS_AVISOS = 64 * 1024;
    /** Com as conversas a Meta manda até 3 MB (docs/planos/whatsapp-conversas.md). */
    static final int MAXIMO_DAS_CONVERSAS = 3 * 1024 * 1024;

    private static final String PREFIXO_DA_ASSINATURA = "sha256=";
    private static final Pattern DESAFIO = Pattern.compile("^[A-Za-z0-9_-]{1,200}$");
    private static final Pattern HEX = Pattern.compile("^[0-9a-f]{64}$");

    private final WhatsAppProperties propriedades;
    private final WhatsAppRepositorio fila;
    private final JsonMapper json;
    private final ConversasProperties conversas;
    private final EventosDaContaDaMeta contaDaMeta;
    private final RecebimentoDaMeta mensagensRecebidas;

    WhatsAppWebhookService(WhatsAppProperties propriedades, WhatsAppRepositorio fila, JsonMapper json,
                           ConversasProperties conversas, EventosDaContaDaMeta contaDaMeta, RecebimentoDaMeta mensagensRecebidas) {
        this.mensagensRecebidas = mensagensRecebidas;
        this.propriedades = propriedades;
        this.fila = fila;
        this.json = json;
        this.conversas = conversas;
        this.contaDaMeta = contaDaMeta;
    }

    /** Com os avisos e as conversas desligados, o webhook não existe: 503 (e nunca se aceita assinatura com app secret vazio). */
    public void exigirLigado() {
        if (!propriedades.habilitado() && !conversas.habilitado()) {
            throw new WhatsAppIndisponivelException();
        }
    }

    /** Quanto do corpo se aceita ler. */
    public int maximoDoCorpo() {
        return conversas.habilitado() ? MAXIMO_DAS_CONVERSAS : MAXIMO_DOS_AVISOS;
    }

    /** Antes de ler o corpo: sem assinatura com cara de assinatura, nada é lido. */
    public void exigirCaraDeAssinatura(String assinatura) {
        if (assinatura == null || !assinatura.startsWith(PREFIXO_DA_ASSINATURA)
                || !HEX.matcher(assinatura.substring(PREFIXO_DA_ASSINATURA.length()).toLowerCase(java.util.Locale.ROOT)).matches()) {
            throw new UnauthorizedException("Assinatura inválida.", "ASSINATURA_INVALIDA");
        }
    }

    /** O {@code GET} de cadastro: devolve o desafio só se o modo e o verify token batem; senão 403. */
    public String verificar(String modo, String verifyToken, String desafio) {
        boolean bate = "subscribe".equals(modo) && verifyToken != null && iguais(verifyToken, propriedades.metaVerifyToken());
        if (!bate) {
            throw new ForbiddenException("Verificação recusada.");
        }
        if (desafio == null || !DESAFIO.matcher(desafio).matches()) {
            throw new BadRequestException("Desafio inválido.", "DESAFIO_INVALIDO");
        }
        return desafio;
    }

    /** Antes de abrir transação (e de pedir conexão ao banco): o tamanho e a assinatura do corpo cru. */
    public void conferir(byte[] corpo, String assinatura) {
        if (corpo.length > maximoDoCorpo()) {
            throw new CorpoExcedidoException();
        }
        if (!assinaturaValida(corpo, assinatura)) {
            throw new UnauthorizedException("Assinatura inválida.", "ASSINATURA_INVALIDA");
        }
    }

    /** Interpreta o corpo e grava. Quem chama já passou por {@link #conferir}. */
    @Transactional
    public void receber(byte[] corpo) {
        JsonNode raiz;
        try {
            raiz = json.readTree(corpo);
        } catch (RuntimeException e) {
            throw new BadRequestException("Aviso inválido.", "AVISO_INVALIDO");
        }
        for (JsonNode entrada : raiz.path("entry")) {
            for (JsonNode mudanca : entrada.path("changes")) {
                JsonNode valor = mudanca.path("value");
                if (propriedades.habilitado()) {
                    for (JsonNode status : valor.path("statuses")) {
                        aplicar(status);
                    }
                }
                if (conversas.habilitado()) {
                    String campo = mudanca.path("field").asString("");
                    if ("account_update".equals(campo)) {
                        contaDaMeta.aplicar(entrada, valor);
                    } else {
                        mensagensRecebidas.guardar(campo, valor);
                    }
                }
            }
        }
    }

    private void aplicar(JsonNode status) {
        String id = status.path("id").asString("");
        if (id.isBlank() || id.length() > 120) {
            return;
        }
        Optional<Achado> achado = fila.acharPeloIdExterno(id);
        if (achado.isEmpty()) {
            return;
        }
        Achado linha = achado.get();
        switch (status.path("status").asString("")) {
            case "delivered" -> fila.entregue(linha.consultoriaId(), linha.id());
            case "read" -> fila.lido(linha.consultoriaId(), linha.id());
            case "failed" -> fila.falhouDepoisDeEnviado(linha.consultoriaId(), linha.id(), codigoDoErro(status));
            default -> {
                // "sent" já é o que a fila sabe (ENVIADO); o resto não interessa.
            }
        }
    }

    /** {@code META_<código>} do primeiro erro do status, ou {@code META_FALHA}: só dígitos, nunca o texto da Meta. */
    private static String codigoDoErro(JsonNode status) {
        int codigo = status.path("errors").path(0).path("code").asInt(-1);
        return codigo > 0 ? "META_" + codigo : "META_FALHA";
    }

    private boolean assinaturaValida(byte[] corpo, String assinatura) {
        if (assinatura == null || !assinatura.startsWith(PREFIXO_DA_ASSINATURA)) {
            return false;
        }
        String recebida = assinatura.substring(PREFIXO_DA_ASSINATURA.length()).toLowerCase(java.util.Locale.ROOT);
        if (!HEX.matcher(recebida).matches() || propriedades.metaAppSecret().isEmpty()) {
            return false;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(propriedades.metaAppSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String esperada = java.util.HexFormat.of().formatHex(mac.doFinal(corpo));
            return iguais(esperada, recebida);
        } catch (GeneralSecurityException e) {
            return false;
        }
    }

    /** Comparação em tempo constante (para textos do mesmo tamanho; de tamanhos diferentes só revela o tamanho). */
    private static boolean iguais(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }
}
