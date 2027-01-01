package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agenda.AgendaDtos.CompromissoResponse;
import br.com.treinos.api.agenda.AgendaService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.atualizacoes.AtualizacaoService;
import br.com.treinos.api.automacoes.AutomacoesDtos.Entrega;
import br.com.treinos.api.automacoes.AutomacoesDtos.Pagina;
import br.com.treinos.api.automacoes.AutomacoesDtos.RegraResponse;
import br.com.treinos.api.automacoes.AutomacoesService;
import br.com.treinos.api.comunidade.ComunidadeDesafioParticipante;
import br.com.treinos.api.comunidade.ComunidadeDesafioParticipanteRepository;
import br.com.treinos.api.comunidade.DesafiosService;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioResponse;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.gamificacao.GamificacaoDtos.DoAluno;
import br.com.treinos.api.gamificacao.GamificacaoDtos.EmblemaDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.PatenteDto;
import br.com.treinos.api.gamificacao.GamificacaoService;
import br.com.treinos.api.gamificacao.regras.Familia;
import br.com.treinos.api.inscricoes.InscricaoDtos.RetornoPendente;
import br.com.treinos.api.inscricoes.RetornosService;
import br.com.treinos.api.retorno.RetornoProperties;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.Painel;
import br.com.treinos.api.satisfacao.SatisfacaoPainelService;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaDtos.SessaoConcluidaLinha;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaService;
import br.com.treinos.api.sessoesconcluidas.TreinosConcluidosService;
import br.com.treinos.api.web.Fuso;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.stream.Collectors;

/**
 * Ferramentas de LEITURA dos demais módulos. Cada uma exige a permissão (e a chave) da rota equivalente, usa o serviço dela (que já
 * isola a consultoria e aplica "só os próprios alunos") e devolve pouco: nunca contato, valor nem texto livre (descrição de retorno,
 * observação e local de compromisso, texto de aviso, resposta, comentário ou motivo). Todo nome de aluno devolvido é citado na
 * conversa, para a anonimização apagá-la.
 */
@Component
class FerramentasDeModulos implements GrupoDeFerramentas {

    private static final int ITENS = 20;
    private static final int EMBLEMAS = 15;
    private static final int DESAFIOS = 5;
    private static final int COLOCADOS = 5;
    private static final int NOMES_POR_COMPROMISSO = 4;
    private static final int DIAS_DO_ALUNO = 28;
    private static final String SEM_PARAMETROS = """
            {"type":"object","properties":{}}""";

    private final AlunosDoEscopo escopo;
    private final GamificacaoService gamificacao;
    private final DesafiosService desafios;
    private final ComunidadeDesafioParticipanteRepository participantes;
    private final RetornosService retornos;
    private final AutomacoesService automacoes;
    private final MarcaService marcas;
    private final SatisfacaoPainelService satisfacao;
    private final AgendaService agenda;
    private final AtualizacaoService atualizacoes;
    private final TreinosConcluidosService concluidos;
    private final SessaoConcluidaService sessoes;
    private final RetornoProperties retorno;

