package br.com.treinos.api.conversas;

import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conversas.ConversasDtos.SituacaoDaMensagem;
import br.com.treinos.api.conversas.ConversasDtos.Tipo;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.whatsapp.NumeroDoWhatsApp;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * As conversas antigas ({@code history}) e os contatos do celular ({@code smb_app_state_sync}). O histórico é grande: cada conversa
 * entra em transações de até {@value #MENSAGENS_POR_LOTE} mensagens, e antes de cada uma se confere que o evento é o mesmo (a
 * anonimização o reescreve no meio). Repetido não duplica (id da Meta). Nada vira não lida, aviso ou janela de 24 horas. Os
 * formatos seguem a documentação da Meta (lida em 02/01/2027) e falta conferi-los com o número de teste.
 */
@Component
class AplicadorDeHistorico {

    static final int MENSAGENS_POR_LOTE = 200;
    /** Erro da Meta: a pessoa desligou o compartilhamento do histórico no celular. */
    private static final int RECUSOU_COMPARTILHAR = 2_593_109;

    /** Uma fatia das mensagens de uma conversa ({@code conversa} nulo: mídia avulsa, cada item diz de quem é). */
    private record Lote(JsonNode conversa, List<JsonNode> mensagens, boolean pelaEmpresa) {
        @Override
        public String toString() {
            return "Lote[" + mensagens.size() + "]";
        }
    }

    private record Aberto(UUID consultoriaId, UUID eventoId, String marca, JsonNode valor) {
        @Override
        public String toString() {
            return "Aberto[" + eventoId + "]";
        }
    }

    private final FilaDasConversas fila;
    private final AplicadorDeEventos aplicador;
    private final ConversaRepository conversas;
    private final MensagemRepository mensagens;
    private final ConexaoDeConversasRepository conexoes;
    private final ConsultoriaRepository consultorias;
    private final ContaLocalRepositorio contas;
    private final CifraDasConversas cifra;
    private final AnexosDasMensagens anexos;
    private final RemovidosDasConversas removidos;
    private final JsonMapper json;
    private final TransactionTemplate transacao;

