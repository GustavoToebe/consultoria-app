package br.com.treinos.api.privacidade;

import br.com.treinos.api.inscricoes.InscricaoDoAluno;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe;
import br.com.treinos.api.atualizacoes.AtualizacaoRepository;
import br.com.treinos.api.auditoria.Auditar;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.dieta.PlanoDietaVersaoRepository;
import br.com.treinos.api.execucao.RegistroPesoRepository;
import br.com.treinos.api.alunos.FotoPerfilService;
import br.com.treinos.api.fotos.FotoService;
import br.com.treinos.api.lesoes.LesaoRepository;
import br.com.treinos.api.cuidados.CuidadoService;
import br.com.treinos.api.cuidados.LiberacaoMedicaService;
import br.com.treinos.api.privacidade.PrivacidadeDtos.AnonimizarRequest;
import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

/**
 * Anonimização do aluno que saiu (LGPD). Pelo treinador, só aluno já inativo e com o nome conferido no servidor; pelo
 * próprio aluno ("Excluir minha conta"), com a senha dele. Apaga o que é pessoal
 * ou sensível (peso, cuidados de saúde, respostas e feedback das atualizações, respostas das anamneses, observações das séries, dieta inteira, nome, e-mail,
 * senha, convite, sessões e a inscrição pelo link que virou o aluno) e mantém pastas, treinos e registros (carga e repetições, e os itens de mobilidade marcados, que
 * só dizem feito ou não feito; das sessões concluídas, sai só o comentário do aluno, e a linha, com o resultado e a data, fica; do cardio registrado saem batimento, calorias e esforço) para as contagens. Sem volta:
 * o cadastro anonimizado não é editado nem reativado. Nada disso vai a log ou à auditoria, que grava um resumo fixo.
 */
@Service
public class AnonimizacaoService {

    private final AlunoRepository alunos;
    private final ConsultoriaRepository consultorias;
    private final UsuarioRepository usuarios;
    private final br.com.treinos.api.auth.AcessoRetirado acessoRetirado;
    private final br.com.treinos.api.push.PushService push;
    private final br.com.treinos.api.versao.VersaoDoAppRepositorio versoesDoApp;
    private final PasswordEncoder senhas;
    private final RegistroPesoRepository pesos;
    private final LesaoRepository lesoes;
    private final CuidadoService cuidados;
    private final LiberacaoMedicaService liberacoes;
    private final AtualizacaoRepository atualizacoes;
    private final PlanoDietaRepository dietas;
    private final PlanoDietaVersaoRepository versoesDeDieta;
    private final AnonimizacaoRepositorio nativo;
    private final br.com.treinos.api.tarefas.TarefaRepository tarefas;
    private final FotoService fotos;
    private final FotoPerfilService fotoPerfil;
    private final InscricaoDoAluno inscricao;
    private final br.com.treinos.api.anamneses.AnamneseService anamneses;
    private final br.com.treinos.api.pagamentos.PagamentosDoAluno pagamentos;
    private final br.com.treinos.api.ciclo.CicloMenstrualService ciclo;
    private final br.com.treinos.api.posts.FeedbackEmPostService feedbackEmPost;
    private final br.com.treinos.api.agenda.AgendaService agenda;
    private final br.com.treinos.api.avaliacoes.AvaliacaoFisicaService avaliacoesFisicas;
    private final br.com.treinos.api.agua.AguaDoDiaService agua;
    private final br.com.treinos.api.marcacaodieta.MarcacaoDaDietaService marcacoesDaDieta;
    private final br.com.treinos.api.importacao.assistida.ImportacaoAssistidaDoAluno importacoesAssistidas;
    private final br.com.treinos.api.whatsapp.FilaDeAvisos avisosPeloWhatsApp;
    private final br.com.treinos.api.planos.liberacao.AvisosDePlanoLiberado avisosDePlano;
    private final br.com.treinos.api.automacoes.AutomacoesRepositorio automacoes;
    private final br.com.treinos.api.contratos.ContratoService contratos;
    private final br.com.treinos.api.atencao.AtencaoDaAtualizacao atencao;
    private final br.com.treinos.api.fotos.SessaoMidiaService midiasDasSessoes;
    private final br.com.treinos.api.placas.PlacasDoExercicioService placas;
    private final br.com.treinos.api.aparelhos.AparelhoService aparelhos;
    private final br.com.treinos.api.academia.AcademiaService academia;
    private final br.com.treinos.api.satisfacao.SatisfacaoDoAluno satisfacao;
    private final br.com.treinos.api.auth.CodigoLoginEmailRepositorio codigosDeLogin;
    private final br.com.treinos.api.execucao.IndicesDeVersao indicesDeVersao;
    private final br.com.treinos.api.exames.ExameService exames;
    private final br.com.treinos.api.leitura.Leituras leituras;
    private final br.com.treinos.api.comunidade.TentativasService tentativasDeCampeonato;
    private final br.com.treinos.api.agenda.ReservaDoAluno reservas;
    private final br.com.treinos.api.conversas.PrivacidadeDasConversas conversasDoWhatsApp;
    private final br.com.treinos.api.vitrine.AvaliacaoDoAlunoService paginaDaConsultoria;

