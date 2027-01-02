package br.com.treinos.api.privacidade;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.atualizacoes.Atualizacao;
import br.com.treinos.api.atualizacoes.AtualizacaoRepository;
import br.com.treinos.api.auditoria.Auditar;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.inscricoes.InscricaoDoAluno;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.HistoricoService;
import br.com.treinos.api.execucao.PesoService;
import br.com.treinos.api.alunos.FotoPerfilService;
import br.com.treinos.api.fotos.FotoService;
import br.com.treinos.api.cuidados.CuidadoService;
import br.com.treinos.api.cuidados.LiberacaoMedicaService;
import br.com.treinos.api.mobilidade.PlanoMobilidadeService;
import br.com.treinos.api.pastas.PastaRepository;
import br.com.treinos.api.privacidade.PrivacidadeDtos.AnotacoesInternas;
import br.com.treinos.api.privacidade.PrivacidadeDtos.AtualizacaoExportada;
import br.com.treinos.api.privacidade.PrivacidadeDtos.Exportacao;
import br.com.treinos.api.privacidade.PrivacidadeDtos.PastaExportada;
import br.com.treinos.api.privacidade.PrivacidadeDtos.Secao;
import br.com.treinos.api.treino.PlanoTreinoService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Exportação dos dados de um aluno (LGPD). Cada seção segue a permissão da rota que já a mostra ao treinador: o que a
 * pessoa não pode ler não sai no arquivo. Aluno de outra consultoria responde 404. O conteúdo nunca vai a log nem à
 * auditoria (que grava só um resumo fixo).
 */
@Service
public class ExportacaoService {

    /** Teto por lista; passou disso a seção sai com {@code truncado = true}. */
    static final int LIMITE_POR_LISTA = 5000;

    private final AlunoService alunos;
    private final PastaRepository pastas;
    private final PlanoTreinoService treinos;
    private final PlanoDietaService dietas;
    private final PlanoMobilidadeService mobilidades;
    private final HistoricoService historico;
    private final br.com.treinos.api.mobilidade.MobilidadeRegistroService mobilidadeRegistros;
    private final br.com.treinos.api.sessoesconcluidas.SessaoConcluidaService sessoesConcluidas;
    private final br.com.treinos.api.treinoaovivo.TreinoAoVivoRepository aoVivo;
    private final br.com.treinos.api.notas.NotaDeExercicioService notasDeExercicio;
    private final PesoService pesos;
    private final CuidadoService cuidados;
    private final LiberacaoMedicaService liberacoes;
    private final AtualizacaoRepository atualizacoes;
    private final FotoService fotos;
    private final FotoPerfilService fotoPerfil;
    private final br.com.treinos.api.anamneses.AnamneseService anamneses;
    private final InscricaoDoAluno inscricao;
    private final br.com.treinos.api.pagamentos.PagamentosDoAluno pagamentos;
    private final JsonMapper json;
    private final br.com.treinos.api.ciclo.CicloMenstrualService ciclo;
    private final br.com.treinos.api.ciclo.CicloProperties cicloNaPlataforma;
    private final br.com.treinos.api.agenda.AgendaService agenda;
    private final br.com.treinos.api.agenda.AvisosDeCompromissoService avisosDeCompromisso;
    private final br.com.treinos.api.avaliacoes.AvaliacaoFisicaService avaliacoesFisicas;
    private final br.com.treinos.api.avaliacoes.ColetaDeAvaliacaoService coletasDeAvaliacao;
    private final br.com.treinos.api.agua.AguaDoDiaService agua;
    private final br.com.treinos.api.marcacaodieta.MarcacaoDaDietaService marcacoesDaDieta;
    private final br.com.treinos.api.push.PushService push;
    private final br.com.treinos.api.versao.VersaoDoAppRepositorio versoesDoApp;
    private final br.com.treinos.api.comunidade.ComunidadeService comunidade;
    private final AlunoRepository alunosRepositorio;
    private final br.com.treinos.api.tags.TagsDeAlunoService tags;
    private final br.com.treinos.api.whatsapp.AvisosDoAlunoService avisosPeloWhatsApp;
    private final br.com.treinos.api.planos.liberacao.AvisosDePlanoLiberado avisosDePlano;
    private final br.com.treinos.api.contratos.ContratoService contratosDoAluno;
    private final br.com.treinos.api.atencao.AtencaoDaAtualizacao atencao;
    private final br.com.treinos.api.placas.PlacasDoExercicioService placas;
    private final br.com.treinos.api.aparelhos.AparelhoService aparelhos;
    private final br.com.treinos.api.academia.AcademiaService academia;
    private final br.com.treinos.api.satisfacao.SatisfacaoDoAluno satisfacao;
    private final br.com.treinos.api.exames.ExameService exames;
    private final br.com.treinos.api.automacoes.AutomacoesService automacoes;

