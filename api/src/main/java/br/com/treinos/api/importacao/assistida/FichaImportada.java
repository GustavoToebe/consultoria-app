package br.com.treinos.api.importacao.assistida;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.anamneses.AnamneseService;
import br.com.treinos.api.atualizacoes.ValidadorAtualizacao;
import br.com.treinos.api.automacoes.AutomacoesService;
import br.com.treinos.api.avaliacoes.AvaliacaoFisicaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.importacao.assistida.ImportacaoAssistidaDtos.MapeamentoDaAnamnese;
import br.com.treinos.api.importacao.assistida.ImportacaoAssistidaDtos.PerguntaDaAnamnese;
import br.com.treinos.api.importacao.assistida.ia.ResultadoInterpretacao.PropostaAvaliacao;
import br.com.treinos.api.importacao.assistida.ia.ResultadoInterpretacao.PropostaResposta;
import br.com.treinos.api.questionarios.QuestionarioResolver;
import br.com.treinos.api.questionarios.QuestionarioService;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * O que a importação traz além do cadastro e dos planos: avaliações físicas e respostas de anamnese, cada uma pelas
 * regras da própria rota, e o silêncio das boas-vindas para quem já era aluno. Resposta que não cabe na pergunta ligada
 * não entra (é contada), e nada é completado.
 */
@Component
class FichaImportada {

    private final AvaliacaoFisicaService avaliacoes;
    private final AnamneseService anamneses;
    private final QuestionarioService questionarios;
    private final QuestionarioResolver resolvedor;
    private final ValidadorAtualizacao validador;
    private final AutomacoesService automacoes;
    private final JsonMapper json;

    FichaImportada(AvaliacaoFisicaService avaliacoes, AnamneseService anamneses, QuestionarioService questionarios,
                   QuestionarioResolver resolvedor, ValidadorAtualizacao validador, AutomacoesService automacoes,
                   JsonMapper json) {
        this.avaliacoes = avaliacoes;
        this.anamneses = anamneses;
        this.questionarios = questionarios;
        this.resolvedor = resolvedor;
        this.validador = validador;
        this.automacoes = automacoes;
        this.json = json;
    }

    /** A versão publicada escolhida e, para cada pergunta do documento, a pergunta dela. */
    record Anamnese(UUID versaoId, Map<String, ObjectNode> porPergunta) {
    }

    static void exigirPermissoesDaAnamnese() {
        AcessoAtual.exigir("ANAMNESE_LER");
        AcessoAtual.exigir("ANAMNESE_ALTERAR");
        AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        AcessoAtual.exigir("ALUNO_SENSIVEL_ALTERAR");
    }

    private static final Set<String> TIPOS_QUE_RECEBEM =
            Set.of("TEXTO", "TEXTO_LONGO", "NUMERO", "SIM_NAO", "ESCOLHA_UNICA", "MULTIPLA_ESCOLHA");

    /** As perguntas da versão publicada que aceitam resposta escrita, para o treinador ligar antes de gravar. */
    @Transactional(readOnly = true)
    public List<PerguntaDaAnamnese> perguntas(UUID questionarioId) {
        var versao = resolvedor.publicada(questionarios.exigirAnamneseUsavel(questionarioId));
        List<PerguntaDaAnamnese> saida = new ArrayList<>();
        for (JsonNode secao : json.readTree(versao.conteudo()).path("secoes")) {
            for (JsonNode p : secao.path("perguntas")) {
                if (TIPOS_QUE_RECEBEM.contains(p.path("tipo").asString())) {
                    saida.add(new PerguntaDaAnamnese(p.path("id").asString(), p.path("rotulo").asString(""),
                            p.path("tipo").asString()));
                }
            }
        }
        return saida;
    }

    /** Questionário e perguntas conferidos antes de qualquer gravação; nulo = o treinador não ligou a anamnese. */
    Anamnese conferir(MapeamentoDaAnamnese mapeamento) {
        if (mapeamento == null) {
            return null;
        }
        var versao = resolvedor.publicada(questionarios.exigirAnamneseUsavel(mapeamento.questionarioId()));
        Map<String, ObjectNode> porId = new HashMap<>();
        for (JsonNode secao : json.readTree(versao.conteudo()).path("secoes")) {
            for (JsonNode p : secao.path("perguntas")) {
                if (p instanceof ObjectNode pergunta) {
                    porId.put(pergunta.path("id").asString(), pergunta);
                }
            }
        }
        Map<String, ObjectNode> porPergunta = new HashMap<>();
        var usadas = new HashSet<String>();
        mapeamento.perguntas().forEach((doDocumento, id) -> {
            ObjectNode pergunta = porId.get(id);
            if (pergunta == null || !usadas.add(id)) {
                throw new BadRequestException("Confira as perguntas ligadas à anamnese.", "MAPEAMENTO_INVALIDO");
            }
            porPergunta.put(doDocumento, pergunta);
        });
        return new Anamnese(versao.versaoId(), porPergunta);
    }