    public AnonimizacaoService(AlunoRepository alunos, ConsultoriaRepository consultorias, UsuarioRepository usuarios, br.com.treinos.api.auth.AcessoRetirado acessoRetirado,
                               PasswordEncoder senhas, RegistroPesoRepository pesos,
                               LesaoRepository lesoes, AtualizacaoRepository atualizacoes, PlanoDietaRepository dietas,
                               PlanoDietaVersaoRepository versoesDeDieta, AnonimizacaoRepositorio nativo,
                               FotoService fotos, FotoPerfilService fotoPerfil, InscricaoDoAluno inscricao,
                               br.com.treinos.api.anamneses.AnamneseService anamneses,
                               br.com.treinos.api.pagamentos.PagamentosDoAluno pagamentos,
                               br.com.treinos.api.ciclo.CicloMenstrualService ciclo,
                               br.com.treinos.api.posts.FeedbackEmPostService feedbackEmPost,
                               br.com.treinos.api.agenda.AgendaService agenda,
                               br.com.treinos.api.avaliacoes.AvaliacaoFisicaService avaliacoesFisicas,
                               br.com.treinos.api.agua.AguaDoDiaService agua,
                               br.com.treinos.api.marcacaodieta.MarcacaoDaDietaService marcacoesDaDieta, br.com.treinos.api.push.PushService push,
                               br.com.treinos.api.versao.VersaoDoAppRepositorio versoesDoApp,
                               br.com.treinos.api.importacao.assistida.ImportacaoAssistidaDoAluno importacoesAssistidas,
                               br.com.treinos.api.whatsapp.FilaDeAvisos avisosPeloWhatsApp,
                               br.com.treinos.api.planos.liberacao.AvisosDePlanoLiberado avisosDePlano,
                               br.com.treinos.api.automacoes.AutomacoesRepositorio automacoes,
                               br.com.treinos.api.contratos.ContratoService contratos,
                               br.com.treinos.api.atencao.AtencaoDaAtualizacao atencao,
                               br.com.treinos.api.fotos.SessaoMidiaService midiasDasSessoes,
                               br.com.treinos.api.placas.PlacasDoExercicioService placas,
                               br.com.treinos.api.aparelhos.AparelhoService aparelhos,
                               br.com.treinos.api.academia.AcademiaService academia,
                               br.com.treinos.api.auth.CodigoLoginEmailRepositorio codigosDeLogin,
                               br.com.treinos.api.satisfacao.SatisfacaoDoAluno satisfacao,
                               br.com.treinos.api.execucao.IndicesDeVersao indicesDeVersao,
                               br.com.treinos.api.exames.ExameService exames,
                               br.com.treinos.api.leitura.Leituras leituras,
                               br.com.treinos.api.comunidade.TentativasService tentativasDeCampeonato,
                               br.com.treinos.api.agenda.ReservaDoAluno reservas,
                               br.com.treinos.api.conversas.PrivacidadeDasConversas conversasDoWhatsApp,
                               CuidadoService cuidados, LiberacaoMedicaService liberacoes,
                               br.com.treinos.api.vitrine.AvaliacaoDoAlunoService paginaDaConsultoria,
                               br.com.treinos.api.tarefas.TarefaRepository tarefas) {
        this.conversasDoWhatsApp = conversasDoWhatsApp;
        this.cuidados = cuidados;
        this.liberacoes = liberacoes;
        this.paginaDaConsultoria = paginaDaConsultoria;
        this.tarefas = tarefas;
        this.reservas = reservas;
        this.tentativasDeCampeonato = tentativasDeCampeonato;
        this.exames = exames;
        this.leituras = leituras;
        this.indicesDeVersao = indicesDeVersao;
        this.satisfacao = satisfacao;
        this.codigosDeLogin = codigosDeLogin;
        this.placas = placas;
        this.aparelhos = aparelhos;
        this.academia = academia;
        this.midiasDasSessoes = midiasDasSessoes;
        this.atencao = atencao;
        this.avisosDePlano = avisosDePlano;
        this.automacoes = automacoes;
        this.contratos = contratos;
        this.avisosPeloWhatsApp = avisosPeloWhatsApp;
        this.importacoesAssistidas = importacoesAssistidas;
        this.push = push;
        this.versoesDoApp = versoesDoApp;
        this.agua = agua;
        this.marcacoesDaDieta = marcacoesDaDieta;
        this.agenda = agenda;
        this.avaliacoesFisicas = avaliacoesFisicas;
        this.anamneses = anamneses;
        this.pagamentos = pagamentos;
        this.ciclo = ciclo;
        this.feedbackEmPost = feedbackEmPost;
        this.alunos = alunos;
        this.consultorias = consultorias;
        this.usuarios = usuarios;
        this.acessoRetirado = acessoRetirado;
        this.senhas = senhas;
        this.pesos = pesos;
        this.lesoes = lesoes;
        this.atualizacoes = atualizacoes;
        this.dietas = dietas;
        this.versoesDeDieta = versoesDeDieta;
        this.nativo = nativo;
        this.fotos = fotos;
        this.fotoPerfil = fotoPerfil;
        this.inscricao = inscricao;
    }