    FerramentasDeModulos(AlunosDoEscopo escopo, GamificacaoService gamificacao, DesafiosService desafios,
                         ComunidadeDesafioParticipanteRepository participantes, RetornosService retornos, AutomacoesService automacoes,
                         MarcaService marcas, SatisfacaoPainelService satisfacao, AgendaService agenda, AtualizacaoService atualizacoes,
                         TreinosConcluidosService concluidos, SessaoConcluidaService sessoes, RetornoProperties retorno) {
        this.escopo = escopo;
        this.gamificacao = gamificacao;
        this.desafios = desafios;
        this.participantes = participantes;
        this.retornos = retornos;
        this.automacoes = automacoes;
        this.marcas = marcas;
        this.satisfacao = satisfacao;
        this.agenda = agenda;
        this.atualizacoes = atualizacoes;
        this.concluidos = concluidos;
        this.sessoes = sessoes;
        this.retorno = retorno;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(
                new FerramentaDoAgente("ver_gamificacao_aluno",
                        "Gamificação de um aluno: elo, XP, sequência de semanas com treino e emblemas ganhos. Com o campo "
                                + "temporada, XP e elo são só dela (recomeçam na próxima): diga isso na resposta.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"}},"required":["alunoId"]}""",
                        () -> AcessoAtual.pode("ALUNO_LER"), this::gamificacaoDoAluno),
                new FerramentaDoAgente("ver_desafios",
                        "Campeonatos da comunidade (os em andamento primeiro), com prêmio, datas, participantes e o topo do placar.",
                        SEM_PARAMETROS, () -> AcessoAtual.pode("TREINO_LER"), this::verDesafios),
                new FerramentaDoAgente("ver_retornos_de_interessados",
                        "Retornos pendentes de interessados (quem virar aluno), do mais antigo ao mais novo: nome, data, responsável e "
                                + "se está atrasado. Sem contato.",
                        SEM_PARAMETROS, () -> AcessoAtual.pode("INSCRICAO_LER"), this::verRetornos),
                new FerramentaDoAgente("ver_automacoes_ligadas",
                        "Regras de aviso automático ligadas (nome, quando dispara, hora, modo e público) e quantas estão pausadas.",
                        SEM_PARAMETROS, () -> AcessoAtual.pode("MARCA_ALTERAR") && administrador(), this::verAutomacoes),
                new FerramentaDoAgente("ver_avisos_para_revisar",
                        "Avisos de automação esperando a equipe: aluno, regra e data. Sem o texto.",
                        SEM_PARAMETROS,
                        () -> AcessoAtual.pode("ALUNO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER") && AcessoAtual.pode("REGISTRO_LER"),
                        this::verAvisos),
                new FerramentaDoAgente("ver_satisfacao",
                        "Pesquisa de satisfação: NPS, faixas, taxa de resposta e média por área. Sem os comentários dos alunos.",
                        """
                        {"type":"object","properties":{"dias":{"type":"integer","description":"Últimos N dias (1 a 366). Sem ele, todo o período."}}}""",
                        () -> AcessoAtual.pode("SATISFACAO_LER"), this::verSatisfacao),
                new FerramentaDoAgente("ver_agenda",
                        "Compromissos presenciais com alunos. Padrão: hoje; para a semana, dias=7.",
                        """
                        {"type":"object","properties":{"de":{"type":"string","description":"Primeiro dia, AAAA-MM-DD. Padrão: hoje."},"dias":{"type":"integer","description":"1 a 7. Padrão: 1."}}}""",
                        () -> AcessoAtual.pode("AGENDA_LER"), this::verAgenda),
                new FerramentaDoAgente("ver_atualizacoes_pendentes",
                        "Atualizações (questionários) dos alunos: contagem por situação e a lista de uma delas. Sem as respostas.",
                        """
                        {"type":"object","properties":{"situacao":{"type":"string","enum":["ATRASADAS","PROXIMAS","PARA_REVISAR","AVISARAM_ATRASO"],"description":"Padrão: ATRASADAS. PROXIMAS = vencem em até 7 dias."}}}""",
                        () -> AcessoAtual.pode("ATUALIZACAO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"), this::verAtualizacoes),
                new FerramentaDoAgente("ver_treinos_concluidos",
                        "Frequência: sem alunoId, quantos treinos cada aluno concluiu nos últimos 7 dias; com alunoId, os treinos "
                                + "concluídos dele nos últimos " + DIAS_DO_ALUNO + " dias.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"}}}""",
                        () -> retorno.habilitado() && AcessoAtual.pode("REGISTRO_LER") && AcessoAtual.pode("ALUNO_LER"),
                        this::verConcluidos));
    }

    private JsonNode gamificacaoDoAluno(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = Dados.uuid(entrada, "alunoId");
        escopo.exigir(alunoId);
        // as famílias Diário (dieta e água) e Cardio não vão ao provedor
        DoAluno d = gamificacao.doAluno(alunoId, false);
        var resumo = d.resumo();
        ObjectNode r = Dados.objeto();
        if (!resumo.ativa()) return r.put("gamificacao", "desligada nesta consultoria");
        var temporada = resumo.temporada();
        if (temporada != null) {
            r.put("temporada", temporada.nome() + " (" + temporada.inicio() + " a " + temporada.fim() + ")")
                    .put("xpEEloSao", "desta temporada, não do total do aluno");
        }
        r.put("elo", posto(resumo.patente())).put("xp", resumo.xp());
        if (resumo.seguinte() != null) {
            r.put("proximoElo", posto(resumo.seguinte())).put("xpQueFalta", resumo.patente().proximo() - resumo.xp());
        }
        r.put("semanasSeguidas", resumo.sequencia().atual()).put("maiorSequencia", resumo.sequencia().maior())
                .put("folgas", resumo.sequencia().folgas());
        List<EmblemaDto> ganhos = d.emblemas().stream()
                .filter(e -> e.conquistadoEm() != null && !Familia.CARDIO.name().equals(e.familia()))
                .sorted(Comparator.comparing(EmblemaDto::conquistadoEm).reversed()).toList();
        lista(r, "emblemas", ganhos, EMBLEMAS, (e, o) -> o.put("nome", e.titulo()).put("em", dia(e.conquistadoEm())));
        return r;
    }

    private JsonNode verDesafios(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("TREINO_LER");
        List<DesafioResponse> todos = desafios.listar().stream().filter(d -> !"CANCELADO".equals(d.situacao()))
                .sorted(Comparator.comparing(d -> !"EM_ANDAMENTO".equals(d.situacao()))).toList();
        List<UUID> mostrados = todos.stream().limit(DESAFIOS).map(DesafioResponse::id).toList();
        if (!mostrados.isEmpty()) {
            Set<UUID> quem = participantes.findByDesafioIdIn(mostrados).stream().map(ComunidadeDesafioParticipante::getAlunoId)
                    .collect(Collectors.toSet());
            // o placar só dá nome completo de quem a pessoa alcança: os outros são citados para a anonimização, sem exigir carteira
            Set<UUID> alcancados = escopo.alcancaveis(quem);
            quem.forEach(id -> {
                if (alcancados.contains(id)) ctx.citar(id);
                else ctx.citarSemCarteira(id);
            });
        }
        ObjectNode r = Dados.objeto();
        r.put("total", todos.size());
        lista(r, "desafios", todos, DESAFIOS, (d, o) -> {
            o.put("tipo", String.valueOf(d.tipo())).put("titulo", Dados.neutro(d.titulo())).put("situacao", d.situacao()).put("premio", Dados.neutro(d.premio()))
                    .put("inicio", String.valueOf(d.inicio())).put("fim", String.valueOf(d.fim())).put("participantes", d.participantes());
            lista(o, "placar", d.placar(), COLOCADOS,
                    (c, l) -> {
                        l.put("posicao", c.posicao()).put("nome", Dados.neutro(c.nome()));
                        if (c.treinos() != null) l.put("treinos", c.treinos()); // campeonato de marca não conta treinos
                    });
        });
        return r;
    }

    private JsonNode verRetornos(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("INSCRICAO_LER");
        List<RetornoPendente> pendentes = retornos.pendentes(null, null, null); // o serviço traz até 100
        ObjectNode r = Dados.objeto();
        r.put("pendentes", pendentes.size()).put("atrasados", pendentes.stream().filter(RetornoPendente::atrasado).count());
        lista(r, "retornos", pendentes, ITENS, (p, o) -> {
            ctx.citar(p.inscricaoId()); // vira aluno e é anonimizado: a conversa com o nome sai pela inscrição
            o.put("interessado",Dados.neutro(p.inscricaoNome())).put("data", String.valueOf(p.data()))
                    .put("situacao", p.situacao().name()).put("atrasado", p.atrasado());
            if (p.responsavelNome() != null) o.put("responsavel", Dados.neutro(p.responsavelNome()));
        });
        return r;
    }

    private JsonNode verAutomacoes(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("MARCA_ALTERAR");
        List<RegraResponse> regras = automacoes.regras();
        List<RegraResponse> ligadas = regras.stream().filter(RegraResponse::ativa).toList();
        ObjectNode r = Dados.objeto();
        r.put("ligadas", ligadas.size()).put("pausadas", regras.size() - ligadas.size());
        lista(r, "regras", ligadas, ITENS, (g, o) -> {
            o.put("nome", Dados.neutro(g.nome())).put("evento", g.evento().name()).put("hora", g.hora())
                    .put("modo", g.modo().name()).put("publico", g.publico().name());
            if (g.dias() != null) o.put("dias", g.dias());
            if (g.diaDaSemana() != null) o.put("diaDaSemana", g.diaDaSemana());
        });
        return r;
    }

    private JsonNode verAvisos(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ALUNO_LER");
        AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        AcessoAtual.exigir("REGISTRO_LER");
        Pagina pagina = automacoes.paraRevisar(0);
        ObjectNode r = Dados.objeto();
        r.put("total", pagina.total());
        ArrayNode lista = r.putArray("avisos");
        pagina.itens().stream().limit(ITENS).forEach((Entrega e) -> {
            ctx.citar(e.alunoId());
            lista.addObject().put("aluno", Dados.neutro(e.aluno())).put("regra", Dados.neutro(e.regra()))
                    .put("evento", e.evento().name()).put("desde", dia(e.criadaEm())).put("aguardaEquipe", e.aguardaEquipe());
        });
        return r;
    }

    private JsonNode verSatisfacao(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("SATISFACAO_LER");
        Integer dias = Dados.inteiroNaFaixa(entrada, "dias", 1, 366);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Painel p = satisfacao.painel(dias == null ? null : hoje.minusDays(dias - 1L), dias == null ? null : hoje);
        ObjectNode r = Dados.objeto();
        r.put("respostas", p.totalRespostas()).put("convidados", p.convidados()).put("responderam", p.respondidos())
                .put("comAtencao", p.comAtencao());
        if (p.nps() != null) {
            r.put("nps", p.nps()).put("promotores", p.promotores()).put("neutros", p.neutros()).put("detratores", p.detratores())
                    .put("poucasRespostas", p.poucasRespostas());
        }
        if (p.taxaDeResposta() != null) r.put("taxaDeResposta", p.taxaDeResposta());
        lista(r, "areas", p.areas().stream().filter(a -> a.media() != null).toList(), ITENS,
                (a, o) -> o.put("area", a.nome()).put("media", a.media()).put("avaliacoes", a.avaliacoes()));
        return r;
    }

    private JsonNode verAgenda(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("AGENDA_LER");
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        String de = Dados.texto(entrada, "de");
        LocalDate inicio;
        try {
            inicio = de == null ? hoje : LocalDate.parse(de);
        } catch (DateTimeParseException e) {
            throw new ErroDaFerramenta("O campo 'de' deve ser uma data no formato AAAA-MM-DD.");
        }
        Integer dias = Dados.inteiroNaFaixa(entrada, "dias", 1, 7);
        LocalDate fim = inicio.plusDays(dias == null ? 0 : dias - 1L);
        List<CompromissoResponse> ativos = agenda.listar(inicio, fim, AlunosDoEscopo.responsavelDoFiltro(null), null, null)
                .stream().filter(c -> !c.cancelado()).toList();
        ObjectNode r = Dados.objeto();
        r.put("hoje", hoje.toString()).put("de", inicio.toString()).put("ate", fim.toString()).put("total", ativos.size());
        lista(r, "compromissos", ativos, ITENS, (c, o) -> {
            o.put("data", String.valueOf(c.data())).put("hora", c.hora()).put("horaFim", c.horaFim()).put("tipo", c.tipo().name());
            if (c.responsavelNome() != null) o.put("responsavel", Dados.neutro(c.responsavelNome()));
            // o compromisso é de quem pede, mas um participante pode não ser: o nome dele não vai à conversa
            Set<UUID> alcancados = escopo.alcancaveis(c.participantes().stream().map(p -> p.id()).toList());
            lista(o, "alunos", c.participantes(), NOMES_POR_COMPROMISSO, (p, a) -> {
                if (alcancados.contains(p.id())) {
                    ctx.citar(p.id());
                    a.put("nome", Dados.neutro(p.nome()));
                } else ctx.citarSemCarteira(p.id());
                a.put("situacao", p.situacao().name());
            });
        });
        return r;
    }

    private JsonNode verAtualizacoes(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("ATUALIZACAO_LER");
        AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        String pedida = Dados.texto(entrada, "situacao");
        String situacao = pedida == null ? "ATRASADAS" : pedida;
        UUID responsavel = AlunosDoEscopo.responsavelTravado();
        var itens = atualizacoes.listar(situacao, responsavel).stream().sorted(Comparator.comparing(
                AtualizacaoService.ItemDaLista::dataAtualizacao, Comparator.nullsLast(Comparator.naturalOrder()))).toList();
        ObjectNode r = Dados.objeto();
        ObjectNode contagens = r.putObject("contagens");
        atualizacoes.contar(AtualizacaoService.FiltroDaLista.de(responsavel, null, null)).forEach((k, v) -> contagens.put(k, v));
        r.put("situacao", situacao);
        lista(r, "atualizacoes", itens, ITENS, (i, o) -> {
            ctx.citar(i.alunoId());
            o.put("aluno", Dados.neutro(i.nomeAluno())).put("data", String.valueOf(i.dataAtualizacao()));
            if (i.diasDeAtraso() > 0) o.put("diasDeAtraso", i.diasDeAtraso());
            if (i.atrasoAte() != null) o.put("avisouQueEnviaAte", i.atrasoAte().toString());
        });
        return r;
    }

    private JsonNode verConcluidos(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("REGISTRO_LER");
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = Dados.uuidOpcional(entrada, "alunoId");
        ObjectNode r = Dados.objeto();
        if (alunoId == null) {
            var f = concluidos.frequencia(AlunosDoEscopo.responsavelTravado());
            r.put("de", f.periodo().de().toString()).put("ate", f.periodo().ate().toString()).put("treinos", f.total())
                    .put("alunosSemTreino", f.semTreino());
            lista(r, "alunos", f.alunos(), ITENS, (t, o) -> {
                ctx.citar(t.aluno().id());
                o.put("aluno", Dados.neutro(t.aluno().nome())).put("treinos", t.treinos());
            });
            return r;
        }
        escopo.exigir(alunoId);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        LocalDate de = hoje.minusDays(DIAS_DO_ALUNO - 1L);
        List<SessaoConcluidaLinha> feitos = sessoes.doAluno(alunoId, de, hoje).sessoes().stream()
                .filter(s -> s.concluida() && !s.soGuia()).toList();
        r.put("de", de.toString()).put("ate", hoje.toString()).put("treinos", feitos.size());
        DateTimeFormatter dia = DateTimeFormatter.ofPattern("dd/MM/yyyy");
        r.put("fonte", ctx.fonte("treinos concluídos de " + dia.format(de) + " a " + dia.format(hoje)));
        lista(r, "sessoes", feitos, ITENS, (s, o) -> {
            o.put("data", String.valueOf(s.data()));
            if (s.sessaoNome() != null) o.put("sessao", Dados.neutro(s.sessaoNome()));
            if (s.resultado() != null) o.put("resultado", s.resultado());
            if (s.duracaoSegundos() != null) o.put("minutos", s.duracaoSegundos() / 60);
        });
        return r;
    }

    /** A rota das regras também exige o perfil Administrador. */
    private boolean administrador() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof UsuarioAutenticado eu)) return false;
        try {
            marcas.exigirAdministrador(eu.usuarioId());
            return true;
        } catch (AccessDeniedException e) {
            return false;
        }
    }

    /** Até {@code limite} itens; o que sobrar vira só a contagem {@code <campo>DeFora}. Lista vazia não sai. */
    private static <T> void lista(ObjectNode r, String campo, List<T> itens, int limite, BiConsumer<T, ObjectNode> item) {
        if (itens.isEmpty()) return;
        ArrayNode a = r.putArray(campo);
        itens.stream().limit(limite).forEach(i -> item.accept(i, a.addObject()));
        if (itens.size() > limite) r.put(campo + "DeFora", itens.size() - limite);
    }

    private static String posto(PatenteDto p) {
        return p.divisao() == null ? p.nome() : p.nome() + " " + p.divisao();
    }

    private static String dia(Instant quando) {
        return LocalDate.ofInstant(quando, Fuso.BRASILIA).toString();
    }
}
