package br.com.treinos.api.fotos;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.fotos.ArmazenamentoDeFotos.LinkAssinado;
import br.com.treinos.api.fotos.SessaoMidiaDtos.LinkDoVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.MidiaCriada;
import br.com.treinos.api.fotos.SessaoMidiaDtos.MidiaLinha;
import br.com.treinos.api.fotos.SessaoMidiaDtos.MidiasResponse;
import br.com.treinos.api.fotos.SessaoMidiaDtos.PedidoDeVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.VideoIniciado;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluida;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.NaoEncontradoException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.OptionalLong;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Fotos e vídeo que o aluno anexa a um treino concluído (V199, D6; dado sensível, LGPD). A foto passa pelo multipart e pelo
 * {@link JpegSemMetadados}, como as demais; o vídeo vai direto ao bucket por URL pré-assinada (a API limita o corpo a 1 MiB) e
 * só vira {@code OK} depois de o servidor conferir o objeto (tamanho e assinatura {@code ftyp}). Gravar, conferir e apagar no
 * bucket é HTTP e fica sempre FORA das transações do banco: a transação só reserva a linha ou enfileira a remoção em
 * {@code foto_remocao}. A consultoria do objeto vem sempre da linha do aluno ou da mídia, nunca do cliente.
 * Nada daqui vai a log, auditoria nem mensagem de erro: nem id de mídia, nem a chave do objeto, nem o arquivo.
 */
@Service
public class SessaoMidiaService {

    /** Fotos por treino concluído. */
    public static final int FOTOS_POR_SESSAO = 4;
    /** Vídeo por treino concluído. */
    public static final int VIDEOS_POR_SESSAO = 1;
    public static final int VIDEO_BYTES_MAXIMO = 25 * 1024 * 1024;
    public static final int VIDEO_SEGUNDOS_MAXIMO = 30;
    static final Set<String> TIPOS_DE_VIDEO = Set.of("video/mp4", "video/quicktime");
    // shortcut: o servidor confere o objeto (tamanho e ftyp) só no confirmar; enquanto a URL vale, dá para regravar outro conteúdo
    // do mesmo tamanho depois do OK. A janela curta limita isso; trocar por cópia para uma chave final no confirmar se virar abuso.
    static final Duration VALIDADE_DO_ENVIO = Duration.ofMinutes(5);
    static final Duration VALIDADE_DA_LEITURA = Duration.ofMinutes(5);
    private static final Duration JANELA_DO_DIA = Duration.ofHours(24);
    private static final int BYTES_DA_ASSINATURA = 12;
    static final int APAGADOS_NA_HORA = 20;
    private static final Logger LOG = LoggerFactory.getLogger(SessaoMidiaService.class);

    private final SessaoMidiaRepository midias;
    private final FotoRemocaoRepositorio remocoes;
    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final FotosProperties fotos;
    private final SessaoMidiaProperties limites;
    private final AlunoRepository alunos;
    private final SessaoConcluidaRepository sessoes;
    private final TransactionTemplate escrita;
    private final TransactionTemplate leitura;
    /** Transação nova: dentro do {@code afterCommit} a do chamador já terminou e não aceita mais escrita. */
    private final TransactionTemplate naFilaDepoisDoCommit;