    @Transactional
    @Auditar(acao = "ALUNO_ANONIMIZADO", entidade = "ALUNO", resumo = "Anonimizou o cadastro de um aluno.")
    public AlunoDetalhe anonimizar(UUID alunoId, AnonimizarRequest r) {
        Aluno aluno = buscar(alunoId);
        if (aluno.isAtivo()) {
            throw new ConflictException("Inative o aluno antes de anonimizar.", "ALUNO_ATIVO");
        }
        if (!igual(aluno.getNome(), r.nomeConfirmado())) {
            throw new ValidacaoException("O nome digitado não confere com o do aluno.", "NOME_NAO_CONFERE",
                    List.of(new ApiError.FieldError("nomeConfirmado", "Digite o nome do aluno exatamente como está no cadastro.")));
        }
        // O telefone do usuário acabou de ser apagado (Usuario.anonimizar): não há o que mostrar.
        return AlunoDetalhe.de(apagar(aluno), null, null, null, null, null, null);
    }

    /**
     * "Excluir minha conta", pedido pelo próprio aluno ({@link ExclusaoDeContaService}, exigência da App Store e direito
     * de eliminação da LGPD): a mesma anonimização do treinador, sem {@code ALUNO_ANONIMIZAR} nem a conferência do nome
     * (quem chama já conferiu a senha e o "EXCLUIR"). O aluno ainda está ativo: a anonimização o inativa junto. Roda só
     * dentro da transação de quem chama, que grava a auditoria {@code ALUNO_EXCLUIU_CONTA} (por isso sem {@code @Auditar}).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void anonimizarPeloProprioAluno(UUID alunoId) {
        apagar(buscar(alunoId));
    }

    /**
     * Trava a consultoria e só então o aluno ({@code buscarParaAlterar}), a mesma ordem do {@code AlunoService}: a agenda
     * trava a consultoria e depois insere participantes (FK para o aluno), e a anonimização escreve na agenda
     * ({@code agenda.apagarDoAluno}); travar o aluno primeiro cruzaria as duas travas em círculo (D18). Vale para o
     * treinador e para "Excluir minha conta", que passa por aqui.
     */
    private Aluno buscar(UUID alunoId) {
        if (consultorias.travar(TenantContext.get()).isEmpty()) {
            throw new NaoEncontradoException("Consultoria não encontrada.");
        }
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        if (aluno.isAnonimizado()) {
            throw new ConflictException("Este aluno já foi anonimizado.", "ALUNO_ANONIMIZADO");
        }
        return aluno;
    }

