package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.SituacaoDaMensagem;
import br.com.treinos.api.conversas.ConversasDtos.Tipo;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.MissingNode;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Aplica um {@code value} do webhook (mensagens, ecos do celular e status) na consultoria atual. Quem chama já abriu a transação,
 * travou a consultoria e conferiu a conexão. Repetido não duplica (id da Meta), fora de ordem não volta atrás. Nada do corpo vai a
 * log ou erro. Os formatos de edição, apagada e eco seguem a documentação da Meta e falta conferi-los com o número de teste.
 */
@Component
class AplicadorDeEventos {

    private static final Pattern TELEFONE = Pattern.compile("^[0-9]{8,20}$");

    /** {@code faltouStatus}: status de um id ainda desconhecido; {@code novas}: conversas que passaram a ter não lida. */
    record Resultado(boolean faltouStatus, Set<UUID> novas) {
    }

    private final ConversaRepository conversas;
    private final MensagemRepository mensagens;
    private final VinculoDasConversas vinculo;
    private final CifraDasConversas cifra;
    private final AnexosDasMensagens anexos;

    AplicadorDeEventos(ConversaRepository conversas, MensagemRepository mensagens, VinculoDasConversas vinculo,
                       CifraDasConversas cifra, AnexosDasMensagens anexos) {
        this.anexos = anexos;
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.vinculo = vinculo;
        this.cifra = cifra;
    }

    Resultado aplicar(ConexaoDeConversas conexao, String campo, JsonNode valor) {
        boolean peloCelular = "smb_message_echoes".equals(campo);
        Set<UUID> novas = new LinkedHashSet<>();
        for (JsonNode m : valor.path(peloCelular ? "message_echoes" : "messages")) {
            mensagem(conexao, m, valor.path("contacts"), peloCelular, novas);
        }
        boolean faltou = false;
        for (JsonNode s : valor.path("statuses")) {
            faltou |= !status(s);
        }
        return new Resultado(faltou, novas);
    }

    private void mensagem(ConexaoDeConversas conexao, JsonNode m, JsonNode contatos, boolean peloCelular, Set<UUID> novas) {
        String idMeta = idDaMeta(m.path("id"));
        if (idMeta == null || !m.path("group_id").asString("").isEmpty()) {
            return;
        }
        Instant quando = hora(m.path("timestamp").asString(""));
        // A Meta reentrega por dias: o que é de antes desta conexão pode ser de quando o número era de outra consultoria.
        if (!quando.plusSeconds(1).isAfter(conexao.getRecebeDesde())) {
            return;
        }
        String telefone = m.path(peloCelular ? "to" : "from").asString("");
        telefone = TELEFONE.matcher(telefone).matches() ? telefone : null;
        String usuario = curto(m.path(peloCelular ? "to_user_id" : "from_user_id").asString(""), 160);
        JsonNode contato = contato(contatos, telefone, usuario);
        if (usuario == null && !peloCelular) {
            usuario = curto(contato.path("user_id").asString(""), 160);
        }
        if (telefone == null && usuario == null) {
            return;
        }
        String tipoDaMeta = m.path("type").asString("");
        boolean edicao = "edit".equals(tipoDaMeta);
        boolean apagada = "revoke".equals(tipoDaMeta);
        // Edição e apagada apontam para a original; se ela ainda não chegou, entra já editada ou apagada e a original é ignorada.
        String alvo = edicao || apagada ? idDaMeta(m.path(tipoDaMeta).path("original_message_id")) : idMeta;
        if (alvo == null) {
            return;
        }
        JsonNode conteudo = edicao ? m.path("edit").path("message") : m;
        Optional<Mensagem> existente = mensagens.findByIdMeta(alvo);
        if (existente.isPresent() && !edicao && !apagada) {
            chegouAoVivo(conexao, existente.get(), quando, novas);
            return;
        }
        Conversa conversa = conversa(conexao, telefone, usuario, quando);
        String nome = peloCelular ? null : curto(contato.path("profile").path("name").asString("").replace("\u0000", "").strip(), 200);
        identificar(conexao, conversa, telefone, usuario, nome);
        Tipo tipo = apagada ? Tipo.TEXTO : tipo(conteudo.path("type").asString(""));
        String cifrado = apagada ? null : cifra.cifrar(TenantContext.get(), texto(conteudo));
        if (existente.isPresent()) {
            Mensagem original = existente.get();
            // Só quem mandou mexe no que mandou, na mesma conversa.
            if (!original.getConversaId().equals(conversa.getId())
                    || peloCelular == (original.getOrigem() == ConversasDtos.Origem.CONTATO)) {
                return;
            }
            if (apagada) {
                original.apagar(quando);
                anexos.soltar(original.getId());
            } else {
                original.editar(cifrado, quando);
            }
            return;
        }
        String respondeA = idDaMeta(tipo == Tipo.REACAO ? conteudo.path("reaction").path("message_id") : conteudo.path("context").path("id"));
        Mensagem nova = Mensagem.daMeta(conversa.getId(), peloCelular, tipo, cifrado, alvo, respondeA, quando);
        if (edicao) {
            nova.editar(cifrado, quando);
        } else if (apagada) {
            nova.apagar(quando);
        }
        mensagens.save(nova);
        // A editada que chegou antes da original conta como a mensagem: a original é ignorada.
        if (apagada) {
            return;
        }
        anexos.receber(nova, conteudo);
        if (peloCelular) {
            conversa.enviou(quando);
        } else {
            boolean semNaoLidas = conversa.getNaoLidas() == 0;
            conversa.recebeu(quando, tipo == Tipo.REACAO);
            if (semNaoLidas && tipo != Tipo.REACAO) {
                novas.add(conversa.getId());
            }
        }
    }