    /** {@code {criadas, respostas que não entraram}}. A ficha do aluno não é preenchida sozinha. */
    int[] gravarAnamnese(List<PropostaResposta> respostas, Anamnese anamnese, UUID alunoId, UUID usuarioId) {
        if (anamnese == null || respostas.isEmpty()) {
            return new int[] {0, respostas.size()};
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        ObjectNode limpas = json.createObjectNode();
        int ignoradas = 0;
        for (PropostaResposta r : respostas) {
            ObjectNode pergunta = anamnese.porPergunta().get(r.pergunta());
            if (pergunta == null || !entrou(pergunta, r.resposta(), limpas, hoje)) {
                ignoradas++;
            }
        }
        if (limpas.isEmpty()) {
            return new int[] {0, ignoradas};
        }
        if (!anamneses.importarRespondida(alunoId, anamnese.versaoId(), json.writeValueAsString(limpas), usuarioId)) {
            return new int[] {0, respostas.size()};
        }
        return new int[] {1, ignoradas};
    }

    /** Converte para o tipo da pergunta e passa pela regra do envio (sem obrigatórias nem condição). */
    private boolean entrou(ObjectNode pergunta, String texto, ObjectNode limpas, LocalDate hoje) {
        String id = pergunta.path("id").asString();
        JsonNode valor = converter(pergunta, texto.strip());
        if (valor == null) {
            return false;
        }
        ObjectNode solta = pergunta.deepCopy();
        solta.put("obrigatoria", false);
        solta.remove("mostrarSe");
        ObjectNode modelo = json.createObjectNode();
        modelo.putArray("secoes").addObject().putArray("perguntas").add(solta);
        try {
            JsonNode saida = validador.validar(modelo, json.createObjectNode().set(id, valor), false, "ANAMNESE_INVALIDA", hoje);
            if (!saida.has(id)) {
                return false;
            }
            limpas.set(id, saida.get(id));
            return true;
        } catch (ValidacaoException e) {
            return false;
        }
    }

    private JsonNode converter(ObjectNode pergunta, String texto) {
        var fabrica = json.getNodeFactory();
        return switch (pergunta.path("tipo").asString()) {
            case "TEXTO", "TEXTO_LONGO" -> fabrica.stringNode(texto);
            case "NUMERO" -> texto.matches("-?\\d{1,9}(?:[.,]\\d{1,4})?")
                    ? fabrica.numberNode(new BigDecimal(texto.replace(',', '.'))) : null;
            case "SIM_NAO" -> switch (ImportacaoAssistidaService.chaveDoNome(texto)) {
                case "sim" -> fabrica.booleanNode(true);
                case "nao" -> fabrica.booleanNode(false);
                default -> null;
            };
            case "ESCOLHA_UNICA" -> {
                String opcao = opcao(pergunta, texto);
                yield opcao == null ? null : fabrica.stringNode(opcao);
            }
            case "MULTIPLA_ESCOLHA" -> {
                var escolhas = fabrica.arrayNode();
                for (String parte : texto.split("[,;]")) {
                    String opcao = opcao(pergunta, parte);
                    if (opcao == null) {
                        yield null; // uma parte que não é opção: a resposta inteira fica de fora, nada pela metade
                    }
                    escolhas.add(opcao);
                }
                yield escolhas;
            }
            default -> null;
        };
    }

    private static String opcao(ObjectNode pergunta, String texto) {
        String chave = ImportacaoAssistidaService.chaveDoNome(texto);
        for (JsonNode o : pergunta.path("opcoes")) {
            if (chave.equals(ImportacaoAssistidaService.chaveDoNome(o.path("rotulo").asString()))) {
                return o.path("id").asString();
            }
        }
        return null;
    }

    /** {@code {gravadas, ignoradas}}. */
    int[] gravarAvaliacoes(List<PropostaAvaliacao> lista, UUID alunoId, UUID usuarioId) {
        if (lista.isEmpty()) {
            return new int[] {0, 0};
        }
        int gravadas = avaliacoes.importar(alunoId, lista.stream()
                .map(a -> new AvaliacaoFisicaService.Importada(a.data(), a.medidas(), a.observacao())).toList(), usuarioId);
        return new int[] {gravadas, lista.size() - gravadas};
    }

    void naoDarBoasVindas(UUID alunoId) {
        automacoes.naoDarBoasVindas(alunoId);
    }
}
