package br.com.treinos.api.conversas;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.conversas.ConversasDtos.MensagemResponse;
import br.com.treinos.api.conversas.ConversasDtos.Tipo;
import br.com.treinos.api.conversas.RespostasEModelosDtos.EnviarModeloRequest;
import br.com.treinos.api.conversas.RespostasEModelosDtos.ModeloResponse;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.ValidacaoException;
import br.com.treinos.api.whatsapp.MetaCliente;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Os modelos aprovados na conta da Meta, que falam com a pessoa fora das 24 horas (a Meta cobra). Só entram os que o app preenche
 * inteiro: texto, sem mídia no cabeçalho nem botão com variável. A Meta é consultada fora de transação.
 */
@Service
public class ModelosDasConversas {

    private static final Pattern VARIAVEL = Pattern.compile("\\{\\{([1-9][0-9]?)\\}\\}");
    private static final Pattern LINHA_OU_TAB = Pattern.compile("[\\r\\n\\t]| {4,}");
    private static final int POR_CHAMADA = 250;

    private record Conta(String token, String wabaId) {
        @Override
        public String toString() {
            return "Conta[...]";
        }
    }

    private record Preparo(MensagemResponse existente, Conta conta) {
    }

    private final ConversasService conversas;
    private final ConexaoDeConversasRepository conexoes;
    private final MensagemRepository mensagens;
    private final ModeloEnviadoRepository enviados;
    private final CifraDasConversas cifra;
    private final FilaDasConversas fila;
    private final MetaCliente meta;
    private final JsonMapper json;
    private final TransactionTemplate transacao;

    ModelosDasConversas(ConversasService conversas, ConexaoDeConversasRepository conexoes, MensagemRepository mensagens,
                        ModeloEnviadoRepository enviados, CifraDasConversas cifra, FilaDasConversas fila, MetaCliente meta,
                        JsonMapper json, PlatformTransactionManager transacoes) {
        this.conversas = conversas;
        this.conexoes = conexoes;
        this.mensagens = mensagens;
        this.enviados = enviados;
        this.cifra = cifra;
        this.fila = fila;
        this.meta = meta;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
    }

    public List<ModeloResponse> listar() {
        return naMeta(transacao.execute(s -> conta()));
    }

    /** Idempotente pelo id do aparelho. O texto que aparece na conversa é o modelo já preenchido. */
    public MensagemResponse enviar(UUID eu, UUID id, EnviarModeloRequest r) {
        Preparo p = transacao.execute(s -> {
            Conversa conversa = conversas.visivel(eu, id);
            MensagemResponse existente = existente(conversa, r.idDoAparelho());
            if (existente != null) {
                return new Preparo(existente, null);
            }
            conversas.exigirConexao(conversa);
            return new Preparo(null, conta());
        });
        if (p.existente() != null) {
            return p.existente();
        }
        ModeloResponse modelo = naMeta(p.conta()).stream()
                .filter(m -> m.nome().equals(r.nome()) && m.idioma().equals(r.idioma())).findFirst()
                .orElseThrow(() -> invalido("nome", "Este modelo não está mais disponível. Escolha outro."));
        List<String> variaveis = r.variaveis().stream().map(v -> v.replace("\u0000", "").strip()).toList();
        if (variaveis.size() != modelo.variaveis() || variaveis.stream().anyMatch(v -> v.isEmpty() || v.contains("{{")
                || ConversasService.VARIAVEL_SEM_VALOR.matcher(v).find() || LINHA_OU_TAB.matcher(v).find())) {
            throw invalido("variaveis", "Preencha todos os campos do modelo, cada um em uma linha.");
        }
        String texto = preenchido(modelo, variaveis);
        return transacao.execute(s -> {
            Conversa conversa = conversas.paraAlterar(eu, id);
            MensagemResponse existente = existente(conversa, r.idDoAparelho());
            if (existente != null) {
                return existente;
            }
            conversas.exigirConexao(conversa);
            UUID consultoria = TenantContext.get();
            Mensagem nova = mensagens.saveAndFlush(Mensagem.doApp(conversa.getId(), eu, r.idDoAparelho(), Tipo.MODELO,
                    cifra.cifrar(consultoria, texto), null));
            enviados.save(new ModeloEnviado(nova.getId(), modelo.nome(), modelo.idioma(),
                    cifra.cifrar(consultoria, json.writeValueAsString(variaveis))));
            conversa.enviou(nova.getEnviadaEm());
            fila.enfileirarEnvio(consultoria, nova.getId());
            return conversas.respostas(conversa, List.of(nova)).getFirst();
        });
    }