    /** O contato desta mensagem: o mesmo {@code value} pode trazer mensagens de várias pessoas. */
    private static JsonNode contato(JsonNode contatos, String telefone, String usuario) {
        for (JsonNode c : contatos) {
            if ((telefone != null && telefone.equals(c.path("wa_id").asString("")))
                    || (usuario != null && usuario.equals(c.path("user_id").asString("")))) {
                return c;
            }
        }
        return MissingNode.getInstance();
    }

    /**
     * O histórico trouxe antes a mensagem que a pessoa mandou depois da conexão: a entrega ao vivo ainda abre a janela e conta
     * como não lida.
     */
    private void chegouAoVivo(ConexaoDeConversas conexao, Mensagem m, Instant quando, Set<UUID> novas) {
        if (!m.isImportada() || m.getOrigem() != ConversasDtos.Origem.CONTATO || quando.isBefore(conexao.getRecebeDesde())) {
            return;
        }
        m.chegouAoVivo();
        conversas.findById(m.getConversaId()).ifPresent(c -> {
            boolean semNaoLidas = c.getNaoLidas() == 0;
            c.recebeu(quando, m.getTipo() == Tipo.REACAO);
            if (semNaoLidas && m.getTipo() != Tipo.REACAO) {
                novas.add(c.getId());
            }
        });
    }

    Optional<Conversa> achar(String numero, String telefone, String usuario) {
        Optional<Conversa> achada = telefone == null ? Optional.empty()
                : conversas.findByPhoneNumberIdAndContatoTelefone(numero, telefone);
        if (achada.isEmpty() && usuario != null) {
            achada = conversas.findByPhoneNumberIdAndContatoUsuarioMeta(numero, usuario);
        }
        return achada;
    }

    Conversa conversa(ConexaoDeConversas conexao, String telefone, String usuario, Instant quando) {
        String numero = conexao.getPhoneNumberId();
        return achar(numero, telefone, usuario).orElseGet(() -> {
            Conversa nova = conversas.save(Conversa.nova(numero, conexao.getUsuarioId(), telefone, usuario, quando));
            vinculo.casar(nova);
            return nova;
        });
    }