    public SessaoMidiaService(SessaoMidiaRepository midias, FotoRemocaoRepositorio remocoes,
                              ObjectProvider<ArmazenamentoDeFotos> armazenamento, FotosProperties fotos,
                              SessaoMidiaProperties limites, AlunoRepository alunos, SessaoConcluidaRepository sessoes,
                              PlatformTransactionManager gerenteDeTransacao) {
        this.midias = midias;
        this.remocoes = remocoes;
        this.armazenamento = armazenamento;
        this.fotos = fotos;
        this.limites = limites;
        this.alunos = alunos;
        this.sessoes = sessoes;
        this.escrita = new TransactionTemplate(gerenteDeTransacao);
        this.leitura = new TransactionTemplate(gerenteDeTransacao);
        this.leitura.setReadOnly(true);
        this.naFilaDepoisDoCommit = new TransactionTemplate(gerenteDeTransacao);
        this.naFilaDepoisDoCommit.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /** Onde gravar, o que responder e se ainda falta gravar no bucket (a repetição de uma foto já pronta não grava de novo). */
    private record Reserva(UUID consultoriaId, String chave, MidiaCriada corpo, boolean gravar) { }

    /** O vídeo que o servidor vai conferir no bucket. */
    private record Alvo(UUID consultoriaId, String chave, int tamanho, MidiaLinha corpo, boolean pronto) { }

    // ---- foto ----

    /**
     * Recebe a foto do treino, tira todo metadado e guarda no bucket. Idempotente pelo {@code midiaId}: repetir com a mesma sessão
     * devolve a mesma resposta (e completa a gravação se a primeira tentativa parou no meio). Id de outro aluno ou de outra sessão = 404.
     */
    public MidiaCriada subirFoto(UsuarioAutenticado eu, UUID sessaoId, UUID midiaId, byte[] recebido) {
        ArmazenamentoDeFotos bucket = exigirLigadas();
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        byte[] jpeg = FotoService.limpar(recebido);
        Reserva reserva = reservar(() -> reservarFoto(alunoId, sessaoId, midiaId, jpeg.length));
        if (!reserva.gravar()) {
            return reserva.corpo();
        }
        try {
            bucket.gravar(reserva.chave(), jpeg);
        } catch (RuntimeException falha) {
            // Pode ter gravado pela metade: tira a linha e manda apagar o objeto, que a remoção repete até dar certo.
            descartar(reserva.consultoriaId(), midiaId);
            throw FotoException.falhaNoArmazenamento();
        }
        escrita.executeWithoutResult(s -> midias.findById(midiaId).ifPresent(SessaoMidia::ficarOk));
        return reserva.corpo();
    }

    private Reserva reservarFoto(UUID alunoId, UUID sessaoId, UUID midiaId, int tamanho) {
        // Trava o aluno: duas mídias ao mesmo tempo não passam juntas dos limites. A consultoria do objeto vem desta linha do banco.
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        sessaoDoAluno(alunoId, sessaoId, true);
        SessaoMidia existente = midias.findById(midiaId).orElse(null);
        if (existente != null) {
            exigirDaSessao(existente, alunoId, sessaoId);
            if (!SessaoMidia.FOTO.equals(existente.getTipo())) {
                throw SessaoMidiaException.emUso();
            }
            MidiaCriada corpo = criadaDe(existente);
            if (existente.estaOk()) {
                return new Reserva(aluno.getConsultoriaId(), existente.getObjetoChave(), corpo, false);
            }
            existente.atualizarTamanho(tamanho);
            return new Reserva(aluno.getConsultoriaId(), existente.getObjetoChave(), corpo, true);
        }
        exigirIdLivre(midiaId);
        List<SessaoMidia> daSessao = midias.findBySessaoConcluidaIdOrderByOrdemAscCriadoEmAsc(sessaoId);
        if (daSessao.stream().filter(m -> SessaoMidia.FOTO.equals(m.getTipo())).count() >= FOTOS_POR_SESSAO) {
            throw SessaoMidiaException.limiteDeFotos();
        }
        exigirDentroDoLimiteDoDia(alunoId);
        String chave = ChaveDeFoto.deTreino(aluno.getConsultoriaId(), midiaId, "jpg");
        SessaoMidia nova = midias.saveAndFlush(new SessaoMidia(midiaId, alunoId, sessaoId, SessaoMidia.FOTO,
                proximaOrdem(daSessao), tamanho, "image/jpeg", null, chave, Instant.now()));
        return new Reserva(aluno.getConsultoriaId(), chave, criadaDe(nova), true);
    }

    // ---- vídeo ----

    /**
     * Valida o vídeo declarado, reserva a linha {@code PENDENTE} e devolve o PUT pré-assinado (tipo e tamanho assinados, 5 min).
     * Repetir com o mesmo id e a mesma sessão pede outra URL. Um vídeo pendente de outro id é descartado: só o último conta.
     */
    public VideoIniciado iniciarVideo(UsuarioAutenticado eu, UUID sessaoId, UUID midiaId, PedidoDeVideo pedido) {
        ArmazenamentoDeFotos bucket = exigirLigadas();
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        if (pedido.tamanho() < 1 || pedido.tamanho() > VIDEO_BYTES_MAXIMO || pedido.duracaoSegundos() < 1
                || pedido.duracaoSegundos() > VIDEO_SEGUNDOS_MAXIMO || !TIPOS_DE_VIDEO.contains(pedido.contentType())) {
            throw SessaoMidiaException.videoForaDosLimites();
        }
        int tamanho = pedido.tamanho().intValue();
        short duracao = pedido.duracaoSegundos().shortValue();
        Reserva reserva = reservar(() -> reservarVideo(alunoId, sessaoId, midiaId, tamanho, pedido.contentType(), duracao));
        try {
            LinkAssinado link = bucket.urlParaGravar(reserva.chave(), pedido.contentType(), tamanho, VALIDADE_DO_ENVIO);
            return new VideoIniciado(link.url(), link.cabecalhos(), link.expiraEm());
        } catch (RuntimeException falha) {
            // A linha fica pendente: o cliente pede de novo ou a manutenção a limpa em 1 h.
            throw FotoException.falhaNoArmazenamento();
        }
    }

    private Reserva reservarVideo(UUID alunoId, UUID sessaoId, UUID midiaId, int tamanho, String contentType, short duracao) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        sessaoDoAluno(alunoId, sessaoId, true);
        SessaoMidia existente = midias.findById(midiaId).orElse(null);
        if (existente != null) {
            exigirDaSessao(existente, alunoId, sessaoId);
            if (!SessaoMidia.VIDEO.equals(existente.getTipo()) || existente.estaOk()) {
                throw SessaoMidiaException.emUso();
            }
            existente.redeclarar(tamanho, contentType, duracao);
            return new Reserva(aluno.getConsultoriaId(), existente.getObjetoChave(), null, true);
        }
        // Antes de descartar o pendente antigo: o id recusado não mexe em nada.
        exigirIdLivre(midiaId);
        List<SessaoMidia> daSessao = midias.findBySessaoConcluidaIdOrderByOrdemAscCriadoEmAsc(sessaoId);
        List<SessaoMidia> restantes = new java.util.ArrayList<>();
        for (SessaoMidia m : daSessao) {
            if (SessaoMidia.VIDEO.equals(m.getTipo()) && !m.estaOk()) {
                // O aparelho desistiu daquele envio e começou outro: o pendente antigo sai e o objeto vai para a fila.
                midias.delete(m);
                remocoes.enfileirar(List.of(new ObjetoDeFoto(aluno.getConsultoriaId(), m.getId())));
            } else {
                restantes.add(m);
            }
        }
        if (restantes.stream().anyMatch(m -> SessaoMidia.VIDEO.equals(m.getTipo()))) {
            throw SessaoMidiaException.limiteDeVideo();
        }
        exigirDentroDoLimiteDoDia(alunoId);
        String chave = ChaveDeFoto.deTreino(aluno.getConsultoriaId(), midiaId, "mp4");
        midias.saveAndFlush(new SessaoMidia(midiaId, alunoId, sessaoId, SessaoMidia.VIDEO, proximaOrdem(restantes), tamanho,
                contentType, duracao, chave, Instant.now()));
        return new Reserva(aluno.getConsultoriaId(), chave, null, true);
    }

