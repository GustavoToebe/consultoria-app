package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.anamneses.AnamneseDtos.AnamneseResumo;
import br.com.treinos.api.anamneses.AnamneseService;
import br.com.treinos.api.arte.FotoDaArte;
import br.com.treinos.api.atualizacoes.AtualizacaoService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.exames.ArquivoDeExameService;
import br.com.treinos.api.exames.ExameDtos.ArquivoResponse;
import br.com.treinos.api.exames.ExameDtos.ExameResponse;
import br.com.treinos.api.exames.ExameDtos.MarcadorResponse;
import br.com.treinos.api.exames.ExameService;
import br.com.treinos.api.fotos.ComparacaoDeFotosService;
import br.com.treinos.api.fotos.FotosProperties;
import br.com.treinos.api.importacao.assistida.RedatorLgpdImportacao;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoResponse;
import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;
import br.com.treinos.api.cuidados.CuidadoService;
import br.com.treinos.api.pagamentos.CobrancaService;
import br.com.treinos.api.pagamentos.CobrancaService.FiltroDeCobrancas;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaResponse;
import br.com.treinos.api.pagamentos.PagamentosProperties;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Leitura de financeiro, anamnese, cuidados de saúde, respostas das atualizações, exames e fotos. Cada ferramenta exige a permissão (e a chave) da tela que mostra o dado e usa o
 * serviço dela. Tudo menos o financeiro é dado de saúde: o catálogo só as deixa rodar se o dado puder ir ao provedor
 * ({@code SaudeNaIa}). Arquivo e foto só saem quando pedidos, poucos por vez, como anexo do resultado, que não é gravado.
 */
@Component
class FerramentasDeDadosSensiveis implements GrupoDeFerramentas {

    private static final int COBRANCAS = 20;
    private static final int EXAMES = 10;
    private static final int MARCADORES = 80;
    private static final int FOTOS_NA_LISTA = 40;
    private static final int ARQUIVOS_POR_CHAMADA = 3; // e ContextoDoAgente.ANEXOS_POR_MENSAGEM no total
    private static final int LADO_DA_FOTO = 1024;
    /** O resultado inteiro tem teto ({@code CatalogoDeFerramentas}); as respostas param antes e continuam em outra chamada. */
    private static final int CARACTERES_DAS_RESPOSTAS = 8_000;
    private static final int CARACTERES_DA_RESPOSTA = 800;
    private static final int CUIDADOS = 20;
    private static final Set<Tipo> ALERGIAS_E_INTOLERANCIA = Set.of(Tipo.ALERGIA_ALIMENTAR, Tipo.OUTRA_ALERGIA, Tipo.INTOLERANCIA);
    private static final int ATUALIZACOES = 3;
    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    /** Contato e documento não vão ao provedor; o resto da lista não é resposta. */
    private static final Set<String> TIPOS_FORA = Set.of("TELEFONE", "EMAIL", "ENDERECO", "INFORMATIVO", "ACEITE",
            "DATA_AUTOMATICA", "ITENS_DO_PLANO",
            // Os cuidados o assistente lê pela ferramenta própria, depois que a equipe os registra.
            "CUIDADOS_DE_SAUDE");
    private static final Set<String> DESTINOS_FORA = Set.of("NOME", "TELEFONE", "EMAIL", "CPF", "ENDERECO");

    private final AlunosDoEscopo escopo;
    private final AlunoRepository alunos;
    private final CobrancaService cobrancas;
    private final PagamentosProperties pagamentos;
    private final AnamneseService anamneses;
    private final ExameService exames;
    private final ArquivoDeExameService arquivosDeExame;
    private final ComparacaoDeFotosService comparacao;
    private final FotosProperties fotos;
    private final CuidadoService cuidados;
    private final AtualizacaoService atualizacoes;

