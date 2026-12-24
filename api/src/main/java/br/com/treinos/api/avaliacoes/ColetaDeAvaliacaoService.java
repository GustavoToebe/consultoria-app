package br.com.treinos.api.avaliacoes;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.anamneses.AnamneseDtos.DispensarRequest;
import br.com.treinos.api.anamneses.AnamneseService;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.avaliacoes.ColetaDeAvaliacao.Situacao;
import br.com.treinos.api.avaliacoes.ColetaDtos.Coleta;
import br.com.treinos.api.avaliacoes.ColetaDtos.Configuracao;
import br.com.treinos.api.avaliacoes.ColetaDtos.EnvioRequest;
import br.com.treinos.api.avaliacoes.ColetaDtos.IncorporarRequest;
import br.com.treinos.api.avaliacoes.ColetaDtos.Link;
import br.com.treinos.api.avaliacoes.ColetaDtos.PedidoRequest;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.fotos.FotosDaAvaliacaoService;
import br.com.treinos.api.fotos.VistaDaFoto;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Blocos do formulário e coleta de avaliação (4A): a equipe pede, o aluno informa (logado ou pelo convite externo), a equipe
 * revisa e só então os valores viram uma avaliação com origem ALUNO. Nada é calculado nem interpretado. Medidas, observação e
 * foto nunca vão a log nem à auditoria.
 */
@Service
public class ColetaDeAvaliacaoService {

    static final String CODIGO_INVALIDA = "COLETA_INVALIDA";
    static final Duration VALIDADE_DO_CONVITE = Duration.ofDays(7);
    private static final List<Situacao> ABERTAS = List.of(Situacao.PEDIDA, Situacao.ENVIADA);
    private static final List<String> MEDIDAS_PADRAO = Medidas.CAMPOS.subList(0, 10);
    private static final List<VistaDaFoto> VISTAS_PADRAO =
            List.of(VistaDaFoto.FRENTE, VistaDaFoto.COSTAS, VistaDaFoto.LADO_DIREITO, VistaDaFoto.LADO_ESQUERDO);

    private final ColetaDeAvaliacaoRepository coletas;
    private final ConfiguracaoDaAvaliacaoRepository configuracoes;
    private final AvaliacaoFisicaRepository avaliacoes;
    private final AlunoRepository alunos;
    private final FotosDaAvaliacaoService fotos;
    private final AnamneseService anamneses;
    private final Auditoria auditoria;
    private final String appUrl;

    public ColetaDeAvaliacaoService(ColetaDeAvaliacaoRepository coletas, ConfiguracaoDaAvaliacaoRepository configuracoes,
                                    AvaliacaoFisicaRepository avaliacoes, AlunoRepository alunos, FotosDaAvaliacaoService fotos,
                                    AnamneseService anamneses, Auditoria auditoria, @Value("${treinos.app-url}") String appUrl) {
        this.coletas = coletas;
        this.configuracoes = configuracoes;
        this.avaliacoes = avaliacoes;
        this.alunos = alunos;
        this.fotos = fotos;
        this.anamneses = anamneses;
        this.auditoria = auditoria;
        this.appUrl = appUrl.endsWith("/") ? appUrl.substring(0, appUrl.length() - 1) : appUrl;
    }

    // ---- Blocos do formulário ----

    @Transactional(readOnly = true)
    public Configuracao configuracao() {
        return configuracoes.findAll().stream().findFirst()
                .map(c -> new Configuracao(c.medidas(), c.vistas(), c.getUnidade(), c.getVideoUrl(), c.getInstrucoes(),
                        c.getVersao(), fotos.ligadas()))
                .orElseGet(() -> new Configuracao(MEDIDAS_PADRAO, VISTAS_PADRAO, Unidade.CM, null, null, null, fotos.ligadas()));
    }