    /**
     * Confere o objeto no bucket (existe, tem o tamanho declarado e começa com a assinatura {@code ftyp} de mp4/mov) e só então
     * marca {@code OK}. Objeto ausente ou de outro tamanho = 409 {@code MIDIA_NAO_ENVIADA}; sem {@code ftyp} = 422
     * {@code MIDIA_INVALIDA}; nos dois a linha pendente sai e o objeto vai para a fila de remoção. Repetir depois de {@code OK} devolve o mesmo.
     */
    public MidiaLinha confirmarVideo(UsuarioAutenticado eu, UUID sessaoId, UUID midiaId) {
        ArmazenamentoDeFotos bucket = exigirLigadas();
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        Alvo alvo = leitura.execute(s -> {
            sessaoDoAluno(alunoId, sessaoId, true);
            SessaoMidia m = midias.findById(midiaId).filter(x -> x.ehDaSessao(alunoId, sessaoId)
                    && SessaoMidia.VIDEO.equals(x.getTipo())).orElseThrow(SessaoMidiaService::midiaNaoEncontrada);
            return new Alvo(m.getConsultoriaId(), m.getObjetoChave(), m.getTamanho(), linhaDe(m), m.estaOk());
        });
        if (alvo.pronto()) {
            return alvo.corpo();
        }
        OptionalLong noBucket;
        byte[] inicio;
        try {
            noBucket = bucket.tamanhoDoObjeto(alvo.chave());
            inicio = noBucket.isPresent() && noBucket.getAsLong() == alvo.tamanho()
                    ? bucket.lerInicio(alvo.chave(), BYTES_DA_ASSINATURA) : new byte[0];
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArmazenamento();
        }
        if (noBucket.isEmpty() || noBucket.getAsLong() != alvo.tamanho()) {
            descartar(alvo.consultoriaId(), midiaId);
            throw SessaoMidiaException.naoEnviada();
        }
        if (!temAssinaturaFtyp(inicio)) {
            descartar(alvo.consultoriaId(), midiaId);
            throw SessaoMidiaException.arquivoDeVideoInvalido();
        }
        return escrita.execute(s -> {
            SessaoMidia m = midias.findById(midiaId).orElseThrow(SessaoMidiaService::midiaNaoEncontrada);
            m.ficarOk();
            return linhaDe(m);
        });
    }