    /** O apagar em si, igual nos dois caminhos; o aluno já vem travado ({@code buscarParaAlterar}). */
    private Aluno apagar(Aluno aluno) {
        UUID alunoId = aluno.getId();
        UUID consultoriaId = aluno.getConsultoriaId();

        // Conversas do WhatsApp: antes de tudo, porque são achadas pelo telefone do cadastro e pela inscrição, apagados adiante.
        conversasDoWhatsApp.apagarDoAluno(alunoId);
        // Dado sensível: apaga as linhas (entidades normais) e limpa o texto livre das imutáveis por SQL nativo.
        pesos.deleteAll(pesos.findByAlunoIdOrderByDataAsc(alunoId));
        // Cuidados de saúde e liberações médicas (V627), e a cópia parada das lesões antigas, que ainda é dado de saúde.
        cuidados.apagarDoAluno(alunoId);
        liberacoes.apagarDoAluno(consultoriaId, alunoId);
        lesoes.apagarDoAluno(alunoId);
        // Circunferências da avaliação física: saem inteiras (o peso de cada data já sai com os pesos, acima).
        avaliacoesFisicas.apagarDoAluno(alunoId);
        // Sessões da importação assistida ainda abertas: o que guardam do aluno (grupo ligado a ele, candidato) sai.
        importacoesAssistidas.apagarDoAluno(alunoId);
        // Água marcada pelo aluno (dado de dieta): sai inteira, como a dieta.
        agua.apagarDoAluno(consultoriaId, alunoId);
        // Alimentos que o aluno marcou da dieta e a preferência de marcar (dado de dieta): saem inteiros.
        marcacoesDaDieta.apagarDoAluno(consultoriaId, alunoId);
        var respondidas = atualizacoes.findByAlunoIdOrderByDataAtualizacaoDesc(alunoId);
        respondidas.forEach(a -> a.limparDadosPessoais());
        // O que ele escreveu e virou página de post (item 45) sai dos posts.
        feedbackEmPost.esquecer(respondidas.stream().map(a -> a.getId()).collect(java.util.stream.Collectors.toSet()));
        // Pontos de atenção (V112): dado derivado de saúde; a atualização fica, então o cascade não roda. Com a chave desligada também.
        atencao.apagarDoAluno(consultoriaId, alunoId);
        anamneses.anonimizarDoAluno(alunoId);
        for (var plano : dietas.findByAlunoIdOrderByCriadoEmDesc(alunoId)) {
            versoesDeDieta.deleteAll(versoesDeDieta.findByPlanoIdOrderByNumeroAsc(plano.getId()));
        }
        versoesDeDieta.flush();
        dietas.deleteAll(dietas.findByAlunoIdOrderByCriadoEmDesc(alunoId));
        dietas.flush();
        // Fotos de corpo: saem do ar na hora e o bucket é esvaziado pela fila de remoção (HTTP fora desta transação).
        fotos.removerTodasDoAluno(alunoId);
        // Fotos e vídeos dos treinos concluídos (V199): as linhas saem e os objetos vão para a mesma fila. Antes de o aluno sair,
        // porque o cascade do banco levaria as linhas sem enfileirar os objetos.
        midiasDasSessoes.apagarTodasDoAluno(consultoriaId, alunoId);
        // Campeonatos (V245/V246): tentativas, vídeos (para a mesma fila) e medalhas saem.
        tentativasDeCampeonato.apagarDoAluno(consultoriaId, alunoId);
        // Exames de sangue (V169): as linhas saem e os arquivos originais vão para a mesma fila de remoção do bucket.
        exames.apagarDoAluno(consultoriaId, alunoId);
        leituras.apagarDoAluno(consultoriaId, alunoId);
        fotoPerfil.removerDoAluno(alunoId);
        ciclo.apagarNaAnonimizacao(alunoId);
        // Página da consultoria (V618/V620): avaliação e antes e depois saem.
        paginaDaConsultoria.apagarDoAluno(alunoId);
        // Agenda presencial: o aluno sai de todos os compromissos (o de aluno único é apagado) e os avisos dele também.
        agenda.apagarDoAluno(consultoriaId, alunoId);
        // Avisos de "plano liberado" (V106): sem texto nem dado pessoal, mas saem com o resto do rastro do aluno.
        avisosDePlano.apagarDoAluno(consultoriaId, alunoId);
        // Contratação encerrada, abertas canceladas e o texto livre do treinador sobre a cobrança apagado; valores ficam.
        pagamentos.encerrarPorAnonimizacao(alunoId);
        pagamentos.apagarDoAluno(alunoId);
        // Fontes do Over (V360): o material pode citar o aluno. Precisa do nome de antes (aluno.anonimizar vem no fim).
        nativo.apagarNomeDasFontes(consultoriaId, aluno.getNome());
        // Antes da inscrição: é por ela que a conversa que só citou o interessado é achada.
        nativo.apagarAssistenteDoAluno(consultoriaId, alunoId);
        // A inscrição pelo link que virou este aluno (nome, contato, objetivo e notas) sai inteira. Depois dos pagamentos: é por ela
        // que o aviso de um link pré-aceite sem cobrança é achado, e apagá-la leva os links em cascata.
        // Reservas online dele (nome, WhatsApp, e-mail e o nome no evento). Antes: a inscrição e o e-mail do aluno as acham.
        var daInscricao = inscricao.contato(alunoId);
        reservas.apagarDoAluno(daInscricao.inscricaoId(), aluno.getEmail(), daInscricao.email());
        inscricao.apagarDoAluno(alunoId);
        // Contratos digitais (V105, D16): pendente e cancelado saem (o texto leva CPF e endereço); o assinado fica como prova.
        contratos.apagarDoAluno(alunoId);
        // Avisos pelo WhatsApp: o que ainda não saiu não sai mais (a autorização é zerada em Aluno.anonimizar; o histórico não tem dado pessoal).
        avisosPeloWhatsApp.cancelarPendentesDoAluno(consultoriaId, alunoId, "ALUNO_ANONIMIZADO");
        // As tags do aluno (V093): o nome é texto livre do treinador e pode identificar a pessoa; a ligação sai e a tag da consultoria fica.
        nativo.apagarTagsDoAluno(consultoriaId, alunoId);
        // Automações (V222): as mensagens e respostas dele saem, e ele deixa o público das regras.
        automacoes.apagarDoAluno(consultoriaId, alunoId);
        // Placas por exercício (V131): preferência de quem não usa mais o app; as séries guardam as placas de cada registro e ficam.
        placas.apagarDoAluno(consultoriaId, alunoId);
        // Aparelhos (V270): o apelido é texto do aluno; a cópia nas séries é apagada com os textos livres abaixo.
        aparelhos.apagarDoAluno(consultoriaId, alunoId);
        // Academia do aluno (V609): cadastro de quem não usa mais o app.
        academia.apagarDoAluno(consultoriaId, alunoId);
        // Pesquisa de satisfação (V142): o motivo e o relato são texto livre sensível e o aceite de contato some; as notas ficam nos agregados.
        satisfacao.apagarDoAluno(alunoId);
        nativo.apagarObservacoesDasExecucoes(consultoriaId, alunoId);
        nativo.apagarGamificacao(consultoriaId, alunoId);
        nativo.apagarTreinoAoVivo(consultoriaId, alunoId);
        nativo.apagarComentariosDasSessoesConcluidas(consultoriaId, alunoId);
        nativo.apagarDadosDeSaudeDosCardios(consultoriaId, alunoId);
        // Tarefas da equipe ligadas ao aluno (título e observação podem citá-lo); as da inscrição saem com ela, pelo banco.
        tarefas.apagarDoAluno(consultoriaId, alunoId);
        // Indicações que ele fez (inscrições de outras pessoas perdem o vínculo) e o link antigo dele morre (código novo).
        nativo.desfazerIndicacoes(consultoriaId, alunoId);
        // Sai do pod da comunidade, com ou sem usuário (V082); o UPDATE leva a consultoria explícita.
        alunos.tirarDoPod(consultoriaId, alunoId);
        nativo.apagarNomesDosTitulos(consultoriaId, alunoId);
        nativo.apagarTextoLivreDosPlanos(consultoriaId, alunoId);
        nativo.apagarLigacoesDeExercicio(consultoriaId, alunoId);
        indicesDeVersao.esquecerDoAluno(consultoriaId, alunoId); // o LRU guardava as versões de antes da limpeza

        if (aluno.getUsuarioId() != null) {
            usuarios.buscarParaAlterar(aluno.getUsuarioId()).ifPresent(u -> {
                u.anonimizar(Aluno.NOME_ANONIMIZADO, "anonimizado+" + u.getId() + "@anonimizado.invalid",
                        senhas.encode(segredoAleatorio()));
            });
            push.apagarDoUsuario(consultoriaId, aluno.getUsuarioId());
            versoesDoApp.apagarDoUsuario(consultoriaId, aluno.getUsuarioId());
            nativo.apagarNotificacoesDoUsuario(consultoriaId, aluno.getUsuarioId()); // o sino (V173): avisos do aluno saem junto
            // Códigos de 6 dígitos pendentes (entrar, criar senha, excluir): o usuário fica anonimizado, então o cascade do banco não roda.
            codigosDeLogin.apagarDoUsuario(aluno.getUsuarioId());
            // Posts e comentários da comunidade (autor_nome e texto) e as reações dele; as conquistas não têm texto e ficam.
            nativo.anonimizarComunidade(consultoriaId, aluno.getUsuarioId(), Aluno.NOME_ANONIMIZADO);
            usuarios.findById(aluno.getUsuarioId()).ifPresent(acessoRetirado::encerrarSessoes);
        }
        aluno.anonimizar(Instant.now());
        Aluno salvo = alunos.saveAndFlush(aluno);
        alunos.limparAcessoDesativado(salvo.getConsultoriaId(), salvo.getId()); // colunas só leitura na JPA: o save não as limpa
        salvo.reativarAcesso(); // e o espelho em memória, para a resposta não sair com o motivo velho
        return salvo;
    }

    private static boolean igual(String nome, String digitado) {
        return nome.strip().equalsIgnoreCase(digitado == null ? "" : digitado.strip());
    }

    private static String segredoAleatorio() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