    FerramentasDeDadosSensiveis(AlunosDoEscopo escopo, AlunoRepository alunos, CobrancaService cobrancas,
                                PagamentosProperties pagamentos, AnamneseService anamneses, ExameService exames,
                                ArquivoDeExameService arquivosDeExame, ComparacaoDeFotosService comparacao, FotosProperties fotos,
                                CuidadoService cuidados, AtualizacaoService atualizacoes) {
        this.cuidados = cuidados;
        this.atualizacoes = atualizacoes;
        this.escopo = escopo;
        this.alunos = alunos;
        this.cobrancas = cobrancas;
        this.pagamentos = pagamentos;
        this.anamneses = anamneses;
        this.exames = exames;
        this.arquivosDeExame = arquivosDeExame;
        this.comparacao = comparacao;
        this.fotos = fotos;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(
                new FerramentaDoAgente("ver_financeiro",
                        "Cobranças e situação de pagamento: com alunoId, as cobranças do aluno (em aberto primeiro); sem ele, os totais "
                                + "da consultoria e a lista das vencidas ou a vencer. Sem forma de pagamento, cartão, chaves nem documentos.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"situacao":{"type":"string","enum":["VENCIDA","A_VENCER"],"description":"Só sem alunoId. Padrão: VENCIDA."}}}""",
                        this::podeFinanceiro, this::verFinanceiro),
                new FerramentaDoAgente("ver_anamnese_aluno",
                        "Respostas da última anamnese enviada pelo aluno, sem contato nem documentos. Dado de saúde.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"aPartirDe":{"type":"integer","description":"Continuação: o proximaPergunta da resposta anterior."}},"required":["alunoId"]}""",
                        this::podeAnamnese, this::verAnamnese),
                new FerramentaDoAgente("ver_exames_aluno",
                        "Exames de um aluno: sem exameId, a lista; com exameId, os marcadores digitados. abrirArquivos=true anexa até "
                                + ARQUIVOS_POR_CHAMADA + " arquivos do exame por chamada (quando o arquivo puder ajudar). Dado de saúde.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"exameId":{"type":"string"},"abrirArquivos":{"type":"boolean"},"aPartirDe":{"type":"integer","description":"Continuação: o proximoArquivo da resposta anterior."}},"required":["alunoId"]}""",
                        this::podeExames, this::verExames),
                new FerramentaDoAgente("ver_fotos_aluno",
                        "Fotos de progresso e de anamnese de um aluno: sem fotoIds, a lista (mais novas primeiro); com fotoIds (até "
                                + ARQUIVOS_POR_CHAMADA + "), anexa as imagens. Para comparar, peça uma data por chamada, na mesma rodada. "
                                + "Dado de saúde.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"fotoIds":{"type":"array","items":{"type":"string"},"maxItems":3}},"required":["alunoId"]}""",
                        this::podeFotos, this::verFotos),
                new FerramentaDoAgente("ver_cuidados_aluno",
                        "Cuidados de saúde registrados na ficha do aluno (alergia, intolerância, lesão, dor, condição, cirurgia, medicamento, "
                                + "gestação e outras restrições), com situação, nível e orientação do treinador. Alergia, intolerância e \"não usar\" vêm "
                                + "primeiro; \"cortado\": true quer dizer que há mais na ficha do que veio. Dado de saúde.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"}},"required":["alunoId"]}""",
                        () -> AcessoAtual.pode("ALUNO_SENSIVEL_LER"), this::verCuidados),
                new FerramentaDoAgente("ver_respostas_atualizacoes",
                        "Respostas das " + ATUALIZACOES + " últimas atualizações (questionários) que o aluno enviou, sem contato nem "
                                + "documentos. Dado de saúde.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"}},"required":["alunoId"]}""",
                        () -> AcessoAtual.pode("ATUALIZACAO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"), this::verRespostas));
    }

    // ---- financeiro ----

    private boolean podeFinanceiro() {
        return pagamentos.habilitado() && AcessoAtual.pode("FINANCEIRO_LER") && AcessoAtual.pode("ALUNO_LER");
    }

    private JsonNode verFinanceiro(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("FINANCEIRO_LER");
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = Dados.uuidOpcional(entrada, "alunoId");
        ObjectNode r = Dados.objeto();
        r.put("hoje", LocalDate.now(Fuso.BRASILIA).toString());
        if (alunoId != null) {
            escopo.exigir(alunoId);
            List<CobrancaResponse> todas = cobrancas.doAluno(alunoId).stream()
                    .sorted(Comparator.comparing((CobrancaResponse c) -> !"ABERTA".equals(c.situacao().name()))).toList();
            r.put("cobrancas", todas.size()).put("vencidas", todas.stream().filter(CobrancaResponse::vencida).count());
            ArrayNode lista = r.putArray("lista");
            todas.stream().limit(COBRANCAS).forEach(c -> cobranca(lista.addObject(), c));
            return r;
        }
        String pedida = Dados.texto(entrada, "situacao");
        String situacao = pedida == null ? "VENCIDA" : pedida;
        if (!"VENCIDA".equals(situacao) && !"A_VENCER".equals(situacao)) {
            throw new ErroDaFerramenta("O campo 'situacao' deve ser VENCIDA ou A_VENCER.");
        }
        var pagina = cobrancas.listar(FiltroDeCobrancas.soSituacao(situacao, null, null), AlunosDoEscopo.responsavelTravado(), 0);
        var t = pagina.totais();
        r.put("situacao", situacao).put("total", pagina.total()).put("alunosComAtraso", t.alunosInadimplentes())
                .put("totalVencidoReais", reais(t.vencidoCentavos())).put("totalEmAbertoReais", reais(t.emAbertoCentavos()));
        ArrayNode lista = r.putArray("lista");
        pagina.itens().stream().limit(COBRANCAS).forEach(c -> {
            ctx.citar(c.alunoId());
            cobranca(lista.addObject().put("aluno", Dados.neutro(c.alunoNome())), c);
        });
        return r;
    }

    /** Sem CPF, forma, provedor, identificador externo, observação, motivo nem descrição (texto livre). */
    private static void cobranca(ObjectNode o, CobrancaResponse c) {
        o.put("tipo", c.tipo().name()).put("vencimento", String.valueOf(c.vencimento())).put("valorReais", reais(c.valorCentavos()))
                .put("situacao", c.situacao().name());
        if (c.planoNome() != null) o.put("plano", Dados.neutro(c.planoNome()));
        if (c.competencia() != null) o.put("competencia", c.competencia().toString());
        if (c.vencida()) o.put("vencida", true);
        if (c.diasDeAtraso() != null && c.diasDeAtraso() > 0) o.put("diasDeAtraso", c.diasDeAtraso());
        if (c.pagoEm() != null) o.put("pagoEm", c.pagoEm().toString());
    }

    private static BigDecimal reais(long centavos) {
        return BigDecimal.valueOf(centavos, 2);
    }

    // ---- dado de saúde ----

    /** Permissão já conferida: o aluno é da consultoria (e de quem pede, com a trava). O aceite e a opção da ficha são do catálogo. */
    private UUID alunoDaConversa(JsonNode entrada) {
        UUID alunoId = Dados.uuid(entrada, "alunoId");
        escopo.exigir(alunoId);
        if (alunos.findById(alunoId).isEmpty()) throw new ErroDaFerramenta("Aluno não encontrado.");
        return alunoId;
    }

    private boolean podeAnamnese() {
        return AcessoAtual.pode("ANAMNESE_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER");
    }

    private JsonNode verAnamnese(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ANAMNESE_LER");
        AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        UUID alunoId = alunoDaConversa(entrada);
        Integer pedida = Dados.inteiroNaFaixa(entrada, "aPartirDe", 0, 1_000);
        int inicio = pedida == null ? 0 : pedida;
        Optional<AnamneseResumo> enviada = anamneses.doAluno(alunoId).stream()
                .filter(a -> "ENVIADA".equals(a.situacao()) || "REVISADA".equals(a.situacao())).findFirst();
        ObjectNode r = Dados.objeto();
        if (enviada.isEmpty()) return r.put("anamnese", "o aluno não tem anamnese enviada");
        var d = anamneses.detalhe(enviada.get().id());
        r.put("questionario", Dados.neutro(d.questionarioNome())).put("situacao", d.situacao())
                .put("enviadaEm", String.valueOf(d.enviadaEm()));
        r.put("fonte", ctx.fonte(d.enviadaEm() == null ? "anamnese do aluno" : "anamnese de " + dia(d.enviadaEm())));
        List<String[]> respondidas = respondidas(d.modelo(), d.respostas());
        r.put("respondidas", respondidas.size());
        ArrayNode lista = r.putArray("respostas");
        int caracteres = 0;
        for (int i = inicio; i < respondidas.size(); i++) {
            String[] par = respondidas.get(i);
            caracteres += par[0].length() + par[1].length() + 30;
            if (caracteres > CARACTERES_DAS_RESPOSTAS) {
                r.put("proximaPergunta", i);
                break;
            }
            lista.addObject().put("pergunta", Dados.neutro(par[0])).put("resposta", par[1]);
        }
        return r;
    }

    /** Pergunta e resposta, sem contato, documento, endereço nem o que não é resposta. */
    private static List<String[]> respondidas(JsonNode modelo, JsonNode respostas) {
        List<String[]> respondidas = new ArrayList<>();
        for (JsonNode secao : modelo.path("secoes")) {
            for (JsonNode p : secao.path("perguntas")) {
                String tipo = p.path("tipo").asString("");
                if (TIPOS_FORA.contains(tipo) || DESTINOS_FORA.contains(p.path("destino").asString(""))) continue;
                String resposta = resposta(tipo, p, respostas.path(p.path("id").asString("")));
                if (resposta != null) respondidas.add(new String[] {p.path("rotulo").asString(""), resposta});
            }
        }
        return respondidas;
    }

    /** Sem a anotação interna, que nunca vai ao provedor (decisão 7 do plano dos cuidados de saúde). */
    private JsonNode verCuidados(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        List<CuidadoResponse> todos = cuidados.listarParaOAssistente(alunoDaConversa(entrada));
        ObjectNode r = Dados.objeto();
        r.put("total", todos.size());
        ArrayNode lista = r.putArray("cuidados");
        int caracteres = 0;
        // Antes do limite: o resolvido por último e, do que vale, alergia, intolerância e "não usar" primeiro.
        for (CuidadoResponse c : todos.stream().sorted(Comparator.comparing((CuidadoResponse c) -> c.situacao() == Situacao.RESOLVIDO)
                .thenComparing(c -> c.nivel() != Nivel.NAO_USAR && !ALERGIAS_E_INTOLERANCIA.contains(c.tipo())))
                .limit(CUIDADOS).toList()) {
            ObjectNode o = Dados.objeto();
            o.put("tipo", c.tipo().name()).put("situacao", c.situacao().name())
                    .put("nivel", c.nivel() == null ? "NAO_DEFINIDO" : c.nivel().name());
            if (c.nomeDoAlimento() != null) o.put("nomeDoAlimento", livre(c.nomeDoAlimento()));
            if (c.oQue() != null) o.put("oQue", livre(c.oQue()));
            if (c.codigo() != null) o.put("alergeno", c.codigo().name());
            if (c.grupoDoAlimento() != null) o.put("grupoDoAlimento", livre(c.grupoDoAlimento()));
            if (c.regiao() != null) o.put("regiao", c.regiaoTexto() != null ? livre(c.regiaoTexto()) : c.regiao().name());
            if (c.lado() != null) o.put("lado", c.lado().name());
            if (c.intensidade() != null) o.put("intensidade", c.intensidade());
            if (c.gravidadeInformada() != null) o.put("gravidadeInformada", livre(c.gravidadeInformada()));
            if (c.inicio() != null) o.put("inicio", c.inicio().toString());
            if (c.fim() != null) o.put("fim", c.fim().toString());
            if (c.emRecuperacao()) o.put("emRecuperacao", true);
            if (c.orientacao() != null) o.put("orientacao", livre(c.orientacao()));
            caracteres += o.toString().length();
            if (caracteres > CARACTERES_DAS_RESPOSTAS) break;
            // A fonte só de quem entrou na resposta.
            o.put("fonte", ctx.fonte(c.inicio() == null ? "cuidado de saúde na ficha" : "cuidado de saúde de " + DIA.format(c.inicio())));
            lista.add(o);
        }
        if (lista.size() < todos.size()) r.put("cortado", true);
        return r;
    }

    private JsonNode verRespostas(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ATUALIZACAO_LER");
        AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        var enviadas = atualizacoes.enviadasParaOAssistente(alunoDaConversa(entrada));
        ObjectNode r = Dados.objeto();
        r.put("enviadas", enviadas.size());
        ArrayNode lista = r.putArray("atualizacoes");
        int caracteres = 0;
        for (var d : enviadas.stream().limit(ATUALIZACOES).toList()) {
            ObjectNode o = lista.addObject().put("fonte", ctx.fonte("atualização de " + dia(d.enviadaEm())))
                    .put("enviadaEm", String.valueOf(d.enviadaEm()));
            ArrayNode respostas = o.putArray("respostas");
            for (String[] par : respondidas(d.modelo(), d.respostas())) {
                caracteres += par[0].length() + par[1].length() + 30;
                // shortcut: sem continuação; o que for cortado se lê na tela
                if (caracteres > CARACTERES_DAS_RESPOSTAS) {
                    r.put("cortado", true);
                    return r;
                }
                respostas.addObject().put("pergunta", Dados.neutro(par[0])).put("resposta", par[1]);
            }
        }
        return r;
    }

    private static String dia(Instant quando) {
        return DIA.format(LocalDate.ofInstant(quando, Fuso.BRASILIA));
    }

    /** Texto livre que vai ao provedor: sem contato nem documento, e sem fechar o envelope. */
    private static String livre(String texto) {
        return Dados.neutro(semEndereco(RedatorLgpdImportacao.redigir(texto).textoRedigido()));
    }

    // shortcut: só logradouro seguido de número; rua sem número passa (o aviso diz "quando reconhecidos")
    private static final Pattern ENDERECO = Pattern.compile("(?iu)\\b(?:rua|r\\.|avenida|av\\.?|travessa|alameda|rodovia|estrada|pra[çc]a)\\s+"
            + "[^\\n;:!?]{2,60}?(?:,\\s*(?:n[º°o.]*\\s*)?|\\s+(?:n[º°.]+|n[úu]mero)\\s*)\\d{1,5}(?!\\d|[.,]\\d|\\s*(?:km|m\\b|min|x\\b|vezes|kg|h\\b|%))");

    static String semEndereco(String texto) {
        return ENDERECO.matcher(texto).replaceAll("[ENDERECO_EXTRAIDO]");
    }

    /** A resposta em texto, com o rótulo das opções; nulo = sem resposta (ou formato que não se descreve). */
    private static String resposta(String tipo, JsonNode pergunta, JsonNode valor) {
        if (valor.isMissingNode() || valor.isNull()) return null;
        String texto;
        if ("FOTOS".equals(tipo)) {
            texto = valor.size() + " foto(s): veja com ver_fotos_aluno";
        } else if (valor.isBoolean()) {
            texto = valor.asBoolean() ? "sim" : "não";
        } else if (valor.isArray()) {
            Map<String, String> opcoes = rotulos(pergunta.path("opcoes"));
            texto = String.join(", ", valor.valueStream().map(v -> opcoes.getOrDefault(v.asString(""), v.asString(""))).toList());
        } else if (valor.isObject()) {
            // GRADE (linha -> coluna ou colunas) e NOTAS_POR_DIA (dia -> nota)
            Map<String, String> linhas = rotulos(pergunta.path("linhas"));
            Map<String, String> colunas = rotulos(pergunta.path("colunas"));
            texto = String.join("; ", valor.properties().stream().filter(e -> !e.getValue().isNull()).map(e -> {
                JsonNode v = e.getValue();
                List<String> marcadas = (v.isArray() ? v.valueStream().toList() : List.of(v)).stream()
                        .map(c -> colunas.getOrDefault(c.asString(""), c.asString(""))).toList();
                return linhas.getOrDefault(e.getKey(), "dia " + e.getKey()) + ": " + String.join(", ", marcadas);
            }).toList());
        } else {
            texto = "ESCOLHA_UNICA".equals(tipo)
                    ? rotulos(pergunta.path("opcoes")).getOrDefault(valor.asString(""), valor.asString(""))
                    : valor.asString("");
            if (pergunta.hasNonNull("unidade")) texto += " " + pergunta.path("unidade").asString("");
        }
        if (texto.isBlank()) return null;
        texto = livre(texto);
        return texto.length() > CARACTERES_DA_RESPOSTA ? texto.substring(0, CARACTERES_DA_RESPOSTA) + " (cortada)" : texto;
    }

    private static Map<String, String> rotulos(JsonNode opcoes) {
        Map<String, String> m = new LinkedHashMap<>();
        opcoes.forEach(o -> m.put(o.path("id").asString(""), o.path("rotulo").asString("")));
        return m;
    }

    private boolean podeExames() {
        return AcessoAtual.pode("EXAME_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER");
    }

    private JsonNode verExames(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("EXAME_LER");
        AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        UUID alunoId = alunoDaConversa(entrada);
        UUID exameId = Dados.uuidOpcional(entrada, "exameId");
        List<ExameResponse> todos = exames.listar(alunoId).exames();
        ObjectNode r = Dados.objeto();
        if (exameId == null) {
            r.put("total", todos.size());
            ArrayNode lista = r.putArray("exames");
            todos.stream().limit(EXAMES).forEach(e -> exame(lista.addObject(), e).put("marcadores", e.marcadores().size()));
            return r;
        }
        ExameResponse exame = todos.stream().filter(e -> e.id().equals(exameId)).findFirst()
                .orElseThrow(() -> new ErroDaFerramenta("Exame não encontrado."));
        exame(r, exame);
        r.put("fonte", ctx.fonte(exame.dataColeta() == null ? "exame sem data" : "exame de " + DIA.format(exame.dataColeta())));
        ArrayNode marcadores = r.putArray("marcadores");
        exame.marcadores().stream().limit(MARCADORES).forEach((MarcadorResponse m) -> {
            ObjectNode o = marcadores.addObject().put("nome", Dados.neutro(m.nome())).put("valor", Dados.neutro(m.valor()));
            if (m.unidade() != null) o.put("unidade", Dados.neutro(m.unidade()));
            if (m.faixaDoLaudo() != null) o.put("faixaDoLaudo", Dados.neutro(m.faixaDoLaudo()));
            if (m.foraDaFaixaNoLaudo()) o.put("foraDaFaixaNoLaudo", true);
        });
        if (entrada.path("abrirArquivos").asBoolean(false) && !exame.arquivos().isEmpty()) {
            Integer inicio = Dados.inteiroNaFaixa(entrada, "aPartirDe", 0, exame.arquivos().size() - 1);
            anexarArquivos(r, ctx, alunoId, exame, inicio == null ? 0 : inicio);
        }
        return r;
    }

    private static ObjectNode exame(ObjectNode o, ExameResponse e) {
        o.put("exameId", e.id().toString()).put("data", String.valueOf(e.dataColeta())).put("situacao", e.situacao())
                .put("arquivos", e.arquivos().size());
        if (e.laboratorio() != null) o.put("laboratorio", Dados.neutro(e.laboratorio()));
        return o;
    }

    private void anexarArquivos(ObjectNode r, ContextoDoAgente ctx, UUID alunoId, ExameResponse exame, int inicio) {
        int cabem = Math.min(Math.min(ARQUIVOS_POR_CHAMADA, exame.arquivos().size() - inicio), ctx.vagasDeAnexo());
        if (cabem <= 0) throw new ErroDaFerramenta("O limite de arquivos desta mensagem acabou: peça em outra mensagem.");
        var prontos = arquivosDeExame.paraOAssistente(alunoId, exame.id(),
                exame.arquivos().stream().skip(inicio).limit(cabem).map(ArquivoResponse::id).toList());
        ArrayNode abertos = r.putArray("abertos");
        for (int i = 0; i < prontos.size(); i++) {
            String nome = "Arquivo " + (inicio + i + 1) + " do exame";
            var arquivo = prontos.get(i);
            if (arquivo.isEmpty()) {
                abertos.add(nome + ": grande demais ou ilegível; abra pela tela da ficha");
                continue;
            }
            var a = arquivo.get();
            if ("text".equals(a.bloco())) {
                ctx.anexar(blocoDeTexto(Dados.envelope(nome + " (texto do laudo):\n" + a.conteudo())));
            } else {
                ctx.anexar(blocoDeTexto(nome + ":"), blocoBase64(a.bloco(), a.mediaType(), a.conteudo()));
            }
            abertos.add(nome + ": anexado");
        }
        if (inicio + cabem < exame.arquivos().size()) r.put("proximoArquivo", inicio + cabem);
    }

    private boolean podeFotos() {
        return fotos.habilitado() && AcessoAtual.pode("ATUALIZACAO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER");
    }

    private JsonNode verFotos(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ATUALIZACAO_LER");
        AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        UUID alunoId = alunoDaConversa(entrada);
        List<ComparacaoDeFotosService.Item> linha = comparacao.linhaDoTempo(alunoId);
        // foto da anamnese só vem com a permissão: perdê-la esconde a conversa que a mostrou
        if (linha.stream().anyMatch(f -> "ANAMNESE".equals(f.origem()))) ctx.exigir("ANAMNESE_LER");
        ObjectNode r = Dados.objeto();
        List<String> pedidas = entrada.path("fotoIds").valueStream().map(n -> n.asString("")).distinct().toList();
        if (pedidas.isEmpty()) {
            r.put("total", linha.size());
            ArrayNode lista = r.putArray("fotos");
            linha.reversed().stream().limit(FOTOS_NA_LISTA).forEach(f -> foto(lista.addObject(), f));
            return r;
        }
        if (pedidas.size() > Math.min(ARQUIVOS_POR_CHAMADA, ctx.vagasDeAnexo())) {
            throw new ErroDaFerramenta("Só cabem " + ARQUIVOS_POR_CHAMADA + " fotos por chamada e "
                    + ContextoDoAgente.ANEXOS_POR_MENSAGEM + " arquivos por mensagem.");
        }
        // todas conferidas antes de abrir a primeira: cada uma aberta fica na auditoria
        List<ComparacaoDeFotosService.Item> escolhidas = pedidas.stream().map(id -> linha.stream()
                .filter(f -> f.fotoId().toString().equals(id)).findFirst()
                .orElseThrow(() -> new ErroDaFerramenta("Foto não encontrada."))).toList();
        ArrayNode abertas = r.putArray("fotos");
        for (var f : escolhidas) {
            byte[] jpeg = FotoDaArte.reduzida(comparacao.baixar(alunoId, f.fotoId()), LADO_DA_FOTO);
            ctx.anexar(blocoDeTexto("Foto de " + f.data() + ", " + f.posicao() + ":"),
                    blocoBase64("image", "image/jpeg", Base64.getEncoder().encodeToString(jpeg)));
            ObjectNode aberta = abertas.addObject();
            foto(aberta, f);
            aberta.put("fonte", ctx.fonte("foto de " + DIA.format(f.data()) + " (" + f.posicao().toLowerCase(Locale.ROOT) + ")"));
        }
        return r;
    }

    private static void foto(ObjectNode o, ComparacaoDeFotosService.Item f) {
        o.put("fotoId", f.fotoId().toString()).put("data", String.valueOf(f.data())).put("origem", f.origem())
                .put("posicao", Dados.neutro(f.posicao()));
    }

    private static ObjectNode blocoDeTexto(String texto) {
        return Dados.objeto().put("type", "text").put("text", texto);
    }

    private static ObjectNode blocoBase64(String tipo, String mediaType, String dados) {
        ObjectNode bloco = Dados.objeto().put("type", tipo);
        bloco.putObject("source").put("type", "base64").put("media_type", mediaType).put("data", dados);
        // as fontes vão com citação ligada na mesma mensagem, e a API não aceita documento com e sem citação misturados
        if ("document".equals(tipo)) bloco.putObject("citations").put("enabled", true);
        return bloco;
    }
}
