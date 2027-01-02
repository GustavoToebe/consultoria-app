package br.com.treinos.api.anamneses;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.anamneses.AnamneseDtos.AnamneseAtribuida;
import br.com.treinos.api.anamneses.AnamneseDtos.AnamneseDetalhe;
import br.com.treinos.api.anamneses.AnamneseDtos.AnamneseExportada;
import br.com.treinos.api.anamneses.AnamneseDtos.AnamneseResumo;
import br.com.treinos.api.anamneses.AnamneseDtos.DispensarRequest;
import br.com.treinos.api.anamneses.AnamneseDtos.EnviarRequest;
import br.com.treinos.api.anamneses.AnamneseDtos.LinkDaAnamnese;
import br.com.treinos.api.atualizacoes.Atualizacao;
import br.com.treinos.api.atualizacoes.AtualizacaoRepository;
import br.com.treinos.api.atualizacoes.ValidadorAtualizacao;
import br.com.treinos.api.auditoria.Auditar;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.cuidados.CuidadoService;
import br.com.treinos.api.cuidados.CuidadosDaAnamnese;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.fotos.FotoService;
import br.com.treinos.api.pastas.PastaVigente;
import br.com.treinos.api.questionarios.Questionario;
import br.com.treinos.api.questionarios.QuestionarioImagemService;
import br.com.treinos.api.questionarios.QuestionarioResolver;
import br.com.treinos.api.questionarios.QuestionarioService;
import br.com.treinos.api.questionarios.QuestionarioVersaoRepository;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * Anamnese atribuída ao aluno (respondida logada, no app ou na web). A equipe atribui um questionário de anamnese
 * publicado (a versão daquele momento fica presa à atribuição), acompanha, marca como revisada ou dispensa com motivo.
 * Uma pendente por aluno. O envio do aluno é idempotente: reenviar a já enviada devolve o estado sem mudar nada.
 * Respostas são dado sensível: nada daqui vai a log, e a auditoria grava resumos fixos. Tudo passa pelo {@code @TenantId}:
 * aluno ou anamnese de outra consultoria responde 404.
 */
@Service
public class AnamneseService {

    private final AnamneseRepository anamneses;
    private final AlunoRepository alunos;
    private final QuestionarioService questionarios;
    private final QuestionarioResolver resolver;
    private final QuestionarioVersaoRepository versoes;
    private final QuestionarioImagemService imagens;
    private final ValidadorAtualizacao validador;
    private final FotoService fotos;
    private final UsuarioRepository usuarios;
    private final AtualizacaoRepository atualizacoes;
    private final br.com.treinos.api.atualizacoes.AtualizacaoItemRepository itensDeAtualizacao;
    private final PastaVigente pastaVigente;
    private final Auditoria auditoria;
    private final PerfilDaAnamnese perfil;
    private final JsonMapper json;
    private final CuidadoService cuidados;
    private final String appUrl;

    public AnamneseService(AnamneseRepository anamneses, AlunoRepository alunos, QuestionarioService questionarios,
                           QuestionarioResolver resolver, QuestionarioVersaoRepository versoes,
                           QuestionarioImagemService imagens, ValidadorAtualizacao validador, FotoService fotos,
                           UsuarioRepository usuarios, AtualizacaoRepository atualizacoes,
                           br.com.treinos.api.atualizacoes.AtualizacaoItemRepository itensDeAtualizacao, PastaVigente pastaVigente,
                           Auditoria auditoria, PerfilDaAnamnese perfil, JsonMapper json, CuidadoService cuidados,
                           @Value("${treinos.app-url}") String appUrl) {
        this.appUrl = appUrl.endsWith("/") ? appUrl.substring(0, appUrl.length() - 1) : appUrl;
        this.anamneses = anamneses;
        this.alunos = alunos;
        this.questionarios = questionarios;
        this.resolver = resolver;
        this.versoes = versoes;
        this.imagens = imagens;
        this.validador = validador;
        this.fotos = fotos;
        this.usuarios = usuarios;
        this.atualizacoes = atualizacoes;
        this.itensDeAtualizacao = itensDeAtualizacao;
        this.pastaVigente = pastaVigente;
        this.auditoria = auditoria;
        this.perfil = perfil;
        this.json = json;
        this.cuidados = cuidados;
    }

    // ---------------------------------------------------------------- equipe

