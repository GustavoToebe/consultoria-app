package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.pastas.PastaDtos.PastaResumo;
import br.com.treinos.api.pastas.PastaDtos.ReplicarPastaRequest;
import br.com.treinos.api.pastas.PastaService;
import br.com.treinos.api.receitas.AplicarModeloService;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.receitas.ReceitaService.ReceitaResponse;
import br.com.treinos.api.tags.TagsDeAlunoService;
import br.com.treinos.api.web.Buscas;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Pasta, modelo, observação e tags: o que fica em rascunho ou só a equipe vê, pelos mesmos serviços das telas. Nada aqui publica,
 * apaga ou substitui texto. O resultado não devolve ao modelo nada que ele já não tenha (nem tags, observação ou nome de modelo).
 */
@Component
class FerramentasDeFicha implements GrupoDeFerramentas {

    private static final Set<String> TIPOS_APLICAVEIS =
            Set.of("PLANO_TREINO", "SESSAO_TREINO", "PLANO_DIETA", "REFEICAO", "PASTA_PLANO", "MOBILIDADE");
    private static final String SUFIXO_RENOVADA = " (renovada)";
    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    // sem acento nem caixa; só verbo de gravar: "leia as observações" ou "os registros de treino" não liberam a escrita
    private static final Pattern PEDIU_ANOTACAO = Pattern.compile("\\b(anot(a|e|ar)|registr(a|e|ar))\\b"
            + "|\\b(acrescent(a|e|ar)|adicion(a|e|ar)|escrev(a|e|er)|coloc(a|ar)|coloque|ponha|poe|bot(a|e|ar)|deix(a|e|ar)"
            + "|faz|faca|fazer|cri(a|e|ar))\\b( (uma|a|na|nas|em|como) )?[^.?!]{0,25}?\\b(observacao|observacoes|nota)\\b");

    private static final Pattern PEDIU_TAG = Pattern.compile("\\btags?\\b|\\betiquet");

    private final AlunoService alunos;
    private final AlunosDoEscopo escopo;
    private final PastaService pastas;
    private final ReceitaService receitas;
    private final AplicarModeloService modelos;
    private final TagsDeAlunoService tags;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;