    /** Outra conversa já pode ter este id de usuário (a Meta o mandou antes sem telefone): não se repete, o índice é único. */
    void identificar(ConexaoDeConversas conexao, Conversa conversa, String telefone, String usuario, String nome) {
        conversa.identificar(telefone, usuario == null
                || conversas.findByPhoneNumberIdAndContatoUsuarioMeta(conexao.getPhoneNumberId(), usuario).isEmpty() ? usuario : null,
                nome);
    }

    /** Falso se o id ainda não existe aqui (o status pode chegar antes de o envio gravar o id). */
    private boolean status(JsonNode s) {
        String id = idDaMeta(s.path("id"));
        if (id == null) {
            return true;
        }
        Optional<Mensagem> achada = mensagens.findByIdMeta(id);
        if (achada.isEmpty()) {
            return false;
        }
        Mensagem m = achada.get();
        switch (s.path("status").asString("")) {
            case "sent" -> m.avancar(SituacaoDaMensagem.ENVIADA);
            case "delivered" -> m.avancar(SituacaoDaMensagem.ENTREGUE);
            case "read" -> m.avancar(SituacaoDaMensagem.LIDA);
            case "failed" -> {
                int codigo = s.path("errors").path(0).path("code").asInt(-1);
                m.falhouNaMeta(codigo > 0 ? "META_" + codigo : "META_FALHA");
            }
            default -> {
                // "played", "deleted"... não mudam o que a tela mostra.
            }
        }
        return true;
    }

    static String telefone(String valor) {
        return TELEFONE.matcher(valor).matches() ? valor : null;
    }

    static Tipo tipo(String daMeta) {
        return switch (daMeta) {
            case "text", "button", "interactive" -> Tipo.TEXTO;
            case "image" -> Tipo.IMAGEM;
            case "video" -> Tipo.VIDEO;
            case "audio", "voice" -> Tipo.AUDIO;
            case "document" -> Tipo.DOCUMENTO;
            case "sticker" -> Tipo.FIGURINHA;
            case "location" -> Tipo.LOCALIZACAO;
            case "contacts" -> Tipo.CONTATO;
            case "reaction" -> Tipo.REACAO;
            default -> Tipo.NAO_SUPORTADA;
        };
    }

    /** O texto, a legenda ou o emoji; o resto (localização, contato, mídia) entra nos PRs seguintes. */
    static String texto(JsonNode m) {
        String valor = switch (m.path("type").asString("")) {
            case "text" -> m.path("text").path("body").asString("");
            case "button" -> m.path("button").path("text").asString("");
            case "interactive" -> m.path("interactive").path("button_reply").path("title")
                    .asString(m.path("interactive").path("list_reply").path("title").asString(""));
            case "image" -> m.path("image").path("caption").asString("");
            case "video" -> m.path("video").path("caption").asString("");
            case "document" -> m.path("document").path("caption").asString("");
            case "reaction" -> m.path("reaction").path("emoji").asString("");
            default -> "";
        };
        return valor.isEmpty() ? null : valor;
    }

    static String idDaMeta(JsonNode no) {
        return curto(no.asString(""), 255);
    }

    /** Vazio ou grande demais para a coluna vira nulo (nome de perfil é cortado). */
    static String curto(String valor, int maximo) {
        if (valor.isBlank()) {
            return null;
        }
        if (valor.length() <= maximo) {
            return valor;
        }
        return maximo == 200 ? valor.substring(0, maximo) : null;
    }

    static Instant hora(String segundos) {
        Instant agora = Conversa.agora();
        try {
            Instant quando = Instant.ofEpochSecond(Long.parseLong(segundos));
            return quando.isAfter(agora) ? agora : quando;
        } catch (RuntimeException e) {
            return agora;
        }
    }
}
