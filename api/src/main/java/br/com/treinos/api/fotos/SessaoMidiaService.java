package br.com.treinos.api.fotos;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.execucao.AlunoAppService;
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
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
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
    private static final Duration JANELA_DO_DIA = Duration.ofHours(24);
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
    }

    /** Onde gravar, o que responder e se ainda falta gravar no bucket (a repetição de uma foto já pronta não grava de novo). */
    private record Reserva(UUID consultoriaId, String chave, MidiaCriada corpo, boolean gravar) { }

    /** O vídeo que o servidor vai conferir no bucket. */
    private record Alvo(UUID consultoriaId, String chave, int tamanho, MidiaLinha corpo, boolean pronto, boolean apagado) { }

    // ---- foto ----

    /**
     * Recebe a foto do treino, tira todo metadado e guarda no bucket. Idempotente pelo {@code midiaId}: repetir com a mesma sessão
     * devolve a mesma resposta (e completa a gravação se a primeira tentativa parou no meio). Id de outro aluno ou de outra sessão = 404.
     * Id que o aluno já apagou: a mesma resposta de sucesso, sem gravar nada (a fila do aparelho fecha o item). Se a linha sumir enquanto
     * os bytes sobem (outro envio do mesmo id falhou), responde falha no armazenamento e a fila tenta de novo.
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
            descartar(reserva.consultoriaId(), alunoId, midiaId);
            throw FotoException.falhaNoArmazenamento();
        }
        // Nulo = a linha sumiu.
        Boolean apagada = escrita.execute(s -> {
            travarAluno(alunoId);
            return midias.findById(midiaId).map(m -> {
                m.ficarOk();
                return m.foiApagada();
            }).orElse(null);
        });
        // Apagada ou descartada enquanto os bytes subiam: o objeto acabou de ser gravado e sai de novo.
        if (apagada == null || apagada) {
            tirarDoBucket(reserva.consultoriaId(), midiaId);
        }
        if (apagada == null) {
            throw FotoException.falhaNoArmazenamento();
        }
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
            if (existente.estaOk() || existente.foiApagada()) {
                return new Reserva(aluno.getConsultoriaId(), existente.getObjetoChave(), corpo, false);
            }
            existente.atualizarTamanho(tamanho);
            return new Reserva(aluno.getConsultoriaId(), existente.getObjetoChave(), corpo, true);
        }
        exigirIdLivre(midiaId);
        List<SessaoMidia> daSessao = naoApagadas(sessaoId);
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
     * Id que o aluno já apagou = 409 {@code MIDIA_EM_USO}, sem URL: a fila do aparelho segue para o {@code confirmar} e fecha o item.
     */
    public VideoIniciado iniciarVideo(UsuarioAutenticado eu, UUID sessaoId, UUID midiaId, PedidoDeVideo pedido) {
        ArmazenamentoDeFotos bucket = exigirLigadas();
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        VideoCurto.exigirDentroDosLimites(pedido);
        int tamanho = pedido.tamanho().intValue();
        short duracao = pedido.duracaoSegundos().shortValue();
        Reserva reserva = reservar(() -> reservarVideo(alunoId, sessaoId, midiaId, tamanho, pedido.contentType(), duracao));
        // Se a assinatura falhar, a linha fica pendente: o cliente pede de novo ou a manutenção a limpa em 1 h.
        return VideoCurto.urlDeEnvio(bucket, reserva.chave(), pedido.contentType(), tamanho);
    }

    private Reserva reservarVideo(UUID alunoId, UUID sessaoId, UUID midiaId, int tamanho, String contentType, short duracao) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        sessaoDoAluno(alunoId, sessaoId, true);
        SessaoMidia existente = midias.findById(midiaId).orElse(null);
        if (existente != null) {
            exigirDaSessao(existente, alunoId, sessaoId);
            if (!SessaoMidia.VIDEO.equals(existente.getTipo()) || existente.estaOk() || existente.foiApagada()) {
                throw SessaoMidiaException.emUso();
            }
            existente.redeclarar(tamanho, contentType, duracao);
            return new Reserva(aluno.getConsultoriaId(), existente.getObjetoChave(), null, true);
        }
        // Antes de descartar o pendente antigo: o id recusado não mexe em nada.
        exigirIdLivre(midiaId);
        List<SessaoMidia> daSessao = naoApagadas(sessaoId);
        List<SessaoMidia> restantes = new ArrayList<>();
        for (SessaoMidia m : daSessao) {
            if (SessaoMidia.VIDEO.equals(m.getTipo()) && !m.estaOk()) {
                // O aparelho desistiu daquele envio e começou outro: o pendente antigo sai e o objeto vai para a fila.
                midias.delete(m);
                remover(List.of(m));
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
     * Id que o aluno já apagou: também devolve a linha, sem marcar nada; o que tiver chegado ao bucket sai.
     */
    public MidiaLinha confirmarVideo(UsuarioAutenticado eu, UUID sessaoId, UUID midiaId) {
        ArmazenamentoDeFotos bucket = exigirLigadas();
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        Alvo alvo = leitura.execute(s -> {
            sessaoDoAluno(alunoId, sessaoId, true);
            SessaoMidia m = midias.findById(midiaId).filter(x -> x.ehDaSessao(alunoId, sessaoId)
                    && SessaoMidia.VIDEO.equals(x.getTipo())).orElseThrow(SessaoMidiaService::midiaNaoEncontrada);
            return new Alvo(m.getConsultoriaId(), m.getObjetoChave(), m.getTamanho(), linhaDe(m), m.estaOk(), m.foiApagada());
        });
        if (alvo.apagado()) {
            // A URL de envio vale 5 min: os bytes podem ter chegado depois de a fila já ter passado.
            tirarDoBucket(alvo.consultoriaId(), midiaId);
            return alvo.corpo();
        }
        if (alvo.pronto()) {
            return alvo.corpo();
        }
        try {
            VideoCurto.conferir(bucket, alvo.chave(), alvo.tamanho());
        } catch (SessaoMidiaException recusado) {
            descartar(alvo.consultoriaId(), alunoId, midiaId);
            throw recusado;
        }
        boolean apagada = escrita.execute(s -> {
            travarAluno(alunoId);
            SessaoMidia m = midias.findById(midiaId).orElseThrow(SessaoMidiaService::midiaNaoEncontrada);
            m.ficarOk();
            return m.foiApagada();
        });
        if (apagada) {
            tirarDoBucket(alvo.consultoriaId(), midiaId);
        }
        return alvo.corpo();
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
        return new MidiasResponse(midias.findBySessaoConcluidaIdAndSituacaoAndApagadaEmIsNullOrderByOrdemAscCriadoEmAsc(sessaoId, SessaoMidia.OK)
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
        return VideoCurto.urlDeLeitura(exigirLigadas(), chave);
    }

    // ---- remoção ----

    /**
     * Apaga a mídia do próprio aluno: a linha fica marcada com {@code apagadaEm} (o mesmo id não grava de novo) e o objeto vai para a fila de
     * remoção. Idempotente: o que não existe, não é dele ou já saiu responde igual e não mexe em nada.
     */
    public void apagar(UsuarioAutenticado eu, UUID sessaoId, UUID midiaId) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        escrita.executeWithoutResult(s -> {
            travarAluno(alunoId);
            midias.findById(midiaId).filter(m -> m.ehDaSessao(alunoId, sessaoId) && !m.foiApagada()).ifPresent(m -> {
                m.apagar();
                remover(List.of(m));
            });
        });
    }

    /**
     * Limpeza do aluno (anonimização ou exclusão da conta): todas as mídias dele saem do banco e os objetos vão para a fila
     * ({@code foto_remocao}); depois do commit o servidor já tenta apagá-los no bucket (até 20 na hora) e o
     * {@link FotosManutencao#esvaziarFila} passa de novo e conclui. A falha nunca chega a quem chamou.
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
        // As já apagadas vão por último: os primeiros são os que ainda têm arquivo.
        remover(doAluno.stream().sorted(Comparator.comparing(SessaoMidia::foiApagada)).toList());
    }

    /**
     * Enfileira, na transação de quem chama, o objeto de cada mídia e já tenta apagá-lo depois do commit (rollback não apaga objeto).
     * Quem conclui o item é a fila: o que ainda pode receber bytes só passa por ela depois do prazo da URL de envio.
     */
    private void remover(List<SessaoMidia> removidas) {
        if (removidas.isEmpty()) {
            return;
        }
        List<ObjetoDeFoto> objetos = new ArrayList<>();
        for (SessaoMidia m : removidas) {
            ObjetoDeFoto objeto = new ObjetoDeFoto(m.getConsultoriaId(), m.getId());
            objetos.add(objeto);
            if (m.podeReceberBytes()) {
                remocoes.agendar(objeto, VideoCurto.depoisDoEnvio(Instant.now()));
            } else {
                remocoes.enfileirar(List.of(objeto));
            }
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                apagarAgora(objetos);
            }
        });
    }

    /**
     * Tenta já apagar no bucket os objetos enfileirados, sem concluir o item: a fila ({@link FotosManutencao#esvaziarFila}) apaga de
     * novo, repete com espera crescente até conseguir e conclui. A falha não chega a quem chamou.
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
            } catch (RuntimeException falha) {
                LOG.warn("Remoção imediata de mídia do treino falhou ({}); a fila tenta de novo.", falha.getClass().getSimpleName());
            }
        }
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

    /** A mesma trava das reservas: apagar e terminar um envio não se atropelam. */
    private void travarAluno(UUID alunoId) {
        alunos.buscarParaAlterar(alunoId);
    }

    /** O objeto foi gravado para uma mídia que já saiu: agenda (pode haver outro envio em curso) e tenta apagar na hora. */
    private void tirarDoBucket(UUID consultoriaId, UUID midiaId) {
        ObjetoDeFoto objeto = new ObjetoDeFoto(consultoriaId, midiaId);
        escrita.executeWithoutResult(s -> remocoes.agendar(objeto, VideoCurto.depoisDoEnvio(Instant.now())));
        apagarAgora(List.of(objeto));
    }

    private List<SessaoMidia> naoApagadas(UUID sessaoId) {
        return midias.findBySessaoConcluidaIdAndApagadaEmIsNullOrderByOrdemAscCriadoEmAsc(sessaoId);
    }

    /**
     * Tira a linha que ainda está pendente (a apagada fica) e manda apagar o objeto. Pronta (outro envio do mesmo id terminou) não
     * muda nada: o objeto é dela. Repetir é inofensivo.
     */
    private void descartar(UUID consultoriaId, UUID alunoId, UUID midiaId) {
        escrita.executeWithoutResult(s -> {
            travarAluno(alunoId);
            SessaoMidia m = midias.findById(midiaId).orElse(null);
            if (m == null) {
                remocoes.enfileirar(List.of(new ObjetoDeFoto(consultoriaId, midiaId)));
            } else if (!m.estaOk()) {
                if (!m.foiApagada()) {
                    midias.delete(m);
                }
                remover(List.of(m));
            }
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
        // A apagada também conta: subir e apagar em volta não abre o teto diário.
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
