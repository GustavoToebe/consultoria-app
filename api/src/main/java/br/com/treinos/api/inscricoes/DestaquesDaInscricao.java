package br.com.treinos.api.inscricoes;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.InscricaoDtos.Destaques;
import br.com.treinos.api.inscricoes.InscricaoDtos.OpcaoDeDestaque;
import br.com.treinos.api.inscricoes.InscricaoDtos.PerguntaDeDestaque;
import br.com.treinos.api.inscricoes.InscricaoDtos.RespostaDestaque;
import br.com.treinos.api.questionarios.Finalidade;
import br.com.treinos.api.questionarios.QuestionarioRepository;
import br.com.treinos.api.questionarios.QuestionarioResolver;
import br.com.treinos.api.questionarios.TipoPergunta;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.FiltrosDeLista;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * As perguntas do formulário de inscrição que o treinador pôs em destaque (até 3 por consultoria, pelo id da pergunta, sem
 * tocar em versão publicada): o que o cartão mostra, o filtro e a conversão por resposta. Só escolha única e sim/não. O
 * texto sai da versão que a pessoa respondeu. Respostas da aceita seguem a regra do detalhe: sem
 * {@code ALUNO_SENSIVEL_LER} contam como "Não respondeu".
 */
@Service
public class DestaquesDaInscricao {

    static final int MAXIMO = 3;
    /** Valor do filtro para quem não respondeu a pergunta. */
    static final String SEM_RESPOSTA = "SEM_RESPOSTA";

    private final ConsultoriaRepository consultorias;
    private final QuestionarioRepository questionarios;
    private final QuestionarioResolver resolver;
    private final InscricaoRepository inscricoes;
    private final JsonMapper json;
    private final Auditoria auditoria;

    DestaquesDaInscricao(ConsultoriaRepository consultorias, QuestionarioRepository questionarios,
                         QuestionarioResolver resolver, InscricaoRepository inscricoes, JsonMapper json, Auditoria auditoria) {
        this.consultorias = consultorias;
        this.questionarios = questionarios;
        this.resolver = resolver;
        this.inscricoes = inscricoes;
        this.json = json;
        this.auditoria = auditoria;
    }

    List<String> escolhidas() {
        String gravadas = consultorias.destaquesDaInscricao(TenantContext.get());
        return gravadas == null ? List.of() : List.of(gravadas.split(","));
    }

    /** Inscrição → respostas às perguntas em destaque, na ordem escolhida; quem não respondeu nenhuma fica fora. */
    Map<UUID, List<RespostaDestaque>> de(List<ProfissaoDaInscricao.Linha> linhas) {
        List<String> escolhidas = escolhidas();
        if (escolhidas.isEmpty()) return Map.of();
        boolean veAceita = AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        Map<UUID, Map<String, JsonNode>> versoes = new HashMap<>();
        Map<UUID, List<RespostaDestaque>> resultado = new HashMap<>();
        for (var l : linhas) {
            if (l.versaoId() == null || l.respostas() == null || (l.aceita() && !veAceita)) continue;
            Map<String, JsonNode> perguntas = versoes.computeIfAbsent(l.versaoId(),
                    v -> perguntasFechadas(resolver.fixa(v).conteudo()));
            JsonNode respostas = json.readTree(l.respostas());
            List<RespostaDestaque> dela = new ArrayList<>();
            for (String id : escolhidas) {
                JsonNode p = perguntas.get(id);
                if (p == null) continue;
                JsonNode r = respostas.path(id);
                for (OpcaoDeDestaque o : opcoes(p)) {
                    if (marcada(r, o.valor())) dela.add(new RespostaDestaque(id, rotulo(p), o.valor(), o.rotulo()));
                }
            }
            if (!dela.isEmpty()) resultado.put(l.id(), dela);
        }
        return resultado;
    }

    /**
     * O filtro pedido ({@code destaque=perguntaId:valor}, repetido): pergunta → valores aceitos (OU na pergunta, E entre
     * perguntas). Pergunta que não está em destaque ou formato errado = 400 {@code FILTRO_INVALIDO}, sem repetir o valor.
     */
    Map<String, List<String>> filtro(List<String> crus) {
        List<String> valores = FiltrosDeLista.valores(crus, "destaque");
        if (valores.isEmpty()) return Map.of();
        List<String> escolhidas = escolhidas();
        Map<String, List<String>> pedido = new LinkedHashMap<>();
        for (String v : valores) {
            int corte = v.indexOf(':');
            if (corte < 1 || corte == v.length() - 1 || !escolhidas.contains(v.substring(0, corte))) {
                throw new BadRequestException("Filtro de destaque inválido.", "FILTRO_INVALIDO");
            }
            pedido.computeIfAbsent(v.substring(0, corte), id -> new ArrayList<>()).add(v.substring(corte + 1));
        }
        return pedido;
    }

    static boolean passa(Map<String, List<String>> pedido, List<RespostaDestaque> respostas) {
        return pedido.entrySet().stream().allMatch(e -> {
            String valor = respostas == null ? SEM_RESPOSTA : respostas.stream()
                    .filter(r -> r.perguntaId().equals(e.getKey())).map(RespostaDestaque::valor).findFirst().orElse(SEM_RESPOSTA);
            return e.getValue().contains(valor);
        });
    }