    /** Trava o aluno: duas atribuições ao mesmo tempo esperam em fila e a segunda encontra a pendente (409). */
    @Transactional
    @Auditar(acao = "ANAMNESE_ATRIBUIDA", entidade = "ANAMNESE", resumo = "Enviou uma anamnese ao aluno.")
    public AnamneseDetalhe atribuir(UUID alunoId, UUID questionarioId, UUID usuarioId) {
        return criar(alunoId, questionarioId, usuarioId, false).anamnese();
    }

    /**
     * Atribui e já gera o link de uso único ({@code APP_URL/anamnese#codigo=...}): é a única vez em que o código bruto existe (o banco
     * guarda o hash); para outro link, {@link #gerarLink}. A auditoria é a mesma da atribuição, sem o link.
     */
    @Transactional
    @Auditar(acao = "ANAMNESE_ATRIBUIDA", entidade = "ANAMNESE", resumo = "Enviou uma anamnese ao aluno.")
    public AnamneseAtribuida atribuirComLink(UUID alunoId, UUID questionarioId, UUID usuarioId) {
        return criar(alunoId, questionarioId, usuarioId, true);
    }

    private AnamneseAtribuida criar(UUID alunoId, UUID questionarioId, UUID usuarioId, boolean comLink) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        Questionario q = questionarios.exigirAnamneseUsavel(questionarioId);
        if (anamneses.existsByAlunoIdAndSituacao(alunoId, Anamnese.Situacao.PENDENTE)) {
            throw pendente();
        }
        var versao = resolver.publicada(q);
        Anamnese a = new Anamnese(alunoId, versao.versaoId(), usuarioId, Instant.now());
        String link = comLink ? novoLink(a) : null;
        Anamnese nova;
        try {
            nova = anamneses.saveAndFlush(a);
        } catch (DataIntegrityViolationException corrida) {
            // Só a corrida com outra atribuição (o índice parcial da pendente) vira 409; qualquer outra violação é defeito e
            // sobe como erro, em vez de se passar por "já há uma pendente".
            if (violouPendente(corrida)) throw pendente();
            throw corrida;
        }
        return new AnamneseAtribuida(detalhe(nova, aluno), link);
    }

    /**
     * Link novo para a anamnese pendente (o anterior deixa de valer na hora). O aluno anonimizado não recebe: não há mais a quem
     * perguntar. Idempotência não existe de propósito: cada chamada é um código novo.
     */
    @Transactional
    @Auditar(acao = "ANAMNESE_LINK_GERADO", entidade = "ANAMNESE", resumo = "Gerou um link para o aluno responder a anamnese.")
    public LinkDaAnamnese gerarLink(UUID id) {
        Anamnese a = buscarParaAlterar(id);
        if (a.getSituacao() != Anamnese.Situacao.PENDENTE) {
            throw new ConflictException("Só uma anamnese pendente tem link para responder.", "ANAMNESE_NAO_PENDENTE");
        }
        AlunoService.exigirNaoAnonimizado(alunos.findById(a.getAlunoId())
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado.")));
        String link = novoLink(a);
        anamneses.saveAndFlush(a);
        return new LinkDaAnamnese(link);
    }

    /** Código de 256 bits no fragmento (nunca no caminho nem na query); o banco guarda só o SHA-256. */
    private String novoLink(Anamnese a) {
        String codigo = OpaqueTokenGenerator.gerar();
        a.novoCodigoPublico(OpaqueTokenGenerator.hash(codigo));
        return appUrl + "/anamnese#codigo=" + codigo;
    }

    @Transactional
    public Anamnese gravarAnamneseRespondida(UUID alunoId, UUID questionarioVersaoId, String respostas, UUID autorId) {
        Instant agora = Instant.now();
        Anamnese a = new Anamnese(alunoId, questionarioVersaoId, autorId, agora, respostas, Anamnese.Situacao.ENVIADA, agora);
        return anamneses.saveAndFlush(a);
    }

    /** A anamnese trazida de um documento; {@code false} quando o aluno já tem uma igual (mesma versão e respostas). */
    @Transactional
    public boolean importarRespondida(UUID alunoId, UUID questionarioVersaoId, String respostas, UUID autorId) {
        JsonNode novas = json.readTree(respostas);
        if (anamneses.findByAlunoIdOrderByAtribuidaEmDesc(alunoId).stream().anyMatch(a ->
                questionarioVersaoId.equals(a.getQuestionarioVersaoId()) && a.getRespostas() != null
                        && novas.equals(json.readTree(a.getRespostas())))) {
            return false;
        }
        Anamnese a = gravarAnamneseRespondida(alunoId, questionarioVersaoId, respostas, autorId);
        auditoria.registrarEvento("ANAMNESE_IMPORTADA", "ANAMNESE", a.getId(), "Importou uma anamnese respondida.");
        return true;
    }

    /** Índice único da anamnese pendente por aluno (V013). Só olha o nome da restrição, nunca a mensagem do banco. */
    static final String INDICE_DA_PENDENTE = "ux_anamnese_pendente";

    static boolean violouPendente(DataIntegrityViolationException e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof org.hibernate.exception.ConstraintViolationException c && INDICE_DA_PENDENTE.equals(c.getConstraintName())) {
                return true;
            }
        }
        return false;
    }

    @Transactional(readOnly = true)
    public List<AnamneseResumo> doAluno(UUID alunoId) {
        exigirAluno(alunoId);
        var abertas = perfil.abertasPorAnamnese(alunoId);
        return anamneses.findByAlunoIdOrderByAtribuidaEmDesc(alunoId).stream().map(a -> {
            var v = resolver.fixa(a.getQuestionarioVersaoId());
            return new AnamneseResumo(a.getId(), a.getSituacao().name(), v.nome(), v.numero(), a.getAtribuidaEm(),
                    a.getEnviadaEm(), a.getRevisadaEm(), a.getDispensadaEm(), a.getDispensaMotivo(), a.getVersao(),
                    abertas.getOrDefault(a.getId(), 0L));
        }).toList();
    }

    @Transactional(readOnly = true)
    public AnamneseDetalhe detalhe(UUID id) {
        return detalhe(buscar(id));
    }

    @Transactional
    @Auditar(acao = "ANAMNESE_DISPENSADA", entidade = "ANAMNESE", resumo = "Dispensou uma anamnese pendente.")
    public AnamneseDetalhe dispensar(UUID id, DispensarRequest r, UUID usuarioId) {
        Anamnese a = buscarParaAlterar(id);
        exigirMesmaVersao(a, r.versao());
        if (a.getSituacao() != Anamnese.Situacao.PENDENTE) {
            throw new ConflictException("Só uma anamnese pendente pode ser dispensada.", "ANAMNESE_NAO_PENDENTE");
        }
        a.dispensar(usuarioId, r.motivo().strip(), Instant.now());
        return detalhe(anamneses.saveAndFlush(a));
    }

    /** Idempotente: marcar de novo a já revisada responde 200 sem gravar nem auditar. */
    @Transactional
    public AnamneseDetalhe revisar(UUID id, Long versao, UUID usuarioId) {
        Anamnese a = buscarParaAlterar(id);
        if (a.getSituacao() == Anamnese.Situacao.REVISADA) {
            return detalhe(a);
        }
        exigirMesmaVersao(a, versao);
        if (a.getSituacao() != Anamnese.Situacao.ENVIADA) {
            throw new ConflictException("A anamnese ainda não foi enviada pelo aluno.", "ANAMNESE_NAO_ENVIADA");
        }
        a.revisar(usuarioId, Instant.now());
        Anamnese gravada = anamneses.saveAndFlush(a);
        auditoria.registrarEvento("ANAMNESE_REVISADA", "ANAMNESE", gravada.getId(), "Marcou uma anamnese como revisada.");
        return detalhe(gravada);
    }

    /**
     * Aplica ao cadastro a alteração que a anamnese propôs (a rota exige {@code ANAMNESE_ALTERAR}; o
     * {@link PerfilDaAnamnese} exige também a permissão do campo). Idempotente: aplicar a já aplicada não grava nem audita.
     */
    @Transactional
    public AnamneseDetalhe aplicarAlteracao(UUID id, UUID alteracaoId, UUID usuarioId) {
        Anamnese a = buscar(id);
        if (perfil.aplicar(a, alteracaoId, usuarioId)) {
            auditoria.registrarEvento("ANAMNESE_ALTERACAO_APLICADA", "ANAMNESE", a.getId(),
                    "Aplicou ao cadastro uma alteração proposta pela anamnese.");
        }
        return detalhe(a);
    }

    /** Descarta a alteração proposta; o cadastro fica como está. Idempotente, como aplicar. */
    @Transactional
    public AnamneseDetalhe descartarAlteracao(UUID id, UUID alteracaoId, UUID usuarioId) {
        Anamnese a = buscar(id);
        if (perfil.descartar(a, alteracaoId, usuarioId)) {
            auditoria.registrarEvento("ANAMNESE_ALTERACAO_DESCARTADA", "ANAMNESE", a.getId(),
                    "Descartou uma alteração do cadastro proposta pela anamnese.");
        }
        return detalhe(a);
    }

    // ---------------------------------------------------------------- aluno

    /** A pendente; sem ela, a última enviada ou revisada. Nenhuma (ou só dispensadas): 404. */
    @Transactional(readOnly = true)
    public AnamneseDetalhe atualDoAluno(UsuarioAutenticado eu) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        List<Anamnese> todas = anamneses.findByAlunoIdOrderByAtribuidaEmDesc(alunoId);
        Optional<Anamnese> escolhida = todas.stream().filter(a -> a.getSituacao() == Anamnese.Situacao.PENDENTE).findFirst()
                .or(() -> todas.stream().filter(Anamnese::isEnviada).findFirst());
        return escolhida.map(a -> detalhe(a).paraAluno())
                .orElseThrow(() -> new NaoEncontradoException("Nenhuma anamnese para responder."));
    }

    /**
     * Envio do aluno. Já enviada (rede caiu depois do commit, clique duplo): devolve o estado sem mudar nada. A versão
     * respondida tem de ser a da atribuição; as respostas são validadas por ela (pergunta escondida por condição não é
     * obrigatória e a resposta dela é descartada) e as fotos pendentes são ligadas na mesma transação. Também na mesma
     * transação, as respostas com destino no cadastro preenchem o que estava vazio e propõem o que difere
     * ({@link PerfilDaAnamnese}).
     */
    @Transactional
    public AnamneseDetalhe enviar(UsuarioAutenticado eu, UUID id, EnviarRequest r) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        Anamnese a = anamneses.buscarParaAlterar(id).filter(x -> x.getAlunoId().equals(alunoId))
                .orElseThrow(() -> new NaoEncontradoException("Anamnese não encontrada."));
        if (a.isEnviada()) {
            return detalhe(a).paraAluno();
        }
        if (a.getSituacao() == Anamnese.Situacao.DISPENSADA) {
            throw new ConflictException("Seu treinador dispensou esta anamnese.", "ANAMNESE_DISPENSADA");
        }
        if (!a.getQuestionarioVersaoId().equals(r.questionarioVersaoId())) {
            throw new ConflictException("Esta anamnese é de outra versão. Recarregue.", "ANAMNESE_VERSAO_DIFERENTE");
        }
        return detalhe(gravarEnvio(a, r.respostas(), eu.usuarioId(), false)).paraAluno();
    }

    /**
     * Envio pelo link público (rota sem login, já dentro da consultoria do código; a trava de linha faz o segundo clique não achar mais o
     * código). Mesma validação, mesmo perfil e mesmas fotos do envio logado; o link morre na mesma gravação. Sem aluno logado, o peso
     * entra como registrado pelo usuário do próprio aluno (se tem) ou por quem atribuiu a anamnese; sem nenhum dos dois ele vira
     * pendência para a equipe aplicar. Link inexistente, de outra situação ou de aluno inativo ou anonimizado: o mesmo 404.
     */
    @Transactional
    public void enviarPorLink(String codigoHash, UUID questionarioVersaoId, JsonNode respostas) {
        Anamnese a = anamneses.pendentePorCodigoParaAlterar(codigoHash).orElseThrow(AnamnesePublicaAcoes::linkInvalido);
        Aluno aluno = alunos.findById(a.getAlunoId()).filter(x -> x.isAtivo() && !x.isAnonimizado())
                .orElseThrow(AnamnesePublicaAcoes::linkInvalido);
        if (!a.getQuestionarioVersaoId().equals(questionarioVersaoId)) {
            throw new ConflictException("Esta anamnese é de outra versão. Recarregue.", "ANAMNESE_VERSAO_DIFERENTE");
        }
        UUID registradoPor = aluno.getUsuarioId() != null ? aluno.getUsuarioId() : a.getAtribuidaPor();
        gravarEnvio(a, respostas, registradoPor, true);
    }

    /**
     * O mesmo envio para o aluno logado e para o link: valida pela versão da atribuição, grava (o que zera o código do link), liga as
     * fotos, audita e alimenta o cadastro. {@code doSistema}: sem usuário logado, a auditoria sai como do Sistema.
     */
    private Anamnese gravarEnvio(Anamnese a, JsonNode respostasEnviadas, UUID registradoPor, boolean doSistema) {
        JsonNode modelo = json.readTree(resolver.fixa(a.getQuestionarioVersaoId()).conteudo());
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        JsonNode respostas = validador.validar(modelo, respostasEnviadas, fotos.ligadas(), "ANAMNESE_INVALIDA", hoje);
        a.enviar(json.writeValueAsString(respostas), Instant.now());
        Anamnese gravada = anamneses.saveAndFlush(a);
        ligarFotos(modelo, respostas, gravada.getAlunoId(), gravada.getId());
        var informados = CuidadosDaAnamnese.pedidos(json, modelo, respostas, gravada.getId());
        if (!informados.isEmpty()) {
            cuidados.informarDaAnamnese(gravada.getAlunoId(), informados, registradoPor);
        }
        auditar(doSistema, "ANAMNESE_ENVIADA", gravada,
                doSistema ? "O aluno enviou as respostas da anamnese pelo link." : "Enviou as respostas da anamnese.");
        if (perfil.aplicarNoEnvio(gravada, modelo, respostas, registradoPor, hoje)) {
            auditar(doSistema, "ANAMNESE_CADASTRO_PREENCHIDO", gravada, "A anamnese preencheu campos vazios do cadastro.");
        }
        return gravada;
    }

    private void auditar(boolean doSistema, String acao, Anamnese a, String resumo) {
        if (doSistema) {
            auditoria.registrarDoSistema(a.getConsultoriaId(), acao, "ANAMNESE", a.getId(), resumo);
        } else {
            auditoria.registrarEvento(acao, "ANAMNESE", a.getId(), resumo);
        }
    }

    /**
     * Imagem de pergunta para o aluno: só se aparece numa versão que ele responde ou respondeu (anamnese, atualização
     * enviada ou a atualização vigente). Senão, 404, como se não existisse.
     */
    @Transactional(readOnly = true)
    public QuestionarioImagemService.Imagem imagemDoAluno(UsuarioAutenticado eu, UUID imagemId) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        List<UUID> ids = new ArrayList<>(anamneses.versoesDoAluno(alunoId));
        atualizacoes.findByAlunoIdOrderByDataAtualizacaoDesc(alunoId).stream().map(Atualizacao::getQuestionarioVersaoId)
                .filter(Objects::nonNull).forEach(ids::add);
        ids.addAll(vigentesDaAtualizacao(alunoId));
        boolean citada = !ids.isEmpty() && versoes.conteudosDe(ids).stream()
                .anyMatch(c -> QuestionarioImagemService.citadas(c).contains(imagemId));
        if (!citada) {
            throw new NaoEncontradoException("Imagem não encontrada.");
        }
        return imagens.ler(imagemId);
    }

    // ---------------------------------------------------------------- privacidade

    /** Exportação do titular: respostas e situação; fotos só como metadados. */
    @Transactional(readOnly = true)
    public List<AnamneseExportada> exportar(UUID alunoId) {
        List<Anamnese> todas = anamneses.findByAlunoIdOrderByAtribuidaEmDesc(alunoId);
        List<UUID> ids = todas.stream().map(Anamnese::getId).toList();
        var fotosPorAnamnese = fotos.metadadosDeAnamneses(ids);
        var alteracoes = perfil.porAnamnese(ids);
        return todas.stream().map(a -> new AnamneseExportada(a.getId(), a.getSituacao().name(), a.getQuestionarioVersaoId(),
                json.readTree(a.getRespostas()), a.getAtribuidaEm(), a.getEnviadaEm(), a.getRevisadaEm(), a.getDispensadaEm(),
                a.getDispensaMotivo(), fotosPorAnamnese.getOrDefault(a.getId(), List.of()),
                alteracoes.getOrDefault(a.getId(), List.of()).stream().map(p -> new AnamneseDtos.AlteracaoExportada(
                        p.getDestino().name(), p.getPerguntaId(), json.readTree(p.getValor()), p.getSituacao().name(),
                        p.isAutomatica(), p.getCriadaEm(), p.getResolvidaEm())).toList())).toList();
    }

    /**
     * Anonimização do aluno (na transação dela): respostas, motivo e as alterações do cadastro propostas (valores dele)
     * saem; as fotos saem pelo {@code FotoService}.
     */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void anonimizarDoAluno(UUID alunoId) {
        perfil.anonimizarDoAluno(alunoId);
        anamneses.findByAlunoIdOrderByAtribuidaEmDesc(alunoId).forEach(Anamnese::limparDadosPessoais);
        anamneses.flush();
    }

    // ---------------------------------------------------------------- apoio

    /** As versões que o aluno responde agora: a de cada item vivo da pasta vigente (o semanal e o mensal) ou, sem pasta, a dele. */
    private List<UUID> vigentesDaAtualizacao(UUID alunoId) {
        var aluno = alunos.findById(alunoId).orElse(null);
        if (aluno == null) {
            return List.of();
        }
        var pasta = pastaVigente.de(alunoId).orElse(null);
        List<UUID> dosItens = new ArrayList<>();
        if (pasta != null) {
            itensDeAtualizacao.vivosDaPasta(pasta.getId()).forEach(i -> dosItens.add(i.getQuestionarioId()));
        }
        if (dosItens.isEmpty()) {
            dosItens.add(null);
        }
        List<UUID> versoesVigentes = new ArrayList<>();
        for (UUID doItem : dosItens) {
            try {
                versoesVigentes.add(resolver.vigente(doItem, aluno.getQuestionarioId()).versaoId());
            } catch (NaoEncontradoException semPadrao) {
                // Consultoria sem questionário de atualização publicado: nada a somar.
            }
        }
        return versoesVigentes;
    }

    private void ligarFotos(JsonNode modelo, JsonNode respostas, UUID alunoId, UUID anamneseId) {
        if (!fotos.ligadas()) {
            return;
        }
        for (var secao : modelo.path("secoes")) {
            for (var p : secao.path("perguntas")) {
                if (!"FOTOS".equals(p.path("tipo").asString())) {
                    continue;
                }
                String perguntaId = p.path("id").asString();
                List<UUID> ids = respostas.path(perguntaId).valueStream().map(n -> UUID.fromString(n.asString())).toList();
                if (!ids.isEmpty()) {
                    fotos.ligarNaAnamnese(alunoId, anamneseId, perguntaId, ids);
                }
            }
        }
    }

    private Anamnese buscar(UUID id) {
        return anamneses.findById(id).orElseThrow(() -> new NaoEncontradoException("Anamnese não encontrada."));
    }

    private Anamnese buscarParaAlterar(UUID id) {
        return anamneses.buscarParaAlterar(id).orElseThrow(() -> new NaoEncontradoException("Anamnese não encontrada."));
    }

    private void exigirAluno(UUID alunoId) {
        if (alunos.findById(alunoId).isEmpty()) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
    }

    private static void exigirMesmaVersao(Anamnese a, Long versao) {
        if (versao == null || !versao.equals(a.getVersao())) {
            throw new ConflictException("Outra pessoa alterou esta anamnese. Recarregue.", "CONFLITO_EDICAO");
        }
    }

    private static ConflictException pendente() {
        return new ConflictException("O aluno já tem uma anamnese pendente. Dispense-a antes de enviar outra.",
                "ANAMNESE_PENDENTE");
    }

    private AnamneseDetalhe detalhe(Anamnese a) {
        return detalhe(a, alunos.findById(a.getAlunoId()).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado.")));
    }

    private AnamneseDetalhe detalhe(Anamnese a, Aluno aluno) {
        var v = resolver.fixa(a.getQuestionarioVersaoId());
        return new AnamneseDetalhe(a.getId(), aluno.getId(), aluno.getNome(), a.getSituacao().name(), v.versaoId(), v.numero(),
                v.nome(), json.readTree(v.conteudo()), json.readTree(a.getRespostas()), a.getAtribuidaEm(),
                nome(a.getAtribuidaPor(), aluno), a.getEnviadaEm(), a.getRevisadaEm(), nome(a.getRevisadaPor(), aluno),
                a.getDispensadaEm(), nome(a.getDispensadaPor(), aluno), a.getDispensaMotivo(), a.getVersao(),
                perfil.daAnamnese(a.getId()).stream().map(p -> new AnamneseDtos.AlteracaoDoCadastro(p.getId(),
                        p.getDestino().name(), p.getPerguntaId(), json.readTree(p.getValor()), perfil.valorAtual(p),
                        p.getSituacao().name(), p.isAutomatica(), p.getCriadaEm(), p.getResolvidaEm(),
                        nome(p.getResolvidaPor(), aluno))).toList());
    }

    /** Nome de quem agiu, só se for da mesma consultoria (o usuário é global). */
    private String nome(UUID usuarioId, Aluno aluno) {
        return usuarioId == null ? null : usuarios.findById(usuarioId)
                .filter(u -> u.getConsultoriaId().equals(aluno.getConsultoriaId())).map(Usuario::getNome).orElse(null);
    }
}