    /** Em mp4 e mov o tipo do primeiro "box" ({@code ftyp}) fica nos bytes 4 a 7. */
    static boolean temAssinaturaFtyp(byte[] inicio) {
        return inicio.length >= 8 && inicio[4] == 'f' && inicio[5] == 't' && inicio[6] == 'y' && inicio[7] == 'p';
    }

    // ---- leitura ----

    /** Mídias prontas ({@code OK}) do treino do próprio aluno. */
    public MidiasResponse listarDoAluno(UsuarioAutenticado eu, UUID sessaoId) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        return leitura.execute(s -> listar(alunoId, sessaoId));
    }

    /** O treinador lê pelo aluno do caminho; aluno ou treino de outra consultoria = 404. A permissão é conferida na rota. */
    public MidiasResponse listarDoTreinador(UUID alunoId, UUID sessaoId) {
        return leitura.execute(s -> {
            exigirAluno(alunoId);
            return listar(alunoId, sessaoId);
        });
    }

    /** Bytes da foto pronta. Vídeo não sai por aqui (404): só pelo link. */
    public byte[] arquivoDoAluno(UsuarioAutenticado eu, UUID sessaoId, UUID midiaId) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        return lerFoto(leitura.execute(s -> chaveDa(alunoId, sessaoId, midiaId, SessaoMidia.FOTO)));
    }

    public byte[] arquivoDoTreinador(UUID alunoId, UUID sessaoId, UUID midiaId) {
        return lerFoto(leitura.execute(s -> {
            exigirAluno(alunoId);
            return chaveDa(alunoId, sessaoId, midiaId, SessaoMidia.FOTO);
        }));
    }

    /** Leitura curta (5 min) do vídeo pronto. Foto não tem link (404). */
    public LinkDoVideo linkDoAluno(UsuarioAutenticado eu, UUID sessaoId, UUID midiaId) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        return linkDoVideo(leitura.execute(s -> chaveDa(alunoId, sessaoId, midiaId, SessaoMidia.VIDEO)));
    }

    public LinkDoVideo linkDoTreinador(UUID alunoId, UUID sessaoId, UUID midiaId) {
        return linkDoVideo(leitura.execute(s -> {
            exigirAluno(alunoId);
            return chaveDa(alunoId, sessaoId, midiaId, SessaoMidia.VIDEO);
        }));
    }

    private MidiasResponse listar(UUID alunoId, UUID sessaoId) {
        sessaoDoAluno(alunoId, sessaoId, false);
        return new MidiasResponse(midias.findBySessaoConcluidaIdAndSituacaoOrderByOrdemAscCriadoEmAsc(sessaoId, SessaoMidia.OK)
                .stream().map(SessaoMidiaService::linhaDe).toList());
    }

    private String chaveDa(UUID alunoId, UUID sessaoId, UUID midiaId, String tipo) {
        sessaoDoAluno(alunoId, sessaoId, false);
        return midias.findById(midiaId).filter(m -> m.ehDaSessao(alunoId, sessaoId) && m.estaOk() && tipo.equals(m.getTipo()))
                .orElseThrow(SessaoMidiaService::midiaNaoEncontrada).getObjetoChave();
    }

    private byte[] lerFoto(String chave) {
        return exigirLigadas().ler(chave);
    }

    private LinkDoVideo linkDoVideo(String chave) {
        ArmazenamentoDeFotos bucket = exigirLigadas();
        try {
            LinkAssinado link = bucket.urlParaLer(chave, VALIDADE_DA_LEITURA);
            return new LinkDoVideo(link.url(), link.expiraEm());
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArmazenamento();
        }
    }

    // ---- remoção ----

    /**
     * Apaga a mídia do próprio aluno e manda o objeto para a fila de remoção. Idempotente: o que não existe (ou não é dele) responde
     * igual e não mexe em nada.
     */
    public void apagar(UsuarioAutenticado eu, UUID sessaoId, UUID midiaId) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        escrita.executeWithoutResult(s -> midias.findById(midiaId).filter(m -> m.ehDaSessao(alunoId, sessaoId)).ifPresent(m -> {
            midias.delete(m);
            remocoes.enfileirar(List.of(new ObjetoDeFoto(m.getConsultoriaId(), m.getId())));
        }));
    }

    /**
     * Limpeza do aluno (anonimização ou exclusão da conta): todas as mídias dele saem do banco e os objetos vão para a fila
     * ({@code foto_remocao}); depois do commit o servidor já tenta apagá-los no bucket (até 20 na hora) e, se o armazenamento falhar, o
     * que sobrar fica na fila e o {@link FotosManutencao#esvaziarFila} repete. A falha nunca chega a quem chamou.
     * Tem de rodar ANTES de o aluno ser apagado (o cascade do banco levaria as linhas sem enfileirar os objetos), na transação de quem
     * chama e sob a consultoria dele.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarTodasDoAluno(UUID consultoriaId, UUID alunoId) {
        // Duas travas: o @TenantId da sessão e o filtro explícito pela consultoria pedida (id de outra consultoria não apaga nada).
        List<SessaoMidia> doAluno = midias.findByAlunoId(alunoId).stream()
                .filter(m -> consultoriaId.equals(m.getConsultoriaId())).toList();
        midias.deleteAll(doAluno);
        midias.flush();
        List<ObjetoDeFoto> objetos = doAluno.stream().map(m -> new ObjetoDeFoto(m.getConsultoriaId(), m.getId())).toList();
        remocoes.enfileirar(objetos);
        if (!objetos.isEmpty()) {
            // Só depois do commit (rollback não apaga objeto), fora da transação do chamador, e nunca derruba a operação dele.
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    apagarAgora(objetos);
                }
            });
        }
    }

    /**
     * Tenta já apagar no bucket os objetos que a transação enfileirou. O que falhar (ou passar de {@link #APAGADOS_NA_HORA}) continua
     * em {@code foto_remocao} e a fila ({@link FotosManutencao#esvaziarFila}) repete com espera crescente até conseguir.
     */
    private void apagarAgora(List<ObjetoDeFoto> objetos) {
        ArmazenamentoDeFotos bucket = fotos.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            return;
        }
        // shortcut: no máximo 20 objetos na hora para não alongar a chamada de quem anonimiza; o resto fica para a fila.
        for (ObjetoDeFoto objeto : objetos.stream().limit(APAGADOS_NA_HORA).toList()) {
            try {
                ChaveDeFoto.deTreinoTodas(objeto.consultoriaId(), objeto.fotoId()).forEach(bucket::apagar);
                naFilaDepoisDoCommit.executeWithoutResult(s -> remocoes.concluir(objeto));
            } catch (RuntimeException falha) {
                LOG.warn("Remoção imediata de mídia do treino falhou ({}); a fila tenta de novo.", falha.getClass().getSimpleName());
            }
        }
    }

    /** Quantas mídias prontas o treino tem (a lista de sessões do app mostra só esse número). */
    @Transactional(readOnly = true)
    public int contarOk(UUID sessaoConcluidaId) {
        return (int) midias.countBySessaoConcluidaIdAndSituacao(sessaoConcluidaId, SessaoMidia.OK);
    }

    // ---- apoio ----

    private Reserva reservar(Supplier<Reserva> reserva) {
        try {
            return escrita.execute(s -> reserva.get());
        } catch (DataIntegrityViolationException idDeOutraConsultoria) {
            // O id é a chave primária de todas as consultorias: o id de outra, invisível pelo @TenantId, bate aqui. Responde como inexistente.
            throw midiaNaoEncontrada();
        }
    }

    /** Tira a linha que ainda não ficou pronta e manda apagar o objeto. Repetir é inofensivo. */
    private void descartar(UUID consultoriaId, UUID midiaId) {
        escrita.executeWithoutResult(s -> {
            midias.findById(midiaId).filter(m -> !m.estaOk()).ifPresent(midias::delete);
            remocoes.enfileirar(List.of(new ObjetoDeFoto(consultoriaId, midiaId)));
        });
    }

    /**
     * O id novo (escolhido pelo aparelho) não pode ser o de uma foto de atualização ou de anamnese, de nenhuma consultoria: a fila de
     * remoção só guarda o id e, ao descartar a mídia, apagaria também {@code fotos/<id>.jpg}. Responde como o id de outra consultoria
     * (404), sem dizer por quê. O caminho inverso não existe: o id da foto de atualização é sempre gerado pelo servidor.
     */
    private void exigirIdLivre(UUID midiaId) {
        if (remocoes.ehIdDeFotoDeAtualizacao(midiaId)) {
            throw midiaNaoEncontrada();
        }
    }

    private void exigirDentroDoLimiteDoDia(UUID alunoId) {
        // shortcut: só conta o que ainda existe (apagar remove a linha, sem coluna removida_em); subir e apagar em volta não bate no teto
        // diário, só no de 4 por treino. Trocar por soft-delete se virar abuso.
        if (midias.countByAlunoIdAndCriadoEmAfter(alunoId, Instant.now().minus(JANELA_DO_DIA)) >= limites.porDia()) {
            throw SessaoMidiaException.limiteDoDia();
        }
    }

    private static short proximaOrdem(List<SessaoMidia> existentes) {
        return (short) (existentes.stream().mapToInt(SessaoMidia::getOrdem).max().orElse(-1) + 1);
    }

    /** O treino é do aluno e foi aceito; para anexar, também precisa estar concluído (não reaberto). Senão, 404. */
    private SessaoConcluida sessaoDoAluno(UUID alunoId, UUID sessaoId, boolean exigirConcluida) {
        return sessoes.findById(sessaoId)
                .filter(s -> s.getAlunoId().equals(alunoId) && "ACEITO".equals(s.getSituacao()) && (!exigirConcluida || s.isConcluida()))
                .orElseThrow(() -> new NaoEncontradoException("Treino concluído não encontrado."));
    }

    private void exigirAluno(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId), () -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private static void exigirDaSessao(SessaoMidia m, UUID alunoId, UUID sessaoId) {
        if (!m.ehDaSessao(alunoId, sessaoId)) {
            throw midiaNaoEncontrada();
        }
    }

    private static NaoEncontradoException midiaNaoEncontrada() {
        return new NaoEncontradoException("Mídia não encontrada.");
    }

    private ArmazenamentoDeFotos exigirLigadas() {
        ArmazenamentoDeFotos bucket = fotos.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            throw FotoException.indisponivel();
        }
        return bucket;
    }

    private static MidiaCriada criadaDe(SessaoMidia m) {
        return new MidiaCriada(m.getId(), m.getTipo(), m.getOrdem(), m.getTamanho());
    }

    private static MidiaLinha linhaDe(SessaoMidia m) {
        return new MidiaLinha(m.getId(), m.getTipo(), m.getOrdem(), m.getTamanho(),
                m.getDuracaoSegundos() == null ? null : m.getDuracaoSegundos().intValue());
    }
}