    private final br.com.treinos.api.gamificacao.GamificacaoService gamificacao;
    private final br.com.treinos.api.agente.ConversasDoAgente assistente;
    private final br.com.treinos.api.agenda.ReservaDoAluno reservas;
    private final br.com.treinos.api.cardio.CardioService cardio;
    private final br.com.treinos.api.conversas.PrivacidadeDasConversas conversasDoWhatsApp;
    private final br.com.treinos.api.vitrine.AvaliacaoDoAlunoService paginaDaConsultoria;
    private final br.com.treinos.api.tarefas.TarefaService tarefas;
    private final br.com.treinos.api.ligacoes.LigacoesDosPlanos ligacoes;

    public ExportacaoService(AlunoService alunos, PastaRepository pastas, PlanoTreinoService treinos,
                             PlanoDietaService dietas, PlanoMobilidadeService mobilidades, HistoricoService historico,
                             br.com.treinos.api.mobilidade.MobilidadeRegistroService mobilidadeRegistros,
                             br.com.treinos.api.sessoesconcluidas.SessaoConcluidaService sessoesConcluidas,
                             br.com.treinos.api.notas.NotaDeExercicioService notasDeExercicio,
                             PesoService pesos, CuidadoService cuidados, LiberacaoMedicaService liberacoes,
                             AtualizacaoRepository atualizacoes,
                             FotoService fotos, FotoPerfilService fotoPerfil,
                             br.com.treinos.api.anamneses.AnamneseService anamneses, InscricaoDoAluno inscricao,
                             br.com.treinos.api.pagamentos.PagamentosDoAluno pagamentos, JsonMapper json,
                             br.com.treinos.api.ciclo.CicloMenstrualService ciclo, br.com.treinos.api.ciclo.CicloProperties cicloNaPlataforma,
                             br.com.treinos.api.agenda.AgendaService agenda,
                             br.com.treinos.api.agenda.AvisosDeCompromissoService avisosDeCompromisso,
                             br.com.treinos.api.avaliacoes.AvaliacaoFisicaService avaliacoesFisicas,
                             br.com.treinos.api.avaliacoes.ColetaDeAvaliacaoService coletasDeAvaliacao,
                             br.com.treinos.api.agua.AguaDoDiaService agua,
                             br.com.treinos.api.marcacaodieta.MarcacaoDaDietaService marcacoesDaDieta,
                             br.com.treinos.api.push.PushService push,
                             br.com.treinos.api.versao.VersaoDoAppRepositorio versoesDoApp,
                             br.com.treinos.api.comunidade.ComunidadeService comunidade, AlunoRepository alunosRepositorio,
                             br.com.treinos.api.tags.TagsDeAlunoService tags,
                             br.com.treinos.api.whatsapp.AvisosDoAlunoService avisosPeloWhatsApp,
                             br.com.treinos.api.planos.liberacao.AvisosDePlanoLiberado avisosDePlano,
                             br.com.treinos.api.contratos.ContratoService contratosDoAluno,
                             br.com.treinos.api.atencao.AtencaoDaAtualizacao atencao,
                             br.com.treinos.api.placas.PlacasDoExercicioService placas,
                             br.com.treinos.api.aparelhos.AparelhoService aparelhos,
                             br.com.treinos.api.academia.AcademiaService academia,
                             br.com.treinos.api.satisfacao.SatisfacaoDoAluno satisfacao,
                             br.com.treinos.api.exames.ExameService exames,
                             br.com.treinos.api.automacoes.AutomacoesService automacoes,
                             br.com.treinos.api.gamificacao.GamificacaoService gamificacao,
                             br.com.treinos.api.agente.ConversasDoAgente assistente,
                             br.com.treinos.api.treinoaovivo.TreinoAoVivoRepository aoVivo,
                             br.com.treinos.api.agenda.ReservaDoAluno reservas,
                             br.com.treinos.api.cardio.CardioService cardio,
                             br.com.treinos.api.conversas.PrivacidadeDasConversas conversasDoWhatsApp,
                             br.com.treinos.api.vitrine.AvaliacaoDoAlunoService paginaDaConsultoria,
                             br.com.treinos.api.tarefas.TarefaService tarefas,
                             br.com.treinos.api.ligacoes.LigacoesDosPlanos ligacoes) {
        this.ligacoes = ligacoes;
        this.conversasDoWhatsApp = conversasDoWhatsApp;
        this.paginaDaConsultoria = paginaDaConsultoria;
        this.tarefas = tarefas;
        this.cardio = cardio;
        this.aoVivo = aoVivo;
        this.reservas = reservas;
        this.assistente = assistente;
        this.automacoes = automacoes;
        this.gamificacao = gamificacao;
        this.exames = exames;
        this.satisfacao = satisfacao;
        this.placas = placas;
        this.aparelhos = aparelhos;
        this.academia = academia;
        this.atencao = atencao;
        this.avisosDePlano = avisosDePlano;
        this.contratosDoAluno = contratosDoAluno;
        this.avisosPeloWhatsApp = avisosPeloWhatsApp;
        this.tags = tags;
        this.alunosRepositorio = alunosRepositorio;
        this.comunidade = comunidade;
        this.push = push;
        this.versoesDoApp = versoesDoApp;
        this.agua = agua;
        this.marcacoesDaDieta = marcacoesDaDieta;
        this.agenda = agenda;
        this.avisosDeCompromisso = avisosDeCompromisso;
        this.avaliacoesFisicas = avaliacoesFisicas;
        this.coletasDeAvaliacao = coletasDeAvaliacao;
        this.anamneses = anamneses;
        this.inscricao = inscricao;
        this.pagamentos = pagamentos;
        this.alunos = alunos;
        this.pastas = pastas;
        this.treinos = treinos;
        this.dietas = dietas;
        this.mobilidades = mobilidades;
        this.historico = historico;
        this.mobilidadeRegistros = mobilidadeRegistros;
        this.sessoesConcluidas = sessoesConcluidas;
        this.notasDeExercicio = notasDeExercicio;
        this.pesos = pesos;
        this.cuidados = cuidados;
        this.liberacoes = liberacoes;
        this.atualizacoes = atualizacoes;
        this.fotos = fotos;
        this.fotoPerfil = fotoPerfil;
        this.json = json;
        this.ciclo = ciclo;
        this.cicloNaPlataforma = cicloNaPlataforma;
    }