    AplicadorDeHistorico(FilaDasConversas fila, AplicadorDeEventos aplicador, ConversaRepository conversas,
                         MensagemRepository mensagens, ConexaoDeConversasRepository conexoes, ConsultoriaRepository consultorias,
                         ContaLocalRepositorio contas, CifraDasConversas cifra, AnexosDasMensagens anexos, JsonMapper json,
                         PlatformTransactionManager transacoes, RemovidosDasConversas removidos) {
        this.removidos = removidos;
        this.fila = fila;
        this.aplicador = aplicador;
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.conexoes = conexoes;
        this.consultorias = consultorias;
        this.contas = contas;
        this.cifra = cifra;
        this.anexos = anexos;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** Um evento {@code history} da caixa. Se parar no meio, a próxima rodada recomeça sem duplicar. */
    void processar(UUID consultoriaId, UUID eventoId) {
        Aberto a = naConsultoria(consultoriaId, () -> abrir(consultoriaId, eventoId));
        if (a == null) {
            return;
        }
        for (Lote lote : lotes(a.valor())) {
            if (!Boolean.TRUE.equals(naConsultoria(consultoriaId, () -> aplicar(a, lote)))) {
                return;
            }
        }
        naConsultoria(consultoriaId, () -> fechar(a));
    }

    /** A conexão que recebeu o evento, ainda valendo. Trava a consultoria: a mesma ordem da anonimização. */
    private Optional<ConexaoDeConversas> conexaoDo(UUID consultoriaId, String phoneNumberId) {
        return conexoes.findFirstBy().filter(ConexaoDeConversas::temToken).filter(c -> c.getPhoneNumberId().equals(phoneNumberId))
                .filter(c -> !contas.suspensa(consultoriaId));
    }

    private Aberto abrir(UUID consultoriaId, UUID eventoId) {
        consultorias.travar(consultoriaId);
        FilaDasConversas.Evento e = fila.travarEvento(consultoriaId, eventoId).orElse(null);
        if (e == null) {
            return null;
        }
        // Só vale o histórico que esta conexão pediu.
        boolean pedido = conexaoDo(consultoriaId, e.phoneNumberId()).isPresent() && fila.sincronizacao(consultoriaId)
                .filter(s -> s.phoneNumberId().equals(e.phoneNumberId()) && s.historicoPedidoEm() != null).isPresent();
        if (!pedido) {
            fila.apagarEvento(consultoriaId, eventoId);
            return null;
        }
        // Ilegível: adia, como o evento ao vivo. A Meta manda o histórico uma vez só.
        String corpo = Objects.requireNonNull(cifra.decifrar(consultoriaId, e.corpoCifrado()));
        return new Aberto(consultoriaId, eventoId, fila.travarMarca(consultoriaId, eventoId).orElseThrow(), json.readTree(corpo));
    }

    private static List<Lote> lotes(JsonNode valor) {
        List<Lote> lotes = new ArrayList<>();
        for (JsonNode bloco : valor.path("history")) {
            for (JsonNode conversa : bloco.path("threads")) {
                fatiar(lotes, conversa, conversa.path("messages"), false);
            }
        }
        fatiar(lotes, null, valor.path("messages"), false);
        fatiar(lotes, null, valor.path("message_echoes"), true);
        return lotes;
    }

    private static void fatiar(List<Lote> lotes, JsonNode conversa, JsonNode itens, boolean pelaEmpresa) {
        List<JsonNode> fatia = new ArrayList<>();
        for (JsonNode m : itens) {
            fatia.add(m);
            if (fatia.size() == MENSAGENS_POR_LOTE) {
                lotes.add(new Lote(conversa, fatia, pelaEmpresa));
                fatia = new ArrayList<>();
            }
        }
        if (!fatia.isEmpty()) {
            lotes.add(new Lote(conversa, fatia, pelaEmpresa));
        }
    }

    /** Falso: o evento mudou ou a conexão caiu; para aqui. */
    private boolean aplicar(Aberto a, Lote lote) {
        consultorias.travar(a.consultoriaId());
        if (!fila.travarMarca(a.consultoriaId(), a.eventoId()).filter(a.marca()::equals).isPresent()) {
            return false;
        }
        ConexaoDeConversas conexao = conexaoDo(a.consultoriaId(), a.valor().path("metadata").path("phone_number_id").asString(""))
                .orElse(null);
        if (conexao == null) {
            return false;
        }
        Map<String, Mensagem> existentes = new HashMap<>();
        List<String> ids = lote.mensagens().stream().map(m -> AplicadorDeEventos.idDaMeta(m.path("id"))).filter(Objects::nonNull)
                .toList();
        if (!ids.isEmpty()) {
            mensagens.findByIdMetaIn(ids).forEach(m -> existentes.put(m.getIdMeta(), m));
        }
        int[] novas = {0};
        Conversa daFatia = null;
        Set<String> esquecidos = fila.removidos(a.consultoriaId());
        for (JsonNode m : lote.mensagens()) {
            String idMeta = AplicadorDeEventos.idDaMeta(m.path("id"));
            if (idMeta == null || !m.path("group_id").asString("").isEmpty()) {
                continue;
            }
            String tipoDaMeta = m.path("type").asString("");
            boolean soOLugar = "media_placeholder".equals(tipoDaMeta);
            Tipo tipo = soOLugar ? Tipo.NAO_SUPORTADA : AplicadorDeEventos.tipo(tipoDaMeta);
            Mensagem existente = existentes.get(idMeta);
            if (existente != null) {
                if (existente.isImportada() && existente.getTipo() == Tipo.NAO_SUPORTADA && tipo != Tipo.NAO_SUPORTADA
                        && existente.getApagadaEm() == null) {
                    existente.descobrir(tipo, cifra.cifrar(a.consultoriaId(), AplicadorDeEventos.texto(m)));
                    anexos.receber(existente, m);
                }
                continue;
            }
            Instant quando = AplicadorDeEventos.hora(m.path("timestamp").asString(""));
            Conversa conversa = daFatia;
            boolean peloCelular;
            if (lote.conversa() == null) {
                // A mídia avulsa vem dos dois lados: saindo do número da empresa, o contato é o destinatário.
                peloCelular = lote.pelaEmpresa() || daEmpresa(conexao, m.path("from").asString(""));
                String telefone = AplicadorDeEventos.telefone(m.path(peloCelular ? "to" : "from").asString(""));
                String usuario = AplicadorDeEventos.curto(m.path(peloCelular ? "to_user_id" : "from_user_id").asString(""), 160);
                if ((telefone == null && usuario == null)
                        || removidos.removido(esquecidos, a.consultoriaId(), telefone, usuario, true)) {
                    continue;
                }
                conversa = achar(conexao, telefone, usuario, quando, novas);
            } else {
                JsonNode contexto = lote.conversa().path("context");
                String telefone = AplicadorDeEventos.telefone(contexto.path("wa_id").asString(lote.conversa().path("id").asString("")));
                String usuario = AplicadorDeEventos.curto(contexto.path("user_id").asString(""), 160);
                if ((telefone == null && usuario == null)
                        || removidos.removido(esquecidos, a.consultoriaId(), telefone, usuario, true)) {
                    continue;
                }
                // Do contato: traz o id de usuário dele ou sai do telefone dele; o resto é da consultoria.
                peloCelular = m.path("from_user_id").asString("").isEmpty()
                        && (telefone == null || !NumeroDoWhatsApp.variantes(telefone).contains(m.path("from").asString("")));
                if (daFatia == null) {
                    daFatia = achar(conexao, telefone, usuario, quando, novas);
                }
                conversa = daFatia;
            }
            SituacaoDaMensagem situacao = peloCelular ? situacao(m.path("history_context").path("status").asString(""))
                    : SituacaoDaMensagem.RECEBIDA;
            String respondeA = AplicadorDeEventos.idDaMeta(tipo == Tipo.REACAO ? m.path("reaction").path("message_id")
                    : m.path("context").path("id"));
            Mensagem nova = mensagens.save(Mensagem.importada(conversa.getId(), peloCelular, tipo,
                    soOLugar ? null : cifra.cifrar(a.consultoriaId(), AplicadorDeEventos.texto(m)), idMeta, respondeA, quando, situacao,
                    situacao == SituacaoDaMensagem.NAO_ENVIADA ? "META_FALHA" : null));
            existentes.put(idMeta, nova);
            anexos.receber(nova, m);
            conversa.importou(quando, tipo == Tipo.REACAO);
        }
        if (novas[0] > 0) {
            fila.andarHistorico(a.consultoriaId(), 0, 0, novas[0]);
        }
        return true;
    }

    private static boolean daEmpresa(ConexaoDeConversas conexao, String de) {
        String empresa = Objects.toString(conexao.getNumeroExibicao(), "").replaceAll("\\D", "");
        return !empresa.isEmpty() && NumeroDoWhatsApp.variantes(empresa).contains(de);
    }

    private Conversa achar(ConexaoDeConversas conexao, String telefone, String usuario, Instant quando, int[] novas) {
        if (aplicador.achar(conexao.getPhoneNumberId(), telefone, usuario).isEmpty()) {
            novas[0]++;
        }
        Conversa conversa = aplicador.conversa(conexao, telefone, usuario, quando);
        aplicador.identificar(conexao, conversa, telefone, usuario, null);
        return conversa;
    }

    private static SituacaoDaMensagem situacao(String daMeta) {
        return switch (daMeta) {
            case "DELIVERED" -> SituacaoDaMensagem.ENTREGUE;
            case "READ", "PLAYED" -> SituacaoDaMensagem.LIDA;
            case "ERROR" -> SituacaoDaMensagem.NAO_ENVIADA;
            default -> SituacaoDaMensagem.ENVIADA;
        };
    }

    /** O andamento (ou a recusa) vale depois que o conteúdo entrou; aí o evento sai. */
    private boolean fechar(Aberto a) {
        consultorias.travar(a.consultoriaId());
        if (!fila.travarMarca(a.consultoriaId(), a.eventoId()).filter(a.marca()::equals).isPresent()) {
            return false;
        }
        for (JsonNode bloco : a.valor().path("history")) {
            int erro = bloco.path("errors").path(0).path("code").asInt(0);
            if (erro != 0) {
                fila.encerrarHistorico(a.consultoriaId(), erro == RECUSOU_COMPARTILHAR ? "RECUSADA" : "FALHOU");
            } else {
                JsonNode andamento = bloco.path("metadata");
                fila.andarHistorico(a.consultoriaId(), Math.clamp(andamento.path("progress").asInt(0), 0, 100),
                        Math.clamp(andamento.path("phase").asInt(0), 0, 2), 0);
            }
        }
        fila.apagarEvento(a.consultoriaId(), a.eventoId());
        return true;
    }

    /**
     * Os contatos do celular só dão nome a conversa que já existe. Na transação de quem chama. Devolve quantos vieram como
     * adicionados; o que foi removido do celular não muda nada.
     */
    int contatos(ConexaoDeConversas conexao, JsonNode valor) {
        int vieram = 0;
        Set<String> esquecidos = fila.removidos(TenantContext.get());
        for (JsonNode item : valor.path("state_sync")) {
            if (!"contact".equals(item.path("type").asString("")) || !"add".equals(item.path("action").asString(""))) {
                continue;
            }
            JsonNode contato = item.path("contact");
            String telefone = AplicadorDeEventos.telefone(contato.path("phone_number").asString("").replaceAll("\\D", ""));
            String usuario = AplicadorDeEventos.curto(contato.path("user_id").asString(""), 160);
            if (removidos.removido(esquecidos, TenantContext.get(), telefone, usuario, false)) {
                continue;
            }
            vieram++;
            String nome = AplicadorDeEventos.curto(contato.path("full_name")
                    .asString(contato.path("first_name").asString("")).replace("\u0000", "").strip(), 200);
            if (nome == null) {
                continue;
            }
            Optional<Conversa> achada = telefone == null ? Optional.empty() : NumeroDoWhatsApp.variantes(telefone).stream()
                    .flatMap(t -> conversas.findByPhoneNumberIdAndContatoTelefone(conexao.getPhoneNumberId(), t).stream()).findFirst();
            if (achada.isEmpty() && usuario != null) {
                achada = conversas.findByPhoneNumberIdAndContatoUsuarioMeta(conexao.getPhoneNumberId(), usuario);
            }
            achada.ifPresent(c -> c.renomear(nome));
        }
        return vieram;
    }

    private <T> T naConsultoria(UUID consultoriaId, Supplier<T> acao) {
        return TenantContext.executarComo(consultoriaId, () -> transacao.execute(s -> acao.get()));
    }
}
