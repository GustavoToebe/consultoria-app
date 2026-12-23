package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.agente.AgenteProperties;
import br.com.treinos.api.agente.CreditosDoAgente;
import br.com.treinos.api.agente.CustoDoAgente;
import br.com.treinos.api.agente.ProvedorDoAgente;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.importacao.assistida.ia.LeituraDeTextoColado;
import br.com.treinos.api.importacao.assistida.ia.ResultadoInterpretacao;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.web.ValidacaoException;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;

import java.util.List;
import java.util.UUID;

/**
 * "Interpretar com o assistente" do Trazer pronto: o texto que o leitor do app não entendeu vai ao provedor de IA do
 * assistente, com a mesma franquia, o mesmo limite de uso e a mesma cobrança. Só devolve o que leu: nada é gravado (quem
 * grava é o editor, depois da conferência). Não é {@code @Transactional}: nenhuma transação fica aberta durante a chamada
 * ao provedor. O texto não vai a log nem ao banco.
 */
@Service
public class InterpretacaoDeTextoService {

    /** O mesmo teto do campo de colar do app ({@code LIMITE_DO_TEXTO_COLADO}). */
    static final int MAXIMO_DE_CARACTERES = 30_000;
    // shortcut: um plano que passe disto na resposta pede para colar em partes; subir junto com o prazo se acontecer.
    private static final int MAXIMO_DE_TOKENS = 16_000;

    public enum Tipo { TREINO, DIETA }

    public record Pedido(@NotNull Tipo tipo, @NotBlank @Size(max = MAXIMO_DE_CARACTERES) String texto) {
        /** Nunca imprime o texto (dado sensível). */
        @Override
        public String toString() {
            return "PedidoDeInterpretacao[" + tipo + "]";
        }
    }

    /** Só um dos dois conteúdos vem preenchido, conforme o tipo pedido. */
    public record TextoInterpretado(ConteudoTreino treino, ConteudoDieta dieta, List<String> avisos, long creditosUsados) {
    }

    private final ProvedorDoAgente provedor;
    private final CreditosDoAgente creditos;
    private final AgenteProperties propriedades;
    private final LimiteTentativas limite;
    private final ReceitaService receitas;
    private final JsonMapper json;

    public InterpretacaoDeTextoService(ProvedorDoAgente provedor, CreditosDoAgente creditos, AgenteProperties propriedades,
                                       LimiteTentativas limite, ReceitaService receitas, JsonMapper json) {
        this.provedor = provedor;
        this.creditos = creditos;
        this.propriedades = propriedades;
        this.limite = limite;
        this.receitas = receitas;
        this.json = json;
    }

    public TextoInterpretado interpretar(Pedido pedido, UUID usuarioId) {
        boolean treino = pedido.tipo() == Tipo.TREINO;
        // Quem edita modelo ou o plano do aluno; antes de gastar crédito.
        if (!AcessoAtual.pode("MODELO_ALTERAR")) {
            AcessoAtual.exigir(treino ? "TREINO_ALTERAR" : "DIETA_ALTERAR");
        }
        // Os mesmos baldes da conversa: a leitura conta no limite do assistente.
        limite.agente("usuario:" + usuarioId, propriedades.getMensagensPorMinutoPorUsuario(), 60_000L);
        limite.agente("consultoria:" + TenantContext.get(), propriedades.getMensagensPorHoraPorConsultoria(), 3_600_000L);

        ConteudoTreino.Metodologia metodologia = receitas.metodologiaPadrao().orElse(null);
        ConfiguracaoConsultoria configuracao = metodologia != null && metodologia.configuracao() != null
                ? metodologia.configuracao() : ConfiguracaoConsultoria.padrao();
        ArrayNode mensagens = json.createArrayNode();
        mensagens.addObject().put("role", "user")
                .put("content", LeituraDeTextoColado.mensagem(RedatorLgpdImportacao.redigir(pedido.texto()).textoRedigido()));
        var chamada = new ProvedorDoAgente.Pedido(LeituraDeTextoColado.instrucoes(treino),
                LeituraDeTextoColado.metodologia(ImportacaoAssistidaService.tiposParaOContexto(configuracao)),
                json.createArrayNode(), mensagens, MAXIMO_DE_TOKENS);

        try {
            creditos.garantirLinha();
        } catch (DataAccessException | TransactionException e) {
            // a primeira leitura de duas chamadas simultâneas: a linha da outra já vale
        }
        CreditosDoAgente.Reserva reserva = creditos.reservar(); // 409 CREDITOS_IA_ESGOTADOS sem saldo
        ProvedorDoAgente.Resposta resposta;
        try {
            resposta = provedor.completar(chamada);
        } catch (RuntimeException e) {
            creditos.devolver(reserva); // o provedor não consumiu nada: não custa nada
            throw e;
        }
        // Daqui para baixo o provedor já cobrou: o crédito é cobrado mesmo que nada se aproveite (regra da conversa).
        long cobrado = creditos.liquidar(reserva, CustoDoAgente.creditos(resposta.uso(), propriedades));

        if ("max_tokens".equals(resposta.paradaPor())) {
            throw recusa("O texto é grande demais para uma leitura só. Cole em partes menores.", "TEXTO_GRANDE_DEMAIS", cobrado);
        }
        ResultadoInterpretacao lido;
        try {
            lido = LeituraDeTextoColado.decodificar(json, textoDe(resposta.conteudo()));
        } catch (RuntimeException e) {
            throw naoEntendido(treino, cobrado); // sem a causa: ela pode citar o texto
        }
        List<ResultadoInterpretacao.PropostaGrupo> grupos = lido.grupos().stream()
                .filter(g -> treino ? g.treino() != null : g.dieta() != null && !g.dieta().refeicoes().isEmpty())
                .toList();
        if (grupos.isEmpty()) {
            throw naoEntendido(treino, cobrado);
        }
        if (grupos.size() > 1) {
            throw recusa("O texto parece ter mais de uma pessoa. Cole o plano de uma só.", "VARIAS_PESSOAS", cobrado);
        }
        ResultadoInterpretacao.PropostaGrupo grupo = grupos.getFirst();
        return new TextoInterpretado(treino ? TiposDaMetodologia.normalizar(grupo.treino(), configuracao) : null,
                treino ? null : grupo.dieta(), grupo.avisos(), cobrado);
    }

    private static ValidacaoException naoEntendido(boolean treino, long cobrado) {
        return recusa("O assistente não achou " + (treino ? "um treino" : "uma dieta") + " neste texto.", "TEXTO_NAO_ENTENDIDO",
                cobrado);
    }

    private static ValidacaoException recusa(String motivo, String codigo, long cobrado) {
        return new ValidacaoException(motivo + " A tentativa usou " + cobrado + (cobrado == 1 ? " crédito." : " créditos."), codigo,
                List.of());
    }

    private static String textoDe(ArrayNode conteudo) {
        StringBuilder sb = new StringBuilder();
        for (JsonNode b : conteudo) {
            if ("text".equals(b.path("type").asText(""))) sb.append(b.path("text").asText(""));
        }
        return sb.toString();
    }
}
