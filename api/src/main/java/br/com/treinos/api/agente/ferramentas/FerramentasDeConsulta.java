package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.AgenteDtos.Consideracao;
import br.com.treinos.api.agente.RascunhosDoAgente;
import br.com.treinos.api.alunos.AlunoRepository;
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

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Ferramentas de LEITURA. Cada uma exige a permissão da rota equivalente do treinador e devolve só o mínimo para o modelo: nome do
 * aluno, nunca CPF, endereço, e-mail nem telefone; objetivo e observações só com {@code ALUNO_SENSIVEL_LER} e de aluno ativo com acesso; nunca ergogênicos.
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
    private final AlunoRepository cadastro;

    FerramentasDeConsulta(AlunoService alunos, AlunosDoEscopo escopo, RascunhosDoAgente rascunhos, PastaService pastas,
                          PlanoTreinoService treinos, PlanoDietaService dietas, ExercicioRepository exercicios, AlimentoRepository alimentos, JsonMapper json,
                          AlunoRepository cadastro) {
        this.alunos = alunos;
        this.escopo = escopo;
        this.rascunhos = rascunhos;
        this.pastas = pastas;
        this.treinos = treinos;
        this.dietas = dietas;
        this.exercicios = exercicios;
        this.alimentos = alimentos;
        this.json = json;
        this.cadastro = cadastro;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(
                new FerramentaDoAgente("buscar_alunos",
                        "Busca alunos ativos da consultoria pelo nome (até 10). Devolve só id e nome.",
                        """
                        {"type":"object","properties":{"busca":{"type":"string","description":"Parte do nome do aluno."}},"required":["busca"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER"), this::buscarAlunos),
                new FerramentaDoAgente("oferecer_conversa_do_aluno",
                        "Só na conversa geral, quando o pedido é sobre um aluno: mostra o botão para continuar na conversa dele levando o "
                                + "pedido. quem = a referência que a busca de alunos devolveu.",
                        """
                        {"type":"object","properties":{"quem":{"type":"string"}},"required":["quem"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER"), this::oferecerConversa),
                new FerramentaDoAgente("anotar_o_que_levei_em_conta",
                        "Ao preparar a prévia: cada dado lido nesta mensagem que pesou no ajuste. Vai para o cartão da proposta, no bloco "
                                + "O que levei em conta.",
                        """
                        {"type":"object","properties":{"itens":{"type":"array","maxItems":10,"items":{"type":"object","properties":{\
                        "fonte":{"type":"string","description":"O campo fonte que a consulta devolveu, como F1."},\
                        "dado":{"type":"string","maxLength":300,"description":"O dado e o que você fez por causa dele."}},\
                        "required":["fonte","dado"]}}},"required":["itens"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER"), this::anotar),
                new FerramentaDoAgente("ler_contexto_aluno",
                        "Resumo de um aluno: nome, pastas (ciclos) e planos de treino e dieta com seus ids. Objetivo e observações só aparecem se o perfil permitir.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"}},"required":["alunoId"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER"), this::contextoDoAluno),
                new FerramentaDoAgente("ler_plano_treino",
                        "Lê o RASCUNHO de um plano de treino do aluno: sessões, exercícios e séries com os uids para editar. Plano pequeno "
                                + "vem inteiro; plano grande vem em resumo (sessões e exercícios, com o número de séries), e as séries se "
                                + "leem pedindo a sessão (sessaoUid) ou o exercício (exercicioUid). Várias partes podem ser pedidas na mesma "
                                + "rodada. Campo ausente é vazio ou falso.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"planoId":{"type":"string"},\
                        "sessaoUid":{"type":"string","description":"Só esta sessão, completa."},\
                        "exercicioUid":{"type":"string","description":"Só este exercício, completo."},\
                        "pagina":{"type":"integer","minimum":1,"description":"Quando a resposta disser que há páginas."}},\
                        "required":["alunoId","planoId"]}""",
                        () -> AcessoAtual.pode("TREINO_LER") && AcessoAtual.pode("ALUNO_LER"), this::lerTreino),
                new FerramentaDoAgente("ler_plano_dieta",
                        "Lê o RASCUNHO de um plano de dieta do aluno: refeições, opções e itens (com quantidade e macros) e seus uids. Plano "
                                + "pequeno vem inteiro; plano grande vem em resumo (refeições e opções, com o número de itens), e os itens "
                                + "se leem pedindo a refeição (refeicaoUid) ou a opção (opcaoUid). Várias partes podem ser pedidas na mesma "
                                + "rodada. Campo ausente é vazio ou falso.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"planoId":{"type":"string"},\
                        "refeicaoUid":{"type":"string","description":"Só esta refeição, completa."},\
                        "opcaoUid":{"type":"string","description":"Só esta opção, completa."},\
                        "pagina":{"type":"integer","minimum":1,"description":"Quando a resposta disser que há páginas."}},\
                        "required":["alunoId","planoId"]}""",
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

    /** Dado sensível só se lê de aluno ativo, não anonimizado e com o acesso ligado. */
    private static boolean liberado(AlunoRepository cadastro, UUID alunoId) {
        return cadastro.findById(alunoId).filter(x -> x.isAtivo() && !x.isAnonimizado() && x.getAcessoDesativadoEm() == null)
                .isPresent();
    }

    static void exigirLiberado(AlunoRepository cadastro, UUID alunoId) {
        if (!liberado(cadastro, alunoId)) {
            throw new ErroDaFerramenta("O cadastro deste aluno está inativo ou com o acesso desativado: não leio a dieta dele. Para "
                    + "eu ler, reative o aluno ou o acesso dele na ficha.");
        }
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

    private JsonNode oferecerConversa(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        if (ctx.alunoContextoId() != null) throw new ErroDaFerramenta("Esta conversa já é de um aluno.");
        UUID alunoId = Dados.uuid(entrada, "quem");
        escopo.exigir(alunoId);
        AlunoDetalhe a = alunos.detalhe(alunoId);
        ctx.citar(alunoId);
        ctx.sugerir(alunoId, a.nome());
        return Dados.objeto().put("oferecido", true)
                .put("observacao", "O botão para continuar na conversa deste aluno aparece abaixo da sua resposta.");
    }

    /** A origem é a que o servidor registrou ao ler; o modelo não inventa fonte. */
    private JsonNode anotar(JsonNode entrada, ContextoDoAgente ctx) {
        List<Consideracao> novas = new ArrayList<>();
        for (JsonNode item : entrada.path("itens")) {
            String origem = ctx.origem(Dados.textoObrigatorio(item, "fonte")).orElseThrow(() -> new ErroDaFerramenta(
                    "Essa fonte não foi lida nesta mensagem: consulte antes e use o campo fonte que vier. Nada foi anotado."));
            String dado = Dados.textoAte(item, "dado", 300);
            if (dado == null) throw new ErroDaFerramenta("Falta o campo 'dado'.");
            Dados.conferirTextoDoModelo(ctx, dado);
            novas.add(new Consideracao(dado, origem));
        }
        if (ctx.consideracoes().size() + novas.size() > ContextoDoAgente.CONSIDERACOES_POR_MENSAGEM) {
            throw new ErroDaFerramenta("No máximo " + ContextoDoAgente.CONSIDERACOES_POR_MENSAGEM + " itens. Nada foi anotado.");
        }
        ctx.consideracoes().addAll(novas);
        return Dados.objeto().put("anotado", novas.size());
    }

    private JsonNode contextoDoAluno(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = Dados.uuid(entrada, "alunoId");
        escopo.exigir(alunoId); // "só os próprios alunos": o detalhe não aplica a trava
        AlunoDetalhe a = alunos.detalhe(alunoId);
        ObjectNode r = Dados.objeto();
        r.put("id", a.id().toString()).put("nome", Dados.neutro(a.nome())).put("ativo", a.ativo());
        // pela entidade: o DTO esconde a situação do acesso conforme o perfil
        if (AcessoAtual.pode("ALUNO_SENSIVEL_LER") && ctx.saudeBloqueada() != null) {
            r.put("objetivoEObservacoes", "Não enviados. " + ctx.saudeBloqueada());
        } else if (AcessoAtual.pode("ALUNO_SENSIVEL_LER") && liberado(cadastro, alunoId)) {
            ctx.exigir("ALUNO_SENSIVEL_LER"); // além da linha da política: sem ela a resposta deixa de ser mostrada
            if (a.objetivo() != null || a.observacoes() != null) ctx.marcarSaude();
            if (a.objetivo() != null) r.put("objetivo", Dados.neutro(a.objetivo()));
            if (a.observacoes() != null) r.put("observacoes", Dados.neutro(a.observacoes()));
            if (a.objetivo() != null || a.observacoes() != null) r.put("fonte", ctx.fonte("ficha do aluno (objetivo e observações)"));
        }
        // com a saúde barrada, título de pasta e planos de dieta ficam: podem dizer a condição do aluno
        boolean barrada = ctx.saudeBloqueada() != null;
        ArrayNode ps = r.putArray("pastas");
        pastas.listar(alunoId).forEach(p -> {
            ObjectNode o = ps.addObject().put("id", p.id().toString())
                    .put("titulo", barrada ? p.inicio() + " a " + p.fim() : Dados.neutro(p.titulo()));
            o.put("inicio", String.valueOf(p.inicio())).put("fim", String.valueOf(p.fim())).put("concluida", p.concluidaEm() != null);
        });
        if (AcessoAtual.pode("TREINO_LER")) {
            ctx.exigir("TREINO_LER");
            ArrayNode ts = r.putArray("planosDeTreino");
            treinos.listar(alunoId).forEach(p -> plano(ts, p));
        }
        if (AcessoAtual.pode("DIETA_LER") && !barrada) {
            ctx.exigir("DIETA_LER");
            ArrayNode ds = r.putArray("planosDeDieta");
            dietas.listar(alunoId).forEach(p -> plano(ds, p));
            if (!ds.isEmpty()) ctx.marcarSaude();
        }
        if (!barrada && !ps.isEmpty()) ctx.marcarSaude();
        caber(r);
        return r;
    }

    /** Aluno com muito histórico: as listas vêm do mais novo para o mais velho e perdem o fim até o resultado caber. */
    private static void caber(ObjectNode r) {
        for (int manter = 40; manter > 0 && r.toString().length() > CatalogoDeFerramentas.RESULTADO_MAXIMO_CARACTERES; manter--) {
            for (String campo : List.of("pastas", "planosDeTreino", "planosDeDieta")) {
                if (r.get(campo) instanceof ArrayNode lista) {
                    while (lista.size() > manter) lista.remove(lista.size() - 1);
                }
            }
            r.put("orientacao", "Só os mais recentes de cada lista; o resto está na ficha do aluno.");
        }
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
        List<ObjectNode> sessoes = new ArrayList<>();
        for (JsonNode s : raiz.path("sessoes")) sessoes.add(sessao(s));
        int semana = 0;
        for (JsonNode w : raiz.path("semanas")) {
            semana++;
            for (JsonNode s : w.path("sessoes")) sessoes.add(sessao(s).put("semana", semana));
        }
        return LeituraDoPlano.responder(LeituraDoPlano.TREINO, r, sessoes, entrada);
    }

    private static ObjectNode sessao(JsonNode s) {
        ObjectNode so = Dados.objeto();
        copiar(s, so, "uid", "nome", "diaSemana");
        ArrayNode exs = so.putArray("exercicios");
        for (JsonNode e : s.path("exercicios")) {
            ObjectNode eo = exs.addObject();
            copiar(e, eo, "uid", "exercicioId", "nome", "modalidade");
            ArrayNode ss = eo.putArray("series");
            for (JsonNode se : e.path("series")) {
                copiar(se, ss.addObject(), "uid", "tipo", "repsMin", "repsMax", "amrap", "descansoSegundos");
            }
        }
        return semListasVazias(so);
    }

    private JsonNode lerDieta(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = Dados.uuid(entrada, "alunoId");
        exigirLiberado(cadastro, alunoId);
        var d = rascunhos.lerDieta(alunoId, Dados.uuid(entrada, "planoId"));
        ObjectNode raiz = (ObjectNode) json.valueToTree(d.rascunho());
        ObjectNode r = Dados.objeto();
        r.put("titulo", Dados.neutro(d.plano().titulo())).put("versao", d.plano().versao());
        List<ObjectNode> refeicoes = new ArrayList<>();
        for (JsonNode ref : raiz.path("refeicoes")) refeicoes.add(refeicao(ref));
        int n = 0;
        for (JsonNode v : raiz.path("variacoes")) {
            n++;
            String rotulo = v.path("rotulo").asText("");
            String variacao = rotulo.isBlank() ? "Variação " + n : Dados.neutro(rotulo);
            for (JsonNode ref : v.path("refeicoes")) refeicoes.add(refeicao(ref).put("variacao", variacao));
        }
        return LeituraDoPlano.responder(LeituraDoPlano.DIETA, r, refeicoes, entrada);
    }

    private static ObjectNode refeicao(JsonNode ref) {
        ObjectNode ro = Dados.objeto();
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
        return semListasVazias(ro);
    }

    /** Lista vazia fica de fora do resultado, como os campos vazios. */
    private static ObjectNode semListasVazias(ObjectNode no) {
        no.properties().removeIf(c -> c.getValue() instanceof ArrayNode a && a.isEmpty());
        no.properties().forEach(c -> {
            if (c.getValue() instanceof ArrayNode a) a.forEach(filho -> semListasVazias((ObjectNode) filho));
        });
        return no;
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

    /** Copia só os campos listados (vazio e falso ficam de fora); textos livres passam por {@link Dados#neutro}. */
    private static void copiar(JsonNode de, ObjectNode para, String... campos) {
        for (String c : campos) {
            JsonNode v = de.get(c);
            if (v == null || v.isNull() || (v.isString() && v.asText().isBlank()) || (v.isBoolean() && !v.asBoolean())) continue;
            if (v.isString()) para.put(c, Dados.neutro(v.asText()));
            else para.set(c, v);
        }
    }
}