    /** As escolhidas (com as opções de todas as versões já respondidas) e as que dá para escolher agora. */
    @Transactional(readOnly = true)
    public Destaques ler() {
        Map<String, PerguntaDeDestaque> disponiveis = disponiveis();
        List<String> escolhidas = escolhidas();
        if (escolhidas.isEmpty()) return new Destaques(List.of(), List.copyOf(disponiveis.values()));
        List<JsonNode> antigas = inscricoes.versoesRespondidas().stream()
                .map(v -> resolver.fixa(v)).sorted((a, b) -> Integer.compare(b.numero(), a.numero()))
                .map(v -> perguntasFechadas(v.conteudo())).<JsonNode>mapMulti((mapa, saida) -> mapa.values().forEach(saida))
                .toList();
        List<PerguntaDeDestaque> lista = new ArrayList<>();
        for (String id : escolhidas) {
            PerguntaDeDestaque atual = disponiveis.get(id);
            Map<String, String> opcoes = new LinkedHashMap<>();
            if (atual != null) atual.opcoes().forEach(o -> opcoes.put(o.valor(), o.rotulo()));
            String rotulo = atual == null ? null : atual.rotulo();
            TipoPergunta tipo = atual == null ? null : atual.tipo();
            for (JsonNode p : antigas) {
                if (!id.equals(p.path("id").asString(""))) continue;
                if (rotulo == null) {
                    rotulo = rotulo(p);
                    tipo = TipoPergunta.valueOf(p.path("tipo").asString());
                }
                opcoes(p).forEach(o -> opcoes.putIfAbsent(o.valor(), o.rotulo()));
            }
            // Saiu do formulário e ninguém respondeu: não há o que mostrar, mas continua marcada (dá para tirar).
            lista.add(new PerguntaDeDestaque(id, rotulo, tipo, opcoes.entrySet().stream()
                    .map(o -> new OpcaoDeDestaque(o.getKey(), o.getValue())).toList(), atual != null));
        }
        return new Destaques(lista, List.copyOf(disponiveis.values()));
    }

    /** Grava a lista inteira (vazia = sem destaque). Uma já escolhida que saiu do formulário pode continuar. */
    @Transactional
    public Destaques escolher(List<String> ids) {
        List<String> atuais = escolhidas();
        Map<String, PerguntaDeDestaque> disponiveis = disponiveis();
        if (ids.stream().distinct().count() != ids.size()
                || !ids.stream().allMatch(id -> disponiveis.containsKey(id) || atuais.contains(id))) {
            throw new ValidacaoException("Confira os campos.", "DESTAQUE_INVALIDO", List.of(new ApiError.FieldError(
                    "perguntaIds", "Escolha perguntas de escolha única ou de sim ou não do formulário, sem repetir.")));
        }
        if (!ids.equals(atuais)) {
            consultorias.gravarDestaquesDaInscricao(TenantContext.get(), ids.isEmpty() ? null : String.join(",", ids));
            auditoria.registrarEvento("INSCRICAO_DESTAQUES_ALTERADOS", "CONSULTORIA", null,
                    "Alterou as perguntas em destaque dos interessados.");
        }
        return ler();
    }

    /** Escolha única e sim/não das versões publicadas dos formulários de inscrição não arquivados. */
    private Map<String, PerguntaDeDestaque> disponiveis() {
        Map<String, PerguntaDeDestaque> resultado = new LinkedHashMap<>();
        for (var q : questionarios.findByArquivadoAndFinalidadeOrderByNomeAsc(false, Finalidade.INSCRICAO)) {
            if (q.getVersaoPublicada() <= 0) continue;
            perguntasFechadas(resolver.publicada(q).conteudo()).forEach((id, p) -> resultado.putIfAbsent(id,
                    new PerguntaDeDestaque(id, rotulo(p), TipoPergunta.valueOf(p.path("tipo").asString()), opcoes(p), true)));
        }
        return resultado;
    }

    private Map<String, JsonNode> perguntasFechadas(String conteudo) {
        Map<String, JsonNode> perguntas = new LinkedHashMap<>();
        for (JsonNode secao : json.readTree(conteudo).path("secoes")) {
            for (JsonNode p : secao.path("perguntas")) {
                String tipo = p.path("tipo").asString("");
                if (TipoPergunta.ESCOLHA_UNICA.name().equals(tipo) || TipoPergunta.SIM_NAO.name().equals(tipo)) {
                    perguntas.put(p.path("id").asString(""), p);
                }
            }
        }
        return perguntas;
    }

    private static String rotulo(JsonNode p) {
        String curto = p.path("rotuloCurto").asString("");
        return curto.isBlank() ? p.path("rotulo").asString("") : curto;
    }

    /** O sim/não é gravado como booleano; no filtro e no cartão vale "sim"/"nao" (como na condição das perguntas). */
    private static List<OpcaoDeDestaque> opcoes(JsonNode p) {
        if (TipoPergunta.SIM_NAO.name().equals(p.path("tipo").asString(""))) {
            return List.of(new OpcaoDeDestaque("sim", "Sim"), new OpcaoDeDestaque("nao", "Não"));
        }
        List<OpcaoDeDestaque> opcoes = new ArrayList<>();
        for (JsonNode o : p.path("opcoes")) {
            opcoes.add(new OpcaoDeDestaque(o.path("id").asString(""), o.path("rotulo").asString("")));
        }
        return opcoes;
    }

    private static boolean marcada(JsonNode resposta, String valor) {
        if (resposta.isBoolean()) return valor.equals(resposta.asBoolean() ? "sim" : "nao");
        return resposta.isString() && resposta.asString().equals(valor);
    }
}