    private MensagemResponse existente(Conversa conversa, UUID idDoAparelho) {
        Mensagem m = mensagens.findByIdAparelho(idDoAparelho).orElse(null);
        if (m == null) {
            return null;
        }
        if (!m.getConversaId().equals(conversa.getId())) {
            throw ConversasException.envioRepetido();
        }
        return conversas.respostas(conversa, List.of(m)).getFirst();
    }

    private Conta conta() {
        ConexaoDeConversas c = conexoes.findFirstBy().filter(ConexaoDeConversas::temToken)
                .orElseThrow(ConversasException::desconectado);
        String token = cifra.decifrar(TenantContext.get(), c.getTokenCifrado());
        if (token == null) {
            throw ConversasException.desconectado();
        }
        return new Conta(token, c.getWabaId());
    }

    /** shortcut: uma página de {@value #POR_CHAMADA} modelos, como nos avisos; seguir a paginação se faltar algum. */
    private List<ModeloResponse> naMeta(Conta conta) {
        JsonNode dados;
        try {
            dados = meta.graph(conta.token(), "/" + conta.wabaId()
                    + "/message_templates?fields=name,language,status,category,components&limit=" + POR_CHAMADA, null).path("data");
        } catch (MetaCliente.FalhaNaMeta e) {
            throw ConversasException.modelosIndisponiveis();
        }
        List<ModeloResponse> modelos = new ArrayList<>();
        for (JsonNode m : dados) {
            ModeloResponse modelo = modelo(m);
            if (modelo != null) {
                modelos.add(modelo);
            }
        }
        return modelos;
    }

    /** Nulo se não está aprovado ou se pede algo que o app não preenche. */
    private static ModeloResponse modelo(JsonNode m) {
        String categoria = m.path("category").asString("");
        if (!"APPROVED".equals(m.path("status").asString("")) || "AUTHENTICATION".equals(categoria)) {
            return null;
        }
        String cabecalho = null;
        String corpo = null;
        String rodape = null;
        for (JsonNode c : m.path("components")) {
            String tipo = c.path("type").asString("");
            String texto = c.path("text").asString("");
            switch (tipo) {
                case "HEADER" -> {
                    if (!"TEXT".equals(c.path("format").asString("")) || texto.contains("{{")) {
                        return null;
                    }
                    cabecalho = texto;
                }
                case "BODY" -> corpo = texto;
                case "FOOTER" -> rodape = texto;
                case "BUTTONS" -> {
                    for (JsonNode b : c.path("buttons")) {
                        String botao = b.path("type").asString("");
                        if (!(botao.equals("QUICK_REPLY") || botao.equals("PHONE_NUMBER")
                                || (botao.equals("URL") && !b.path("url").asString("").contains("{{")))) {
                            return null;
                        }
                    }
                }
                default -> {
                    return null;
                }
            }
        }
        // Variável com nome ({{nome}}) em vez de número não é preenchida aqui.
        if (corpo == null || VARIAVEL.matcher(corpo).replaceAll("").contains("{{")) {
            return null;
        }
        int variaveis = 0;
        for (Matcher v = VARIAVEL.matcher(corpo); v.find(); ) {
            variaveis = Math.max(variaveis, Integer.parseInt(v.group(1)));
        }
        String nome = m.path("name").asString("");
        String idioma = m.path("language").asString("");
        return nome.isEmpty() || idioma.isEmpty() || variaveis > 20 ? null
                : new ModeloResponse(nome, idioma, categoria, cabecalho, corpo, rodape, variaveis);
    }

    private static String preenchido(ModeloResponse modelo, List<String> variaveis) {
        String corpo = VARIAVEL.matcher(modelo.corpo())
                .replaceAll(v -> Matcher.quoteReplacement(variaveis.get(Integer.parseInt(v.group(1)) - 1)));
        return Stream.of(modelo.cabecalho(), corpo, modelo.rodape()).filter(p -> p != null && !p.isBlank())
                .collect(Collectors.joining("\n"));
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira os dados do WhatsApp.", "WHATSAPP_INVALIDO",
                List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
