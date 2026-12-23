package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.RascunhosDoAgente;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe;
import br.com.treinos.api.alunos.dto.AlunoDtos.PaginaAlunos;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.pastas.PastaService;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoResumo;
import br.com.treinos.api.treino.PlanoTreinoService;
import br.com.treinos.api.web.Buscas;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.UUID;

/**
 * Ferramentas de LEITURA. Cada uma exige a permissão da rota equivalente do treinador e devolve só o mínimo para o modelo: nome do
 * aluno, nunca CPF, endereço, e-mail nem telefone; objetivo e observações só com {@code ALUNO_SENSIVEL_LER}; nunca ergogênicos.
 */
@Component
class FerramentasDeConsulta implements GrupoDeFerramentas {

    private static final int LIMITE_DE_ALUNOS = 10;
    private static final int LIMITE_DA_BIBLIOTECA = 15;

    private final AlunoService alunos;
    private final AlunosDoEscopo escopo;
    private final RascunhosDoAgente rascunhos;
    private final PastaService pastas;
    private final PlanoTreinoService treinos;
    private final PlanoDietaService dietas;
    private final ExercicioRepository exercicios;
    private final AlimentoRepository alimentos;
    private final JsonMapper json;

    FerramentasDeConsulta(AlunoService alunos, AlunosDoEscopo escopo, RascunhosDoAgente rascunhos, PastaService pastas,
                          PlanoTreinoService treinos, PlanoDietaService dietas, ExercicioRepository exercicios, AlimentoRepository alimentos, JsonMapper json) {
        this.alunos = alunos;
        this.escopo = escopo;
        this.rascunhos = rascunhos;
        this.pastas = pastas;
        this.treinos = treinos;
        this.dietas = dietas;
        this.exercicios = exercicios;
        this.alimentos = alimentos;
        this.json = json;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(
                new FerramentaDoAgente("buscar_alunos",
                        "Busca alunos ativos da consultoria pelo nome (até 10). Devolve só id e nome.",
                        """
                        {"type":"object","properties":{"busca":{"type":"string","description":"Parte do nome do aluno."}},"required":["busca"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER"), this::buscarAlunos),
                new FerramentaDoAgente("ler_contexto_aluno",
                        "Resumo de um aluno: nome, pastas (ciclos) e planos de treino e dieta com seus ids. Objetivo e observações só aparecem se o perfil permitir.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"}},"required":["alunoId"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER"), this::contextoDoAluno),
                new FerramentaDoAgente("ler_plano_treino",
                        "Lê o RASCUNHO de um plano de treino do aluno: sessões, exercícios e séries com os uids para editar.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"planoId":{"type":"string"}},"required":["alunoId","planoId"]}""",
                        () -> AcessoAtual.pode("TREINO_LER") && AcessoAtual.pode("ALUNO_LER"), this::lerTreino),
                new FerramentaDoAgente("ler_plano_dieta",
                        "Lê o RASCUNHO de um plano de dieta do aluno: refeições, opções e itens (com quantidade e macros) e seus uids.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"planoId":{"type":"string"}},"required":["alunoId","planoId"]}""",
                        () -> AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("ALUNO_LER"), this::lerDieta),
                new FerramentaDoAgente("buscar_exercicios_biblioteca",
                        "Busca exercícios ativos da biblioteca da consultoria pelo nome (até 15). Devolve id, nome, grupo muscular e modalidade.",
                        """
                        {"type":"object","properties":{"busca":{"type":"string"}},"required":["busca"]}""",
                        () -> AcessoAtual.pode("BIBLIOTECA_LER"), this::buscarExercicios),
                new FerramentaDoAgente("buscar_alimentos_biblioteca",
                        "Busca alimentos ativos da biblioteca da consultoria pelo nome (até 15). Devolve id, nome, base e macros por base.",
                        """
                        {"type":"object","properties":{"busca":{"type":"string"}},"required":["busca"]}""",
                        () -> AcessoAtual.pode("BIBLIOTECA_LER"), this::buscarAlimentos));
    }

    private JsonNode buscarAlunos(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        PaginaAlunos pagina = alunos.listar(Dados.textoObrigatorio(entrada, "busca"), "ATIVO", 0, LIMITE_DE_ALUNOS);
        ObjectNode r = Dados.objeto();
        ArrayNode lista = r.putArray("alunos");
        pagina.itens().forEach(a -> {
            ctx.citar(a.id()); // o nome vai à conversa: anonimizar o aluno a apaga
            lista.addObject().put("id", a.id().toString()).put("nome", Dados.neutro(a.nome()));
        });
        r.put("total", pagina.total());
        return r;
    }

    private JsonNode contextoDoAluno(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = Dados.uuid(entrada, "alunoId");
        escopo.exigir(alunoId); // "só os próprios alunos": o detalhe não aplica a trava
        AlunoDetalhe a = alunos.detalhe(alunoId);
        ObjectNode r = Dados.objeto();
        r.put("id", a.id().toString()).put("nome", Dados.neutro(a.nome())).put("ativo", a.ativo());
        if (AcessoAtual.pode("ALUNO_SENSIVEL_LER")) {
            if (a.objetivo() != null) r.put("objetivo", Dados.neutro(a.objetivo()));
            if (a.observacoes() != null) r.put("observacoes", Dados.neutro(a.observacoes()));
        }
        ArrayNode ps = r.putArray("pastas");
        pastas.listar(alunoId).forEach(p -> {
            ObjectNode o = ps.addObject().put("id", p.id().toString()).put("titulo", Dados.neutro(p.titulo()));
            o.put("inicio", String.valueOf(p.inicio())).put("fim", String.valueOf(p.fim())).put("concluida", p.concluidaEm() != null);
        });
        if (AcessoAtual.pode("TREINO_LER")) {
            ArrayNode ts = r.putArray("planosDeTreino");
            treinos.listar(alunoId).forEach(p -> plano(ts, p));
        }
        if (AcessoAtual.pode("DIETA_LER")) {
            ArrayNode ds = r.putArray("planosDeDieta");
            dietas.listar(alunoId).forEach(p -> plano(ds, p));
        }
        return r;
    }