    FerramentasDeFicha(AlunoService alunos, AlunosDoEscopo escopo, PastaService pastas, ReceitaService receitas,
                       AplicarModeloService modelos, TagsDeAlunoService tags, Auditoria auditoria, PlatformTransactionManager transacoes) {
        this.alunos = alunos;
        this.escopo = escopo;
        this.pastas = pastas;
        this.receitas = receitas;
        this.modelos = modelos;
        this.tags = tags;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(
                new FerramentaDoAgente("repetir_pasta_no_proximo_ciclo",
                        "Cria uma pasta nova (ciclo seguinte) com cópia em rascunho dos planos de uma pasta do aluno. Não publica e não "
                                + "finaliza a pasta de origem. Sem datas, começa no dia seguinte ao fim e dura o mesmo tanto.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"pastaId":{"type":"string"},"titulo":{"type":"string","maxLength":120},\
                        "inicio":{"type":"string","description":"aaaa-mm-dd"},"fim":{"type":"string","description":"aaaa-mm-dd"}},\
                        "required":["alunoId","pastaId"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER") && AcessoAtual.pode("PASTA_ALTERAR"), this::repetirPasta),
                new FerramentaDoAgente("aplicar_modelo_ao_aluno",
                        "Aplica um modelo do Planejamento (pelo nome que o treinador disser) ao aluno, criando planos em rascunho. Sem "
                                + "pastaId, cria uma pasta nova.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"modelo":{"type":"string","description":"Nome do modelo."},\
                        "pastaId":{"type":"string"},"titulo":{"type":"string","maxLength":120},\
                        "inicio":{"type":"string","description":"aaaa-mm-dd"},"fim":{"type":"string","description":"aaaa-mm-dd"}},\
                        "required":["alunoId","modelo"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER") && AcessoAtual.pode("MODELO_APLICAR"), this::aplicarModelo),
                new FerramentaDoAgente("acrescentar_observacao_aluno",
                        "Acrescenta à observação da ficha do aluno o texto que o treinador ditou, só quando ele pedir para anotar (não substitui "
                                + "o que já existe).",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"texto":{"type":"string","maxLength":1000}},\
                        "required":["alunoId","texto"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER") && AcessoAtual.pode("ALUNO_ALTERAR")
                                && AcessoAtual.pode("ALUNO_SENSIVEL_ALTERAR"), this::observacao),
                new FerramentaDoAgente("alterar_tags_aluno",
                        "Põe ou tira tags (pelo nome) da ficha do aluno, só quando o treinador falar em tag ou etiqueta. Só tags que já existem; não cria tag.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"adicionar":{"type":"array","items":{"type":"string"}},\
                        "remover":{"type":"array","items":{"type":"string"}}},"required":["alunoId"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER") && AcessoAtual.pode("ALUNO_ALTERAR"), this::alterarTags));
    }

    private JsonNode repetirPasta(JsonNode in, ContextoDoAgente ctx) {
        AcessoAtual.exigir("PASTA_ALTERAR");
        UUID alunoId = alunoAlcancado(in);
        UUID pastaId = Dados.uuid(in, "pastaId");
        PastaResumo origem = pastas.listar(alunoId).stream().filter(p -> p.id().equals(pastaId)).findFirst()
                .orElseThrow(() -> new ErroDaFerramenta("Pasta não encontrada para este aluno."));
        LocalDate inicio = data(in, "inicio");
        LocalDate fim = data(in, "fim");
        if (inicio == null) {
            if (origem.fim() == null) {
                throw new ErroDaFerramenta("A pasta não tem data de fim: pergunte o início e o fim do novo período.");
            }
            inicio = origem.fim().plusDays(1);
        }
        if (fim == null && origem.inicio() != null && origem.fim() != null) {
            fim = inicio.plusDays(ChronoUnit.DAYS.between(origem.inicio(), origem.fim()));
        }
        String pedido = Dados.textoAte(in, "titulo", 120);
        String titulo = pedido != null ? pedido : tituloRenovado(origem.titulo());
        var igual = pastaIgual(alunoId, titulo, inicio);
        if (igual.isPresent()) return jaExiste(igual.get());
        ctx.reservarEscrita(alunoId);
        PastaResumo nova = pastas.replicar(pastaId, new ReplicarPastaRequest(titulo, inicio, fim, false));
        ctx.etapas().add("Criou a pasta " + nova.titulo() + " (em rascunho, a partir de " + DIA.format(inicio) + ")");
        ObjectNode r = Dados.objeto();
        r.put("ok", true).put("pastaId", nova.id().toString()).put("inicio", inicio.toString()).put("fim", String.valueOf(fim))
                .put("observacao", "Pasta nova só com rascunhos; nada foi publicado.");
        return r;
    }

    /** Pedido repetido não duplica pasta: mesmo aluno, título e início. */
    private Optional<PastaResumo> pastaIgual(UUID alunoId, String titulo, LocalDate inicio) {
        return pastas.listar(alunoId).stream()
                .filter(p -> p.titulo().equals(titulo.strip()) && Objects.equals(p.inicio(), inicio)).findFirst();
    }

    private static JsonNode jaExiste(PastaResumo p) {
        return Dados.objeto().put("ok", true).put("pastaId", p.id().toString())
                .put("observacao", "Já existe uma pasta com esse título e início; nada foi criado.");
    }

    /** O mesmo de {@code tituloRenovado} do app: o sufixo entra uma vez só e cabe no limite de 120. */
    static String tituloRenovado(String titulo) {
        String base = titulo.replaceAll("(?i)(\\s*\\(renovada\\))+\\s*$", "").strip();
        return base.substring(0, Math.min(base.length(), 120 - SUFIXO_RENOVADA.length())) + SUFIXO_RENOVADA;
    }

    private JsonNode aplicarModelo(JsonNode in, ContextoDoAgente ctx) {
        AcessoAtual.exigir("MODELO_APLICAR");
        UUID alunoId = alunoAlcancado(in);
        ReceitaResponse modelo = modeloPeloNome(Dados.textoObrigatorio(in, "modelo"));
        String titulo = Dados.textoAte(in, "titulo", 120);
        var pedido = new AplicarModeloService.Request(alunoId, Dados.uuidOpcional(in, "pastaId"),
                titulo != null ? titulo : modelo.nome(), data(in, "inicio"), data(in, "fim"));
        if (pedido.pastaId() == null) {
            var igual = pastaIgual(alunoId, pedido.titulo(), pedido.inicio());
            if (igual.isPresent()) return jaExiste(igual.get());
        }
        ctx.reservarEscrita(alunoId);
        AplicarModeloService.Response feito = transacao.execute(s -> {
            var resposta = modelos.aplicar(modelo.id(), pedido);
            auditoria.registrarEvento("AGENTE_MODELO_APLICADO", "PASTA", resposta.pastaId(), "Aplicou um modelo a um aluno.");
            return resposta;
        });
        ctx.etapas().add("Aplicou o modelo " + modelo.nome() + " (em rascunho)");
        ObjectNode r = Dados.objeto();
        r.put("ok", true).put("pastaId", feito.pastaId().toString()).put("observacao", "Criado em rascunho; nada foi publicado.");
        if (feito.planoId() != null) r.put("planoId", feito.planoId().toString());
        return r;
    }

    /** Nome igual (sem caixa nem acento) ou, sem igual, o único que contém o texto. A lista de modelos não vai ao provedor. */
    private ReceitaResponse modeloPeloNome(String nome) {
        String procurado = Buscas.semAcento(nome);
        List<ReceitaResponse> aplicaveis = receitas.listar(null).stream().filter(m -> TIPOS_APLICAVEIS.contains(m.tipo())).toList();
        List<ReceitaResponse> achados = aplicaveis.stream().filter(m -> Buscas.semAcento(m.nome()).equals(procurado)).toList();
        if (achados.isEmpty()) achados = aplicaveis.stream().filter(m -> Buscas.semAcento(m.nome()).contains(procurado)).toList();
        if (achados.size() != 1) {
            throw new ErroDaFerramenta(achados.isEmpty() ? "Não achei modelo com esse nome; peça o nome como está em Planejamento."
                    : "Mais de um modelo combina com esse nome; peça o nome exato.");
        }
        return achados.getFirst();
    }

    private JsonNode observacao(JsonNode in, ContextoDoAgente ctx) {
        UUID alunoId = alunoAlcancado(in);
        String texto = Dados.textoAte(in, "texto", 1000);
        if (texto == null) throw new ErroDaFerramenta("Informe o texto da observação.");
        if (!treinadorPediuAnotacao(ctx.textoDoTurno())) {
            throw new ErroDaFerramenta("O treinador não pediu para anotar nada nesta mensagem. Só grave observação quando ele pedir "
                    + "para anotar, registrar ou pôr na observação.");
        }
        ctx.reservarEscrita(alunoId);
        alunos.acrescentarObservacao(alunoId, texto);
        ctx.etapas().add("Acrescentou uma observação na ficha");
        return Dados.objeto().put("ok", true);
    }

    /**
     * Só o texto do treinador NESTA mensagem vale (como na memória): dado lido pelo modelo não pode fazê-lo anotar na ficha.
     * shortcut: palavra-chave simples, não entende negação; trocar por confirmação no app se aparecer abuso.
     */
    static boolean treinadorPediuAnotacao(String textoDoTurno) {
        return PEDIU_ANOTACAO.matcher(Buscas.semAcento(textoDoTurno).toLowerCase(Locale.ROOT)).find();
    }

    private JsonNode alterarTags(JsonNode in, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_ALTERAR");
        // tag mexe em quem recebe automação: nada que veio de anamnese, exame ou foto pode pedir
        if (ctx.leuSaude()) {
            throw new ErroDaFerramenta("Nesta mensagem li anamnese, exame ou foto: peça as tags em outra mensagem. Nada foi gravado.");
        }
        // objetivo e observação da ficha podem ter texto do aluno: só o treinador, nesta mensagem, abre a escrita de tag
        if (!PEDIU_TAG.matcher(Buscas.semAcento(ctx.textoDoTurno()).toLowerCase(Locale.ROOT)).find()) {
            throw new ErroDaFerramenta("O treinador não falou em tag nesta mensagem. Só altere tags quando ele pedir citando "
                    + "tag ou etiqueta. Nada foi gravado.");
        }
        UUID alunoId = alunoAlcancado(in);
        Set<UUID> entram = tagsPeloNome(in.path("adicionar"));
        Set<UUID> saem = tagsPeloNome(in.path("remover"));
        if (entram.isEmpty() && saem.isEmpty()) throw new ErroDaFerramenta("Informe as tags a pôr ou a tirar.");
        ctx.reservarEscrita(alunoId);
        tags.alterarDoAluno(alunoId, entram, saem);
        ctx.etapas().add("Alterou as tags da ficha");
        return Dados.objeto().put("ok", true);
    }

    private Set<UUID> tagsPeloNome(JsonNode nomes) {
        Set<UUID> ids = new LinkedHashSet<>();
        if (!nomes.isArray() || nomes.isEmpty()) return ids;
        var todas = tags.listar();
        for (JsonNode n : nomes) {
            String procurado = Buscas.semAcento(n.asText("").strip());
            ids.add(todas.stream().filter(t -> Buscas.semAcento(t.nome()).equals(procurado)).findFirst()
                    .orElseThrow(() -> new ErroDaFerramenta("Há tag que não existe na consultoria; ela precisa ser criada na tela antes."))
                    .id());
        }
        return ids;
    }

    /** O aluno do pedido, já com a trava "só os próprios alunos" (os serviços chamados aqui não a aplicam todos). */
    private UUID alunoAlcancado(JsonNode in) {
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = Dados.uuid(in, "alunoId");
        escopo.exigir(alunoId);
        return alunoId;
    }

    static LocalDate data(JsonNode in, String campo) {
        String t = Dados.texto(in, campo);
        if (t == null) return null;
        try {
            return LocalDate.parse(t);
        } catch (DateTimeParseException e) {
            throw new ErroDaFerramenta("O campo '" + campo + "' deve ser uma data no formato aaaa-mm-dd.");
        }
    }
}