    /** Arquivo à parte, só para a equipe (decisão 7). Não é readOnly, como {@link #exportar}. */
    @Transactional
    @Auditar(acao = "ALUNO_EXPORTADO", entidade = "ALUNO", resumo = "Exportou as anotações internas de um aluno.")
    public AnotacoesInternas exportarAnotacoesInternas(UUID alunoId) {
        return new AnotacoesInternas(alunoId, Instant.now(), cuidados.anotacoesInternas(alunoId));
    }

    // Não é readOnly: a auditoria grava na mesma transação.
    @Transactional
    @Auditar(acao = "ALUNO_EXPORTADO", entidade = "ALUNO", resumo = "Exportou os dados de um aluno.")
    public Exportacao exportar(UUID alunoId) {
        var cadastro = alunos.detalheParaExportar(alunoId);
        List<String> omitidas = new ArrayList<>();
        var pastasDoAluno = secao(true, "pastas", omitidas, () -> pastas.findByAlunoIdOrderByCriadoEmDesc(alunoId).stream()
                .map(p -> new PastaExportada(p.getId(), p.getTitulo(), p.getInicio(), p.getFim(), p.getConcluidaEm(),
                        p.isArquivado(), p.getCriadoEm())).toList());
        var treino = secao(AcessoAtual.pode("TREINO_LER"), "treinos", omitidas, () -> treinos.publicadosDoAluno(alunoId));
        var dieta = secao(AcessoAtual.pode("DIETA_LER"), "dietas", omitidas, () -> dietas.publicadosDoAluno(alunoId));
        var mobilidade = secao(AcessoAtual.pode("TREINO_LER"), "mobilidades", omitidas,
                () -> mobilidades.publicadosDoAluno(alunoId));
        var registros = secao(AcessoAtual.pode("REGISTRO_LER"), "registros", omitidas,
                () -> historico.completoDoAluno(alunoId));
        var mobilidadeFeita = secao(AcessoAtual.pode("REGISTRO_LER"), "mobilidadeRegistros", omitidas,
                () -> mobilidadeRegistros.completoDoAluno(alunoId));
        // Sessões concluídas pelo aluno ("Concluir treino"): com REGISTRO_LER; o comentário só sai com ALUNO_SENSIVEL_LER
        // (o serviço o deixa nulo sem ela). Roda com a chave do retorno ligada ou não.
        var sessaoConcluida = secao(AcessoAtual.pode("REGISTRO_LER"), "sessoesConcluidas", omitidas,
                () -> sessoesConcluidas.completoDoAluno(alunoId));
        // Notas do aluno nos exercícios (V199): mesma permissão das sessões; o texto só sai com ALUNO_SENSIVEL_LER (o serviço o deixa nulo sem ela).
        var notas = secao(AcessoAtual.pode("REGISTRO_LER"), "notasDeExercicio", omitidas,
                () -> notasDeExercicio.completoDoAluno(alunoId));
        var avisosDeNota = secao(AcessoAtual.pode("REGISTRO_LER"), "avisosDeNotaNoTreino", omitidas,
                () -> notasDeExercicio.avisosDoAluno(alunoId));
        // Placas por exercício (V131): a mesma permissão da rota da equipe (GET /alunos/{id}/placas); sem texto livre.
        var placasDosExercicios = secao(AcessoAtual.pode("REGISTRO_LER"), "placasDosExercicios", omitidas,
                () -> placas.doAluno(alunoId));
        // Aparelhos (V270): apelido, ajustes, posições e anilhas da última vez; o que as séries já mostram, no cadastro do aluno.
        var aparelhosDoAluno = secao(AcessoAtual.pode("REGISTRO_LER"), "aparelhos", omitidas, () -> aparelhos.doAluno(alunoId));
        // Academia do aluno (V609): anilhas, pesos soltos, halteres e equipamento por exercício; a permissão dos aparelhos.
        var academiaDoAluno = secao(AcessoAtual.pode("REGISTRO_LER"), "academia", omitidas, () -> academia.paraExportar(alunoId));
        // Presença do "Treinando agora": quando ele treinou pela última vez com o app aberto, na permissão dos registros.
        var ultimoSinal = secao(AcessoAtual.pode("REGISTRO_LER"), "ultimoSinalDeTreino", omitidas, () -> aoVivo.findById(alunoId).stream()
                .map(t -> new br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.SinalExportado(t.getData(), t.getPlanoVersaoId(),
                        t.getSessaoUid(), t.getExercicioUid(), t.getIniciadoEm(), t.getRecebidoEm(), t.isEncerrado()))
                .toList());
        var aoVivoDesligadoEm = alunosRepositorio.findById(alunoId)
                .map(br.com.treinos.api.alunos.Aluno::getTreinoAoVivoDesligadoEm).orElse(null);
        // Água marcada pelo aluno: dado de dieta, com a mesma permissão da rota da equipe (GET /alunos/{id}/agua).
        var aguaDoDia = secao(AcessoAtual.pode("REGISTRO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "agua", omitidas,
                () -> agua.completoDoAluno(alunoId));
        var peso = secao(AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "pesos", omitidas, () -> pesos.listar(alunoId));
        var cuidadosDeSaude = secao(AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "cuidadosDeSaude", omitidas, () -> cuidados.exportar(alunoId));
        // A anotação interna não vai neste arquivo, que é o que se entrega ao aluno: sai à parte, só para a equipe (decisão 7).
        if (cuidadosDeSaude != null && !cuidados.anotacoesInternas(alunoId).isEmpty()) {
            omitidas.add("cuidadosDeSaude.anotacaoInterna");
        }
        var liberacoesMedicas = secao(AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "liberacoesMedicas", omitidas,
                () -> liberacoes.exportar(alunoId));
        // Mesma permissão da rota que mostra as avaliações ao treinador (GET /alunos/{id}/avaliacoes-fisicas).
        var avaliacaoFisica = secao(AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "avaliacoesFisicas", omitidas,
                () -> avaliacoesFisicas.listar(alunoId));
        // Coletas pedidas ao aluno: o que ele informou e a situação; as fotos só pelo id e pela vista.
        var coletas = secao(AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "coletasDeAvaliacao", omitidas,
                () -> coletasDeAvaliacao.exportar(alunoId));
        var atualizacao = secao(AcessoAtual.pode("ATUALIZACAO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"),
                "atualizacoes", omitidas, () -> atualizacoesExportadas(alunoId));
        var anamnese = secao(AcessoAtual.pode("ANAMNESE_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"),
                "anamneses", omitidas, () -> anamneses.exportar(alunoId));
        // A inscrição pelo link que virou o aluno, com quem atende a fila (INSCRICAO_LER).
        var inscricaoDoAluno = secao(AcessoAtual.pode("INSCRICAO_LER"), "inscricao", omitidas,
                () -> inscricao.exportar(alunoId));
        // Contratações e cobranças do aluno (sem os lançamentos avulsos, que são da consultoria). Roda com o módulo desligado.
        var financeiro = AcessoAtual.pode("FINANCEIRO_LER") ? pagamentos.exportar(alunoId) : null;
        if (financeiro == null) {
            omitidas.add("financeiro");
        }
        var fotoDePerfil = fotoPerfil.atualizadaEm(alunoId).map(PrivacidadeDtos.FotoPerfilExportada::new).orElse(null);
        // Só o que a aluna escolheu mostrar, o mesmo corte da ficha: "Nada" sai igual a quem não usa. O completo é dela (GET /aluno/ciclo/exportacao).
        // Com o módulo desligado na plataforma, a seção não faz parte deste arquivo nem entra nas omitidas.
        var cicloMenstrual = cicloNaPlataforma.habilitado() && AcessoAtual.pode("ALUNO_SENSIVEL_LER")
                ? ciclo.exportarParaAEquipe(alunoId) : null;
        if (cicloMenstrual == null && cicloNaPlataforma.habilitado()) {
            omitidas.add("cicloMenstrual");
        }
        // Compromissos da agenda presencial do aluno (situação dele, sem os nomes dos outros; observação só se ele é o
        // único participante), com quem lê a agenda (AGENDA_LER).
        var compromissos = secao(AcessoAtual.pode("AGENDA_LER"), "compromissos", omitidas, () -> agenda.exportar(alunoId));
        // Os avisos de compromisso dele (só tipo, data do compromisso e datas de criação e de visto), com a mesma permissão.
        var avisos = secao(AcessoAtual.pode("AGENDA_LER"), "avisosDeCompromisso", omitidas,
                () -> avisosDeCompromisso.exportar(alunoId));
        // Aparelhos com push do aluno: só plataforma e data de registro, nunca o valor do token (ALUNO_LER, a da ficha).
        var pushDoCelular = secao(AcessoAtual.pode("ALUNO_LER"), "pushDoCelular", omitidas, () -> push.exportarDoAluno(alunoId));
        // Última versão do app por tipo (web, Android, iOS, computador): sem modelo de aparelho.
        var versoes = secao(AcessoAtual.pode("ALUNO_LER"), "versoesDoApp", omitidas,
                () -> versoesDoApp.exportarDoAluno(br.com.treinos.api.tenant.TenantContext.get(), alunoId));
        // Posts, comentários e reações do aluno na comunidade, mais as conquistas: com a permissão da rota que mostra o mural à equipe.
        var comunidadeDoAluno = AcessoAtual.pode("TREINO_LER") ? comunidade.exportarDoAluno(alunoId) : null;
        if (comunidadeDoAluno == null) {
            omitidas.add("comunidade");
        }
        // O próprio código do link de indicação, sem a lista de quem ele indicou (dado de terceiros); com a permissão da ficha.
        // Aluno anonimizado: o código já é outro e não vale nada, então a seção sai como omitida.
        var indicacao = AcessoAtual.pode("ALUNO_LER") ? alunosRepositorio.findById(alunoId).filter(a -> !a.isAnonimizado())
                .map(a -> new PrivacidadeDtos.IndicacaoExportada(a.getCodigoIndicacao())).orElse(null) : null;
        if (indicacao == null) {
            omitidas.add("indicacao");
        }
        // Tags do aluno (V093): os nomes, com a permissão da ficha (ALUNO_LER). Anonimizado: a ligação já saiu, a seção vai vazia.
        var tagsDoAluno = secao(AcessoAtual.pode("ALUNO_LER"), "tags", omitidas, () -> tags.nomesDoAluno(alunoId));
        // Quando o aluno autorizou os avisos pelo WhatsApp e o histórico deles (tipo, situação, datas; nunca texto nem telefone),
        // com a permissão da ficha (ALUNO_LER); os de cobrança pedem também FINANCEIRO_LER.
        // Roda com a chave do WhatsApp ligada ou não: o dado fica.
        var avisosWhatsApp = AcessoAtual.pode("ALUNO_LER") ? avisosPeloWhatsApp.exportarDoAluno(alunoId) : null;
        if (avisosWhatsApp == null) {
            omitidas.add("avisosPeloWhatsApp");
        } else if (!AcessoAtual.pode("FINANCEIRO_LER")) {
            omitidas.add("avisosPeloWhatsApp.cobranca");
        }
        // Avisos de "plano liberado" (V106): só as datas de criação e de visto, sem texto; com a permissão da ficha (ALUNO_LER).
        var avisosDePlanoLiberado = secao(AcessoAtual.pode("ALUNO_LER"), "avisosDePlanoLiberado", omitidas,
                () -> avisosDePlano.exportar(alunoId));
        // Contratos digitais (V105): o texto leva CPF e endereço, então só com a permissão que os mostra à equipe.
        var contratos = secao(AcessoAtual.pode("CONTRATO_LER"), "contratos", omitidas, () -> contratosDoAluno.exportar(alunoId));
        // Exceções de regra de atenção do aluno (regraId, ativa, limite): com a mesma permissão das atualizações; roda com a chave desligada.
        var regrasDeAtencao = secao(AcessoAtual.pode("ATUALIZACAO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"),
                "regrasDeAtencao", omitidas, () -> atencao.excecoesParaExportar(alunoId));
        // Pesquisa de satisfação (V142): as respostas dele (motivo e relato são dele), com a permissão que a equipe precisa para lê-las.
        var satisfacaoDoAluno = secao(AcessoAtual.pode("SATISFACAO_LER"), "satisfacao", omitidas, () -> satisfacao.exportar(alunoId));
        // Alimentos marcados da dieta: dado de dieta, com a mesma permissão da rota da equipe (GET /alunos/{id}/marcacoes-da-dieta).
        var marcacoes = secao(AcessoAtual.pode("REGISTRO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "marcacoesDaDieta", omitidas,
                () -> marcacoesDaDieta.completoDoAluno(alunoId));
        // Recipientes e meta de água (V165): mesma permissão da água; o texto do nome é do aluno.
        var preferenciaDeAgua = secao(AcessoAtual.pode("REGISTRO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "preferenciaDeAgua", omitidas,
                () -> agua.preferenciaParaExportar(alunoId));
        var fotosHistoricas = secao(AcessoAtual.pode("ATUALIZACAO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "fotosHistoricas", omitidas,
                () -> fotos.metadadosDasHistoricas(alunoId));
        // Exames de sangue (V169): a mesma permissão da rota da equipe; só o texto cadastrado (o arquivo original fica no bucket).
        var examesDeSangue = secao(AcessoAtual.pode("EXAME_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "exames", omitidas,
                () -> exames.exportar(alunoId));
        // Automações (V222): mensagens geradas sobre ele e respostas (texto livre, pode ter dado de saúde).
        var mensagens = secao(AcessoAtual.pode("REGISTRO_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER"), "mensagensDasAutomacoes",
                omitidas, () -> automacoes.exportar(alunoId));
        var gamificacaoDoAluno = AcessoAtual.pode("TREINO_LER") ? gamificacao.exportar(alunoId) : null;
        if (gamificacaoDoAluno == null) {
            omitidas.add("gamificacao");
        }
        // Assistente de IA: só data, quem da equipe, tipo e situação, nunca o texto. A rota já exige ALUNO_LER (dependência de
        // ALUNO_EXPORTAR); roda com a chave do assistente desligada também.
        var doAssistente = secao(true, "assistente", omitidas, () -> assistente.exportarDoAluno(alunoId));
        // Reservas online feitas por ele (pela inscrição e pelo e-mail), com a permissão dos compromissos.
        var daInscricao = inscricao.contato(alunoId);
        var reservasOnline = secao(AcessoAtual.pode("AGENDA_LER"), "reservas", omitidas,
                () -> reservas.exportar(daInscricao.inscricaoId(), cadastro.email(), daInscricao.email()));
        // Cardio registrado (V368): a mesma permissão dos registros; o serviço anula os campos de saúde sem ALUNO_SENSIVEL_LER.
        var cardios = secao(AcessoAtual.pode("REGISTRO_LER"), "cardios", omitidas, () -> cardio.completoDoAluno(alunoId));
        // Avaliação da consultoria e fotos na página: com a permissão da vitrine; roda com a chave desligada também.
        if (!AcessoAtual.pode("VITRINE_LER")) {
            omitidas.add("paginaDaConsultoria");
        }
        var vitrine = AcessoAtual.pode("VITRINE_LER") ? paginaDaConsultoria.exportar(alunoId) : null;
        var tarefasDoAluno = secao(true, "tarefas", omitidas, () -> tarefas.exportar(alunoId));
        // Conversas do WhatsApp: a mesma permissão de quem as lê; o suporte não lê conversa nem por aqui.
        var eu = (br.com.treinos.api.security.UsuarioAutenticado) org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication().getPrincipal();
        // Conversa retida (de outro dono ou de outra inscrição) marca a seção como omitida, com o que pôde sair dentro dela.
        var conversas = secao(AcessoAtual.pode("WHATSAPP_CONVERSAS_VER") && !eu.suporte(), "conversasDoWhatsApp", omitidas, () -> {
            var exportadas = conversasDoWhatsApp.exportar(alunoId, eu.usuarioId(), LIMITE_POR_LISTA + 1);
            if (exportadas.retidas()) {
                omitidas.add("conversasDoWhatsApp");
            }
            return exportadas.mensagens();
        });
        var ligacoesDeExercicio = secao(AcessoAtual.pode("TREINO_LER"), "ligacoesDeExercicio", omitidas,
                () -> ligacoes.exportar(alunoId));
        return new Exportacao(Instant.now(), List.copyOf(omitidas), cadastro, pastasDoAluno, treino, dieta, mobilidade,
                registros, mobilidadeFeita, sessaoConcluida, peso, cuidadosDeSaude, liberacoesMedicas, atualizacao, anamnese, inscricaoDoAluno, financeiro, fotoDePerfil,
                cicloMenstrual, compromissos, avisos, avaliacaoFisica, aguaDoDia, pushDoCelular, versoes, comunidadeDoAluno, indicacao,
                tagsDoAluno, avisosWhatsApp, avisosDePlanoLiberado, contratos, regrasDeAtencao, notas, avisosDeNota, placasDosExercicios, satisfacaoDoAluno, marcacoes, preferenciaDeAgua, fotosHistoricas, examesDeSangue,
                mensagens, gamificacaoDoAluno, coletas, aparelhosDoAluno, academiaDoAluno, ultimoSinal, aoVivoDesligadoEm, doAssistente, reservasOnline, cardios, vitrine, tarefasDoAluno, conversas, ligacoesDeExercicio);
    }

    private static <T> Secao<T> secao(boolean pode, String nome, List<String> omitidas, Supplier<List<T>> busca) {
        if (!pode) {
            omitidas.add(nome);
            return null;
        }
        List<T> itens = busca.get();
        return itens.size() > LIMITE_POR_LISTA ? new Secao<>(List.copyOf(itens.subList(0, LIMITE_POR_LISTA)), true)
                : new Secao<>(itens, false);
    }

    /** As fotos saem só como metadados (pergunta e data de envio); os bytes não vão no arquivo. */
    private List<AtualizacaoExportada> atualizacoesExportadas(UUID alunoId) {
        // As ocorrências ABERTA sem aviso de atraso (futuras ou não respondidas) não têm nada do aluno: ficam fora.
        List<Atualizacao> todas = atualizacoes.findByAlunoIdOrderByDataAtualizacaoDesc(alunoId).stream()
                .filter(Atualizacao::isDadoDoAluno).toList();
        var ids = todas.stream().map(Atualizacao::getId).toList();
        var fotosPorAtualizacao = fotos.metadados(ids);
        // Pontos de atenção congelados no envio (tipo, pergunta, limite e valor; sem legenda), também com a chave desligada.
        var pontos = atencao.paraExportar(ids);
        return todas.stream().map(a -> atualizacao(a, fotosPorAtualizacao.getOrDefault(a.getId(), List.of()),
                pontos.getOrDefault(a.getId(), List.of()))).toList();
    }

    private AtualizacaoExportada atualizacao(Atualizacao a, List<FotoService.FotoExportada> fotosDela,
            List<br.com.treinos.api.atencao.AvaliadorDeAtencao.Fato> pontos) {
        return new AtualizacaoExportada(a.getId(), a.getPastaId(), a.getDataAtualizacao(), a.getEstado(),
                a.getQuestionarioVersaoId(), json.readTree(a.getRespostas()), a.getEnviadaEm(), a.getAtrasoAte(),
                a.getAtrasoMotivo(), a.getFeedback(), a.getFeedbackEm(), fotosDela, pontos);
    }
}
