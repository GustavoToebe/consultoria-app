package br.com.treinos.api.comunidade;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.comunidade.CampeonatoTentativa.Motivo;
import br.com.treinos.api.comunidade.CampeonatoTentativa.Situacao;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.EnvioDeTentativaRequest;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.FilaDeValidacao;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.RecusarTentativaRequest;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.TentativaParaValidar;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.TentativaResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ValidarTentativaRequest;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.fotos.SessaoMidiaDtos.LinkDoVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.VideoIniciado;
import br.com.treinos.api.fotos.SessaoMidiaException;
import br.com.treinos.api.fotos.VideoCurto;
import br.com.treinos.api.cuidados.CuidadoSaude;
import br.com.treinos.api.cuidados.CuidadoSaudeRepository;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Tentativas dos campeonatos de marca (docs/planos/campeonatos.md): envio do vídeo (o mesmo do treino, {@link VideoCurto}), fila de
 * validação e leitura temporária. Toda escrita trava a linha do campeonato, então envio, decisão e encerramento ficam em série: dois
 * envios juntos não passam do limite e dois treinadores não decidem a mesma tentativa. Falar com o bucket fica fora da transação.
 * Carga, repetições, motivo, observação e id de vídeo nunca vão a log nem auditoria.
 */
@Service
public class TentativasService {

    static final int OBSERVACAO_MAXIMA = 300;
    static final Duration ENVIO_ABANDONADO = Duration.ofHours(1);
    private static final String ENTIDADE = "CAMPEONATO_TENTATIVA";

    private final ForaDaComunidade fora;
    private final ComunidadeDesafioRepository desafios;
    private final ComunidadeDesafioParticipanteRepository participantes;
    private final CampeonatoTentativaRepository tentativas;
    private final CampeonatoMedalhaRepository medalhas;
    private final AlunoRepository alunos;
    private final CuidadoSaudeRepository cuidados;
    private final VideoCurto video;
    private final AlunosDoEscopo escopo;
    private final Auditoria auditoria;
    private final TransactionTemplate escrita;
    private final TransactionTemplate leitura;

    public TentativasService(ComunidadeDesafioRepository desafios, ComunidadeDesafioParticipanteRepository participantes,
                             CampeonatoTentativaRepository tentativas, CampeonatoMedalhaRepository medalhas, AlunoRepository alunos,
                             CuidadoSaudeRepository cuidados, VideoCurto video, AlunosDoEscopo escopo, Auditoria auditoria,
                             PlatformTransactionManager gerenteDeTransacao, ForaDaComunidade fora) {
        this.fora = fora;
        this.desafios = desafios;
        this.participantes = participantes;
        this.tentativas = tentativas;
        this.medalhas = medalhas;
        this.alunos = alunos;
        this.cuidados = cuidados;
        this.video = video;
        this.escopo = escopo;
        this.auditoria = auditoria;
        this.escrita = new TransactionTemplate(gerenteDeTransacao);
        this.leitura = new TransactionTemplate(gerenteDeTransacao);
        this.leitura.setReadOnly(true);
    }

    /** O objeto do bucket de uma tentativa; a consultoria vem sempre da linha. */
    private record Objeto(UUID consultoriaId, UUID videoId, int tamanho) {
        static Objeto de(CampeonatoTentativa t) {
            return new Objeto(t.getConsultoriaId(), t.getVideoId(), t.getTamanho());
        }
    }

    // ---- aluno (sempre o da sessão) ----