    @Transactional
    public Configuracao configurar(Configuracao r) {
        var erros = Blocos.erros();
        var valida = Blocos.validar(r.medidas(), r.vistas(), r.unidade(), r.instrucoes(), r.videoUrl(), false, erros);
        recusar(erros);
        ConfiguracaoDaAvaliacao c = configuracoes.findAll().stream().findFirst().orElse(null);
        if (c != null && !c.getVersao().equals(r.versao())) {
            throw conflito();
        }
        if (c == null) {
            c = ConfiguracaoDaAvaliacao.nova();
        }
        c.alterar(valida);
        configuracoes.saveAndFlush(c);
        auditoria.registrarEvento("AVALIACAO_CONFIGURACAO_ALTERADA", "AVALIACAO_FISICA", c.getId(),
                "Alterou os blocos do formulário de avaliação.");
        return configuracao();
    }

    // ---- Equipe ----

    @Transactional(readOnly = true)
    public List<Coleta> listar(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId), () -> new NaoEncontradoException("Aluno não encontrado."));
        var fotosDoAluno = fotos.doAluno(alunoId);
        // Foto de coleta ainda PEDIDA é só do aluno: a equipe vê depois do envio.
        return coletas.findByAlunoIdOrderByCriadoEmDesc(alunoId).stream().limit(20)
                .map(c -> resposta(c, c.getSituacao() == Situacao.PEDIDA ? List.of() : fotosDoAluno)).toList();
    }

    /** Os bytes para a equipe: foto de coleta não enviada responde o mesmo 404 da inexistente. */
    @Transactional(readOnly = true)
    public byte[] lerFotoDaEquipe(UUID alunoId, UUID fotoId) {
        return fotos.ler(alunoId, fotoId, f -> f.avaliacaoId() != null
                || coletas.findById(f.coletaId()).filter(c -> c.getSituacao() != Situacao.PEDIDA).isPresent());
    }

    /** Uma aberta por aluno. Com {@code questionarioId}, o questionário segue pelo fluxo da anamnese (mesmas permissões e link). */
    @Transactional
    public Coleta pedir(UUID alunoId, PedidoRequest r, UUID usuarioId) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        var erros = Blocos.erros();
        var valida = Blocos.validar(r.medidas(), r.vistas(), r.unidade(), r.instrucoes(), r.videoUrl(), true, erros);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        LocalDate disponivelEm = r.disponivelEm() == null ? hoje : r.disponivelEm();
        if (disponivelEm.isBefore(hoje) || disponivelEm.isAfter(hoje.plusYears(1))) {
            erros.add(new ApiError.FieldError("disponivelEm", "Escolha hoje ou uma data em até um ano."));
        }
        // A anamnese sai na hora; num pedido programado ela chegaria antes do dia.
        if (r.questionarioId() != null && disponivelEm.isAfter(hoje)) {
            erros.add(new ApiError.FieldError("questionarioId",
                    "O questionário só vai junto em um pedido para hoje. Numa data futura, envie-o no dia."));
        }
        recusar(erros);
        if (coletas.findByAlunoIdAndSituacaoIn(alunoId, ABERTAS).isPresent()) {
            throw new ConflictException("Este aluno já tem uma coleta aberta. Revise ou cancele antes de pedir outra.",
                    "COLETA_ABERTA");
        }
        UUID anamneseId = null;
        if (r.questionarioId() != null) {
            AcessoAtual.exigir("ANAMNESE_ALTERAR");
            anamneseId = anamneses.atribuir(alunoId, r.questionarioId(), usuarioId).id();
        }
        ColetaDeAvaliacao c = coletas.saveAndFlush(new ColetaDeAvaliacao(alunoId, valida, disponivelEm, anamneseId, usuarioId));
        auditar("COLETA_DE_AVALIACAO_PEDIDA", c, "Pediu uma nova coleta de avaliação.");
        return resposta(c, List.of());
    }

    /** Convite externo de um envio só, com validade; o anterior deixa de valer. */
    @Transactional
    public Link gerarLink(UUID id) {
        ColetaDeAvaliacao c = buscarParaAlterar(id);
        exigirSituacao(c, Situacao.PEDIDA);
        Aluno aluno = alunos.findById(c.getAlunoId()).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        if (confirmacaoDe(aluno) == null) {
            throw new ConflictException("Cadastre a data de nascimento ou o e-mail do aluno para gerar o convite.",
                    "COLETA_SEM_CONFIRMACAO");
        }
        if (c.getDisponivelEm().isAfter(LocalDate.now(Fuso.BRASILIA))) {
            throw new ConflictException("Esta reavaliação está programada. O convite sai a partir da data marcada.",
                    "COLETA_PROGRAMADA");
        }
        String codigo = OpaqueTokenGenerator.gerar();
        Instant expiraEm = Instant.now().plus(VALIDADE_DO_CONVITE);
        c.convidar(OpaqueTokenGenerator.hash(codigo), expiraEm);
        coletas.flush();
        auditar("COLETA_DE_AVALIACAO_LINK_GERADO", c, "Gerou um convite de coleta de avaliação.");
        return new Link(appUrl + "/coleta-de-avaliacao#codigo=" + codigo, expiraEm);
    }

    static ColetaDtos.Confirmacao confirmacaoDe(Aluno aluno) {
        if (aluno.getDataNascimento() != null) {
            return ColetaDtos.Confirmacao.DATA_DE_NASCIMENTO;
        }
        return aluno.getEmail() == null || aluno.getEmail().isBlank() ? null : ColetaDtos.Confirmacao.EMAIL;
    }

    @Transactional
    public Coleta cancelar(UUID id, Long versao, UUID usuarioId) {
        return encerrar(id, versao, usuarioId, Situacao.PEDIDA, Situacao.CANCELADA,
                "COLETA_DE_AVALIACAO_CANCELADA", "Cancelou uma coleta de avaliação.");
    }

    @Transactional
    public Coleta recusarEnvio(UUID id, Long versao, UUID usuarioId) {
        return encerrar(id, versao, usuarioId, Situacao.ENVIADA, Situacao.RECUSADA,
                "COLETA_DE_AVALIACAO_RECUSADA", "Recusou o que o aluno informou na coleta.");
    }

    private Coleta encerrar(UUID id, Long versao, UUID usuarioId, Situacao de, Situacao para, String acao, String resumo) {
        ColetaDeAvaliacao c = buscarParaAlterar(id);
        conferirVersao(c, versao);
        exigirSituacao(c, de);
        fotos.apagarDaColeta(id);
        c.resolver(para, null, usuarioId);
        if (para == Situacao.CANCELADA) {
            dispensarQuestionario(c.getAnamneseId(), usuarioId);
        }
        coletas.flush();
        auditar(acao, c, resumo);
        return resposta(c, List.of());
    }

    /** O questionário que o pedido cancelado atribuiu sai junto, se o aluno ainda não respondeu. */
    private void dispensarQuestionario(UUID anamneseId, UUID usuarioId) {
        if (anamneseId == null) {
            return;
        }
        var anamnese = anamneses.detalhe(anamneseId);
        if ("PENDENTE".equals(anamnese.situacao())) {
            anamneses.dispensar(anamneseId, new DispensarRequest("Pedido de coleta de avaliação cancelado.", anamnese.versao()), usuarioId);
        }
    }

    /** Revisão aceita: vira uma avaliação com origem ALUNO, separada da medida pelo profissional na mesma data. */
    @Transactional
    public Coleta incorporar(UUID id, IncorporarRequest r, UUID usuarioId) {
        ColetaDeAvaliacao c = buscarParaAlterar(id);
        conferirVersao(c, r.versao());
        exigirSituacao(c, Situacao.ENVIADA);
        Aluno aluno = alunos.findById(c.getAlunoId()).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        LocalDate data = r.data() == null ? c.getData() : r.data();
        var erros = Blocos.erros();
        problemasDaData(data, erros);
        if (erros.isEmpty() && avaliacoes.existsByAlunoIdAndDataAndOrigem(c.getAlunoId(), data, Origem.ALUNO)) {
            erros.add(new ApiError.FieldError("data", "Já existe uma avaliação informada pelo aluno nesta data."));
        }
        recusar(erros);
        AvaliacaoFisica a = new AvaliacaoFisica(c.getAlunoId(), Origem.ALUNO, usuarioId);
        a.preencher(data, c.valores(), c.getUnidade(), null, c.getObservacao(), usuarioId);
        avaliacoes.saveAndFlush(a);
        fotos.incorporar(id, a.getId());
        c.resolver(Situacao.INCORPORADA, a.getId(), usuarioId);
        coletas.flush();
        auditar("COLETA_DE_AVALIACAO_INCORPORADA", c, "Incorporou ao histórico o que o aluno informou.");
        return resposta(c, fotos.doAluno(c.getAlunoId()));
    }

    // ---- Aluno (logado ou pelo convite) ----

    /** A coleta que o aluno vê agora: aberta e já disponível; senão, nulo. */
    @Transactional(readOnly = true)
    public Coleta doAluno(UUID alunoId) {
        return coletas.findByAlunoIdAndSituacaoIn(alunoId, ABERTAS)
                .filter(c -> !c.getDisponivelEm().isAfter(LocalDate.now(Fuso.BRASILIA)))
                .map(c -> resposta(c, fotos.doAluno(alunoId))).orElse(null);
    }

    /** A coleta do aluno que ainda aceita resposta (trava a linha); de outro aluno: 404; já respondida ou fechada: 409. */
    private ColetaDeAvaliacao exigirRespondivel(UUID alunoId, UUID id) {
        ColetaDeAvaliacao c = coletas.buscarParaAlterar(id)
                .filter(x -> x.getAlunoId().equals(alunoId) && !x.getDisponivelEm().isAfter(LocalDate.now(Fuso.BRASILIA)))
                .orElseThrow(() -> new NaoEncontradoException("Coleta não encontrada."));
        exigirSituacao(c, Situacao.PEDIDA);
        return c;
    }

    /** Sem transação própria: o envio ao bucket fica fora dela ({@code FotosDaAvaliacaoService}). */
    public UUID adicionarFoto(UUID alunoId, UUID id, VistaDaFoto vista, byte[] arquivo) {
        return fotos.adicionar(alunoId, vista, arquivo, () -> {
            ColetaDeAvaliacao c = exigirRespondivel(alunoId, id);
            if (!c.vistas().contains(vista)) {
                throw new ValidacaoException("Esta foto não foi pedida.", CODIGO_INVALIDA,
                        List.of(new ApiError.FieldError("vista", "Esta foto não foi pedida.")));
            }
            return FotosDaAvaliacaoService.Destino.coleta(id);
        });
    }

    @Transactional
    public void removerFoto(UUID alunoId, UUID id, UUID fotoId) {
        exigirRespondivel(alunoId, id);
        fotos.remover(alunoId, fotoId, f -> id.equals(f.coletaId()));
    }

    /** Só o que foi pedido entra; ao menos uma medida, ou uma foto quando só fotos foram pedidas. */
    @Transactional
    public void enviar(UUID alunoId, UUID id, EnvioRequest r) {
        ColetaDeAvaliacao c = exigirRespondivel(alunoId, id);
        var erros = Blocos.erros();
        problemasDaData(r.data(), erros);
        Medidas medidas = r.medidas() == null ? Medidas.VAZIAS : r.medidas();
        List<String> pedidas = c.medidas();
        medidas.porCampo().forEach((campo, v) -> {
            if (v != null && !pedidas.contains(campo)) {
                erros.add(new ApiError.FieldError("medidas." + campo, "Esta medida não foi pedida."));
            }
        });
        boolean alguma = ValidacaoDaAvaliacao.problemasDasMedidas(medidas, c.getUnidade(), erros);
        if (!alguma && !pedidas.isEmpty()) {
            erros.add(new ApiError.FieldError("medidas", "Preencha ao menos uma medida."));
        }
        if (pedidas.isEmpty() && fotos.doAluno(alunoId).stream().noneMatch(f -> id.equals(f.coletaId()))) {
            erros.add(new ApiError.FieldError("fotos", "Envie ao menos uma foto."));
        }
        String observacao = ValidacaoDaAvaliacao.limpa(r.observacao());
        if (observacao != null && observacao.length() > ValidacaoDaAvaliacao.OBSERVACAO_MAXIMA) {
            erros.add(new ApiError.FieldError("observacao",
                    "Use no máximo " + ValidacaoDaAvaliacao.OBSERVACAO_MAXIMA + " caracteres."));
        }
        recusar(erros);
        c.responder(r.data(), ValidacaoDaAvaliacao.arredondadas(medidas), observacao);
        coletas.flush();
        auditar("COLETA_DE_AVALIACAO_ENVIADA", c, "Enviou a coleta de avaliação.");
    }

    // ---- Exportação (LGPD) ----

    @Transactional(readOnly = true)
    public List<Coleta> exportar(UUID alunoId) {
        var fotosDoAluno = fotos.doAluno(alunoId);
        return coletas.findByAlunoIdOrderByCriadoEmDesc(alunoId).stream().map(c -> resposta(c, fotosDoAluno)).toList();
    }

    Coleta resposta(ColetaDeAvaliacao c, List<FotosDaAvaliacaoService.Referencia> fotosDoAluno) {
        return new Coleta(c.getId(), c.getSituacao(), c.medidas(), c.vistas(), c.getUnidade(), c.getInstrucoes(), c.getVideoUrl(),
                c.getDisponivelEm(), c.getAnamneseId(), c.getData(), c.valores(), c.getObservacao(),
                fotosDoAluno.stream().filter(f -> c.getId().equals(f.coletaId())).map(AvaliacaoFisicaDtos.Foto::de).toList(),
                c.getCodigoExpiraEm(), c.getCriadoEm(), c.getEnviadoEm(), c.getAvaliacaoId(), c.getVersao(), fotos.ligadas());
    }

    private void auditar(String acao, ColetaDeAvaliacao c, String resumo) {
        auditoria.registrarEvento(acao, "AVALIACAO_FISICA", c.getId(), resumo);
    }

    private ColetaDeAvaliacao buscarParaAlterar(UUID id) {
        return coletas.buscarParaAlterar(id).orElseThrow(() -> new NaoEncontradoException("Coleta não encontrada."));
    }

    private static void problemasDaData(LocalDate data, List<ApiError.FieldError> erros) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        if (data == null) {
            erros.add(new ApiError.FieldError("data", "Informe a data em que você mediu."));
        } else if (!FaixaDeData.REGISTRO.aceita(data, hoje)) {
            erros.add(new ApiError.FieldError("data", FaixaDeData.REGISTRO.mensagem("Data", hoje)));
        }
    }

    private static void recusar(List<ApiError.FieldError> erros) {
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os dados da coleta.", CODIGO_INVALIDA, erros);
        }
    }

    private static void exigirSituacao(ColetaDeAvaliacao c, Situacao esperada) {
        if (c.getSituacao() != esperada) {
            throw new ConflictException("Esta coleta mudou de situação. Recarregue para ver a atual.", "COLETA_JA_RESOLVIDA");
        }
    }

    private static void conferirVersao(ColetaDeAvaliacao c, Long versao) {
        if (versao == null || !versao.equals(c.getVersao())) {
            throw conflito();
        }
    }

    private static ConflictException conflito() {
        return new ConflictException("Outra pessoa ou aba alterou isto. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
    }
}