    private static void plano(ArrayNode lista, PlanoResumo p) {
        ObjectNode o = lista.addObject().put("id", p.id().toString()).put("titulo", Dados.neutro(p.titulo())).put("ativo", p.ativo())
                .put("aPublicar", p.versaoPublicada() == 0 || p.rascunhoAlteradoDepoisDePublicar());
        if (p.pastaId() != null) o.put("pastaId", p.pastaId().toString());
    }

    private JsonNode lerTreino(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        var d = rascunhos.lerTreino(Dados.uuid(entrada, "alunoId"), Dados.uuid(entrada, "planoId"));
        ObjectNode raiz = (ObjectNode) json.valueToTree(d.rascunho());
        ObjectNode r = Dados.objeto();
        r.put("titulo", Dados.neutro(d.plano().titulo())).put("versao", d.plano().versao());
        ArrayNode sessoes = r.putArray("sessoes");
        for (ArrayNode lista : ArvoreDoPlano.listasDeSessoes(raiz)) {
            for (JsonNode s : lista) {
                ObjectNode so = sessoes.addObject();
                copiar(s, so, "uid", "nome", "diaSemana");
                ArrayNode exs = so.putArray("exercicios");
                for (JsonNode e : s.path("exercicios")) {
                    ObjectNode eo = exs.addObject();
                    copiar(e, eo, "uid", "exercicioId", "nome", "modalidade");
                    ArrayNode ss = eo.putArray("series");
                    for (JsonNode se : e.path("series")) {
                        ObjectNode so2 = ss.addObject();
                        copiar(se, so2, "uid", "tipo", "repsMin", "repsMax", "amrap", "descansoSegundos");
                    }
                }
            }
        }
        return r;
    }

    private JsonNode lerDieta(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        var d = rascunhos.lerDieta(Dados.uuid(entrada, "alunoId"), Dados.uuid(entrada, "planoId"));
        ObjectNode raiz = (ObjectNode) json.valueToTree(d.rascunho());
        ObjectNode r = Dados.objeto();
        r.put("titulo", Dados.neutro(d.plano().titulo())).put("versao", d.plano().versao());
        ArrayNode refs = r.putArray("refeicoes");
        for (ArrayNode lista : ArvoreDoPlano.listasDeRefeicoes(raiz)) {
            for (JsonNode ref : lista) {
                ObjectNode ro = refs.addObject();
                copiar(ref, ro, "uid", "nome", "horario");
                ArrayNode ops = ro.putArray("opcoes");
                for (JsonNode op : ref.path("opcoes")) {
                    ObjectNode oo = ops.addObject();
                    copiar(op, oo, "uid", "rotulo");
                    ArrayNode its = oo.putArray("itens");
                    for (JsonNode it : op.path("itens")) {
                        copiar(it, its.addObject(), "uid", "alimentoId", "nome", "quantidade", "unidade", "kcal", "proteina",
                                "carboidrato", "gordura", "manual");
                    }
                }
            }
        }
        return r;
    }

    private JsonNode buscarExercicios(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("BIBLIOTECA_LER");
        ObjectNode r = Dados.objeto();
        ArrayNode lista = r.putArray("exercicios");
        exercicios.buscarAtivos(Buscas.padrao(Dados.textoObrigatorio(entrada, "busca"))).stream().limit(LIMITE_DA_BIBLIOTECA)
                .forEach((Exercicio e) -> lista.addObject().put("id", e.getId().toString()).put("nome", Dados.neutro(e.getNome()))
                        .put("grupoMuscular", Dados.neutro(e.getGrupoMuscular())).put("modalidade", String.valueOf(e.getModalidade())));
        return r;
    }

    private JsonNode buscarAlimentos(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("BIBLIOTECA_LER");
        ObjectNode r = Dados.objeto();
        ArrayNode lista = r.putArray("alimentos");
        alimentos.buscarAtivos(Buscas.padrao(Dados.textoObrigatorio(entrada, "busca"))).stream().limit(LIMITE_DA_BIBLIOTECA)
                .forEach((Alimento a) -> {
                    ObjectNode o = lista.addObject().put("id", a.getId().toString()).put("nome", Dados.neutro(a.getNome()));
                    o.put("baseQuantidade", a.getBaseQuantidade()).put("baseUnidade", a.getBaseUnidade());
                    o.put("kcal", a.getKcal()).put("proteina", a.getProteina()).put("carboidrato", a.getCarboidrato())
                            .put("gordura", a.getGordura());
                });
        return r;
    }

    /** Copia só os campos listados; textos livres passam por {@link Dados#neutro}. */
    private static void copiar(JsonNode de, ObjectNode para, String... campos) {
        for (String c : campos) {
            JsonNode v = de.get(c);
            if (v == null || v.isNull()) continue;
            if (v.isString()) para.put(c, Dados.neutro(v.asText()));
            else para.set(c, v);
        }
    }
}