    /**
     * Reserva a tentativa ({@code ENVIANDO}) e devolve o PUT pré-assinado. Repetir com o mesmo id enquanto o vídeo não foi confirmado
     * pede outra URL; um envio pela metade com outro id é descartado (só o último conta).
     */
    public VideoIniciado iniciar(UUID desafioId, UUID tentativaId, UsuarioAutenticado eu, EnvioDeTentativaRequest r) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        video.exigirEnvio(r.video());
        conferirValores(r.cargaKg(), r.repeticoes());
        Objeto objeto;
        try {
            objeto = escrita.execute(s -> reservar(alunoId, desafioId, tentativaId, r));
        } catch (DataIntegrityViolationException idDeOutraConsultoria) {
            // O id é a chave primária de todas as consultorias: o de outra, invisível pelo @TenantId, bate aqui.
            throw tentativaNaoEncontrada();
        }
        return video.iniciar(objeto.consultoriaId(), objeto.videoId(), r.video());
    }

    private Objeto reservar(UUID alunoId, UUID desafioId, UUID tentativaId, EnvioDeTentativaRequest r) {
        Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        ComunidadeDesafio d = desafios.travar(desafioId).filter(x -> DesafiosService.visivel(x, aluno))
                .orElseThrow(() -> new NaoEncontradoException("Campeonato não encontrado."));
        if (!d.ehMarca()) {
            throw new ConflictException("Este campeonato não recebe vídeo.", "DESAFIO_SITUACAO");
        }
        DesafiosService.exigirMaioridade(aluno);
        if (participantes.findByDesafioIdAndAlunoId(desafioId, alunoId).isEmpty()) {
            throw new ConflictException("Inscreva-se no campeonato antes de enviar.", "CAMPEONATO_SEM_INSCRICAO");
        }
        if (!abertos(d, Instant.now())) {
            throw enviosFechados();
        }
        conferirCarga(d, r.cargaKg());
        CampeonatoTentativa t = tentativas.findById(tentativaId).orElse(null);
        if (t != null) {
            if (!t.getAlunoId().equals(alunoId) || !t.getDesafioId().equals(desafioId)) {
                throw tentativaNaoEncontrada();
            }
            if (t.getSituacao() != Situacao.ENVIANDO) {
                throw new ConflictException("Esta tentativa já foi enviada.", "TENTATIVA_JA_ENVIADA");
            }
            t.declarar(r.cargaKg(), r.repeticoes(), r.video());
            return Objeto.de(t);
        }
        List<CampeonatoTentativa> minhas = tentativas.findByDesafioIdAndAlunoIdOrderByCriadaEmAsc(desafioId, alunoId);
        List<CampeonatoTentativa> pelaMetade = minhas.stream().filter(x -> x.getSituacao() == Situacao.ENVIANDO).toList();
        apagar(pelaMetade);
        if (minhas.size() - pelaMetade.size() >= d.getTentativasMaximas()) {
            throw new ConflictException("Você já usou todas as tentativas deste campeonato.", "CAMPEONATO_SEM_TENTATIVAS");
        }
        CampeonatoTentativa nova = new CampeonatoTentativa(tentativaId, desafioId, alunoId);
        nova.declarar(r.cargaKg(), r.repeticoes(), r.video());
        nova = tentativas.saveAndFlush(nova);
        return new Objeto(d.getConsultoriaId(), nova.getVideoId(), nova.getTamanho());
    }

    /**
     * Confere o vídeo no bucket e põe a tentativa na fila. O prazo vale pela hora em que este pedido chegou. Repetir depois devolve o
     * mesmo, sem duplicar.
     */
    public TentativaResponse confirmar(UUID desafioId, UUID tentativaId, UsuarioAutenticado eu) {
        Instant chegada = Instant.now();
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        record Alvo(Objeto objeto, boolean aberto, TentativaResponse pronta) {}
        Alvo alvo = leitura.execute(s -> {
            CampeonatoTentativa t = minha(desafioId, tentativaId, alunoId);
            return t.getSituacao() != Situacao.ENVIANDO ? new Alvo(null, true, resposta(t))
                    : new Alvo(Objeto.de(t), abertos(desafios.findById(desafioId).orElseThrow(), chegada), null);
        });
        if (alvo.pronta() != null) {
            return alvo.pronta();
        }
        if (!alvo.aberto()) {
            descartar(desafioId, tentativaId);
            throw enviosFechados();
        }
        try {
            video.conferir(alvo.objeto().consultoriaId(), alvo.objeto().videoId(), alvo.objeto().tamanho());
        } catch (SessaoMidiaException recusado) {
            descartar(desafioId, tentativaId);
            throw recusado;
        }
        return escrita.execute(s -> {
            ComunidadeDesafio d = desafios.travar(desafioId).orElseThrow(TentativasService::tentativaNaoEncontrada);
            CampeonatoTentativa t = minha(desafioId, tentativaId, alunoId);
            if (t.getSituacao() == Situacao.ENVIANDO) {
                if (!abertos(d, chegada)) {
                    // Cancelado enquanto o vídeo era conferido: o envio fica pela metade e a limpeza o leva.
                    throw enviosFechados();
                }
                t.enviar(chegada);
            }
            return resposta(t);
        });
    }

    /** Apaga o que ainda não foi decidido; o vídeo vai para a fila de remoção. Repetir é inofensivo. */
    @Transactional
    public void apagar(UUID desafioId, UUID tentativaId, UsuarioAutenticado eu) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        if (desafios.travar(desafioId).isEmpty()) {
            throw new NaoEncontradoException("Campeonato não encontrado.");
        }
        tentativas.findById(tentativaId).filter(t -> t.getAlunoId().equals(alunoId) && t.getDesafioId().equals(desafioId))
                .ifPresent(t -> {
                    if (t.decidida()) {
                        throw jaDecidida();
                    }
                    apagar(List.of(t));
                });
    }

    /** "Mostrar meu vídeo aos participantes": desligado por padrão e reversível, mesmo depois do resultado. */
    @Transactional
    public void mostrarVideo(UUID desafioId, UsuarioAutenticado eu, Boolean mostrar) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        ComunidadeDesafioParticipante p = participantes.findByDesafioIdAndAlunoId(desafioId, alunoId)
                .orElseThrow(() -> new NaoEncontradoException("Campeonato não encontrado."));
        if (mostrar == null) {
            throw new ValidacaoException("Confira a tentativa.", "TENTATIVA_INVALIDA",
                    List.of(new ApiError.FieldError("mostrar", "Informe se o vídeo aparece aos participantes.")));
        }
        p.mostrarVideo(mostrar);
    }

    /**
     * Endereço temporário do vídeo, para o dono ou, com "mostrar" ligado e o placar visível, para outro participante (só o vídeo da
     * marca que está no placar). Qualquer recusa é o mesmo 404.
     */
    public LinkDoVideo link(UUID desafioId, UUID tentativaId, UsuarioAutenticado eu) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        Objeto objeto = leitura.execute(s -> {
            CampeonatoTentativa t = tentativas.findById(tentativaId)
                    .filter(x -> x.getDesafioId().equals(desafioId) && x.getVideoId() != null && x.getSituacao() != Situacao.ENVIANDO)
                    .orElseThrow(TentativasService::videoNaoEncontrado);
            if (!t.getAlunoId().equals(alunoId) && !colegaPodeVer(t, alunoId)) {
                throw videoNaoEncontrado();
            }
            return Objeto.de(t);
        });
        return video.link(objeto.consultoriaId(), objeto.videoId());
    }

    private boolean colegaPodeVer(CampeonatoTentativa t, UUID quemPede) {
        ComunidadeDesafio d = desafios.findById(t.getDesafioId()).orElseThrow();
        Aluno eu = alunos.findById(quemPede).orElseThrow(TentativasService::videoNaoEncontrado);
        boolean placarVisivel = d.getCanceladoEm() == null && (!d.isPlacarEscondido() || d.getEncerradoEm() != null);
        if (!DesafiosService.visivel(d, eu) || !placarVisivel
                || participantes.findByDesafioIdAndAlunoId(d.getId(), quemPede).isEmpty()) {
            return false;
        }
        ComunidadeDesafioParticipante dono = participantes.findByDesafioIdAndAlunoId(d.getId(), t.getAlunoId()).orElse(null);
        Aluno colega = alunos.findById(t.getAlunoId()).orElse(null);
        if (dono == null || !dono.isMostrarVideo() || colega == null || fora.fora(colega)) {
            return false;
        }
        if (d.getEncerradoEm() != null) {
            return t.getId().equals(dono.getMarcaTentativaId());
        }
        return DesafiosService.elegivel(d, colega) && RegrasDoCampeonato.melhor(d.getCriterio(),
                        tentativas.findByDesafioIdAndAlunoIdOrderByCriadaEmAsc(d.getId(), t.getAlunoId()).stream()
                                .filter(x -> x.getSituacao() == Situacao.VALIDADA).map(CampeonatoTentativa::marca).toList())
                .filter(m -> m.tentativaId().equals(t.getId())).isPresent();
    }

    // ---- equipe ----

    /** A fila "Para validar": as tentativas que aguardam, da mais antiga para a mais nova (o membro travado, só as dos seus). */
    // shortcut: a fila vem inteira, com as anteriores de cada aluno; paginar se passar de algumas dezenas pendentes.
    @Transactional(readOnly = true)
    public FilaDeValidacao fila() {
        List<CampeonatoTentativa> pendentes = tentativas.fila();
        Set<UUID> alcancaveis = escopo.alcancaveis(pendentes.stream().map(CampeonatoTentativa::getAlunoId).toList());
        List<CampeonatoTentativa> minhas = pendentes.stream().filter(t -> alcancaveis.contains(t.getAlunoId())).toList();
        if (minhas.isEmpty()) {
            return new FilaDeValidacao(0, List.of());
        }
        List<UUID> campeonatos = minhas.stream().map(CampeonatoTentativa::getDesafioId).distinct().toList();
        Map<UUID, ComunidadeDesafio> porId = desafios.findAllById(campeonatos).stream()
                .collect(Collectors.toMap(ComunidadeDesafio::getId, Function.identity()));
        Map<UUID, Aluno> quem = alunos.findAllById(alcancaveis).stream()
                .collect(Collectors.toMap(Aluno::getId, Function.identity()));
        List<CampeonatoTentativa> todas = tentativas.findByDesafioIdInOrderByCriadaEmAsc(campeonatos);
        // Nulo = quem pede não lê dado sensível: o aviso nem sai na resposta.
        Set<UUID> comLesao = !AcessoAtual.pode("ALUNO_SENSIVEL_LER") ? null
                : cuidados.alunosCom(alcancaveis, CuidadoSaude.Situacao.CONFIRMADO,
                        List.of(CuidadoSaude.Tipo.LESAO, CuidadoSaude.Tipo.DOR));
        List<TentativaParaValidar> itens = minhas.stream().map(t -> {
            ComunidadeDesafio d = porId.get(t.getDesafioId());
            List<TentativaResponse> anteriores = todas.stream()
                    .filter(x -> x.getDesafioId().equals(t.getDesafioId()) && x.getAlunoId().equals(t.getAlunoId())
                            && !x.getId().equals(t.getId()) && x.getSituacao() != Situacao.ENVIANDO)
                    .map(TentativasService::resposta).toList();
            return new TentativaParaValidar(t.getId(), d.getId(), d.getTitulo(), d.getDescricao(), d.getExercicioNome(),
                    d.getCriterio().name(), d.getCargaDefinidaKg(), t.getAlunoId(), quem.get(t.getAlunoId()).getNome(), t.getCargaKg(),
                    t.getRepeticoes(), t.getEnviadaEm(), comLesao == null ? null : comLesao.contains(t.getAlunoId()), anteriores);
        }).toList();
        return new FilaDeValidacao(itens.size(), itens);
    }

    public LinkDoVideo linkDaEquipe(UUID tentativaId) {
        Objeto objeto = leitura.execute(s -> Objeto.de(tentativas.findById(tentativaId)
                .filter(t -> t.getVideoId() != null && t.getSituacao() != Situacao.ENVIANDO)
                .orElseThrow(TentativasService::videoNaoEncontrado)));
        return video.link(objeto.consultoriaId(), objeto.videoId());
    }

    /** Valida como veio ou corrigida (o enviado fica guardado) e devolve a fila, para abrir a próxima. */
    @Transactional
    public FilaDeValidacao validar(UUID tentativaId, UsuarioAutenticado eu, ValidarTentativaRequest r) {
        CampeonatoTentativa t = aDecidir(tentativaId);
        ComunidadeDesafio d = desafios.findById(t.getDesafioId()).orElseThrow();
        BigDecimal carga = r.cargaKg() == null ? t.getCargaKg() : r.cargaKg();
        int repeticoes = r.repeticoes() == null ? t.getRepeticoes() : r.repeticoes();
        conferirValores(carga, repeticoes);
        conferirCarga(d, carga);
        boolean corrigida = carga.compareTo(t.getCargaKg()) != 0 || repeticoes != t.getRepeticoes();
        t.validar(eu.usuarioId(), carga, repeticoes);
        auditoria.registrarEvento(corrigida ? "CAMPEONATO_TENTATIVA_CORRIGIDA" : "CAMPEONATO_TENTATIVA_VALIDADA", ENTIDADE, tentativaId,
                corrigida ? "Corrigiu e validou uma tentativa de campeonato." : "Validou uma tentativa de campeonato.");
        return fila();
    }

    /** Recusa com motivo da lista; o vídeo sai do armazenamento pela fila de remoção. */
    @Transactional
    public FilaDeValidacao recusar(UUID tentativaId, UsuarioAutenticado eu, RecusarTentativaRequest r) {
        CampeonatoTentativa t = aDecidir(tentativaId);
        Motivo motivo = null;
        for (Motivo m : Motivo.values()) {
            if (m.name().equals(r.motivo())) {
                motivo = m;
            }
        }
        String observacao = r.observacao() == null ? "" : r.observacao().strip();
        List<ApiError.FieldError> erros = new ArrayList<>();
        if (motivo == null) {
            erros.add(new ApiError.FieldError("motivo", "Escolha o motivo da lista."));
        }
        if (observacao.length() > OBSERVACAO_MAXIMA) {
            erros.add(new ApiError.FieldError("observacao", "Use até " + OBSERVACAO_MAXIMA + " caracteres."));
        }
        if (!erros.isEmpty()) {
            throw invalida(erros);
        }
        video.remover(t.getConsultoriaId(), t.getVideoId(), t.getCriadaEm());
        t.recusar(eu.usuarioId(), motivo, observacao.isEmpty() ? null : observacao);
        auditoria.registrarEvento("CAMPEONATO_TENTATIVA_RECUSADA", ENTIDADE, tentativaId, "Recusou uma tentativa de campeonato.");
        return fila();
    }

    /**
     * Trava o campeonato antes de carregar a tentativa (que assim vem fresca): o segundo treinador a chegar vê a decisão do primeiro e
     * recebe 409, sem trocá-la.
     */
    private CampeonatoTentativa aDecidir(UUID tentativaId) {
        UUID desafioId = tentativas.desafioDaTentativa(tentativaId).orElseThrow(TentativasService::tentativaNaoEncontrada);
        ComunidadeDesafio d = desafios.travar(desafioId).orElseThrow(TentativasService::tentativaNaoEncontrada);
        CampeonatoTentativa t = tentativas.findById(tentativaId).filter(x -> x.getSituacao() != Situacao.ENVIANDO)
                .orElseThrow(TentativasService::tentativaNaoEncontrada);
        if (t.decidida()) {
            throw jaDecidida();
        }
        if (d.getCanceladoEm() != null || d.getEncerradoEm() != null) {
            throw new ConflictException("Este campeonato não recebe mais decisões.", "DESAFIO_SITUACAO");
        }
        return t;
    }

    // ---- chamados dentro da transação de quem pede ----

    /** Sair do campeonato ({@code alunoId}) ou encerrar ({@code alunoId} nulo: só os envios pela metade). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void descartarPendentes(UUID desafioId, UUID alunoId) {
        apagar(tentativas.findByDesafioIdInOrderByCriadaEmAsc(List.of(desafioId)).stream()
                .filter(t -> alunoId == null ? t.getSituacao() == Situacao.ENVIANDO : t.getAlunoId().equals(alunoId) && !t.decidida())
                .toList());
    }

    /** Excluir o grupo leva os campeonatos dele em cascata: os vídeos entram na fila antes. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoPod(UUID podId) {
        List<UUID> ids = desafios.findByPodId(podId).stream().map(ComunidadeDesafio::getId).toList();
        ids.forEach(desafios::travar);
        apagar(tentativas.findByDesafioIdInOrderByCriadaEmAsc(ids));
    }

    /** Anonimização e "Excluir minha conta": tentativas, vídeos e medalhas saem. A marca congelada no placar vira "Membro". */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        apagar(tentativas.findByAlunoIdOrderByCriadaEmAsc(alunoId).stream()
                .filter(t -> consultoriaId.equals(t.getConsultoriaId())).toList());
        medalhas.deleteAll(medalhas.findByAlunoIdOrderByDataDescTituloAsc(alunoId));
        participantes.findByAlunoIdOrderByAderiuEmDesc(alunoId).forEach(p -> p.mostrarVideo(false));
    }

    /** Envio começado e não confirmado há mais de 1 h: a linha sai e o objeto, se chegou, vai para a fila. */
    public int limparAbandonados(Instant agora) {
        Instant limite = agora.minus(ENVIO_ABANDONADO);
        int total = 0;
        for (UUID desafioId : leitura.execute(s -> tentativas.campeonatosComEnvioAbandonado(limite))) {
            total += escrita.execute(s -> {
                // Lida só depois da trava: quem pediu outra URL ou confirmou nesse meio tempo fica.
                desafios.travar(desafioId);
                List<CampeonatoTentativa> velhos = tentativas.findByDesafioIdInOrderByCriadaEmAsc(List.of(desafioId)).stream()
                        .filter(t -> t.getSituacao() == Situacao.ENVIANDO && t.getCriadaEm().isBefore(limite)).toList();
                apagar(velhos);
                return velhos.size();
            });
        }
        return total;
    }

    // ---- apoio ----

    private void apagar(List<CampeonatoTentativa> lista) {
        lista.forEach(t -> video.remover(t.getConsultoriaId(), t.getVideoId(), t.getCriadaEm()));
        tentativas.deleteAll(lista);
        // Antes do resto da transação: o INSERT do envio novo e a cascata do banco não podem vir na frente.
        tentativas.flush();
    }

    private void descartar(UUID desafioId, UUID tentativaId) {
        escrita.executeWithoutResult(s -> {
            desafios.travar(desafioId);
            tentativas.findById(tentativaId).filter(t -> t.getSituacao() == Situacao.ENVIANDO).ifPresent(t -> apagar(List.of(t)));
        });
    }

    private CampeonatoTentativa minha(UUID desafioId, UUID tentativaId, UUID alunoId) {
        return tentativas.findById(tentativaId).filter(t -> t.getAlunoId().equals(alunoId) && t.getDesafioId().equals(desafioId))
                .orElseThrow(TentativasService::tentativaNaoEncontrada);
    }

    private static boolean abertos(ComunidadeDesafio d, Instant agora) {
        return d.getPublicadoEm() != null && d.getCanceladoEm() == null && d.getEncerradoEm() == null
                && RegrasDoCampeonato.aceitaEnvio(agora, d.getInicio(), d.getFim());
    }

    private static void conferirValores(BigDecimal carga, Integer repeticoes) {
        List<ApiError.FieldError> erros = new ArrayList<>();
        if (!RegrasDoCampeonato.cargaValida(carga)) {
            erros.add(new ApiError.FieldError("cargaKg", "Informe a carga em kg, de 0 a 999,99."));
        }
        if (repeticoes == null || repeticoes < 1 || repeticoes > RegrasDoCampeonato.REPETICOES_MAXIMO) {
            erros.add(new ApiError.FieldError("repeticoes", "Informe as repetições, de 1 a 999."));
        }
        if (!erros.isEmpty()) {
            throw invalida(erros);
        }
    }

    private static void conferirCarga(ComunidadeDesafio d, BigDecimal carga) {
        if (!RegrasDoCampeonato.atendeACarga(d.getCriterio(), d.getCargaDefinidaKg(), carga)) {
            throw invalida(List.of(new ApiError.FieldError("cargaKg", "A carga fica abaixo do que o campeonato pede.")));
        }
    }

    static TentativaResponse resposta(CampeonatoTentativa t) {
        return new TentativaResponse(t.getId(), t.getSituacao().name(), t.getCargaKg(), t.getRepeticoes(), t.getCargaValidadaKg(),
                t.getRepeticoesValidadas(), t.getMotivo() == null ? null : t.getMotivo().name(), t.getObservacao(), t.getEnviadaEm(),
                t.getDecididaEm(), t.getVideoId() != null && t.getSituacao() != Situacao.ENVIANDO);
    }

    private static ValidacaoException invalida(List<ApiError.FieldError> erros) {
        return new ValidacaoException("Confira a tentativa.", "TENTATIVA_INVALIDA", erros);
    }

    private static ConflictException enviosFechados() {
        return new ConflictException("Os envios deste campeonato não estão abertos.", "CAMPEONATO_ENVIOS_FECHADOS");
    }

    private static ConflictException jaDecidida() {
        return new ConflictException("Esta tentativa já foi decidida. A decisão não muda.", "TENTATIVA_JA_DECIDIDA");
    }

    private static NaoEncontradoException tentativaNaoEncontrada() {
        return new NaoEncontradoException("Tentativa não encontrada.");
    }

    private static NaoEncontradoException videoNaoEncontrado() {
        return new NaoEncontradoException("Vídeo não encontrado.");
    }
}
