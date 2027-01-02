package br.com.treinos.api.biblioteca;

import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.EnvioDeVideoIniciado;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ExercicioResponse;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.LinkDoVideoDoExercicio;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.UsoDosVideos;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.fotos.FotoException;
import br.com.treinos.api.fotos.SessaoMidiaDtos.LinkDoVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.PedidoDeVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.VideoIniciado;
import br.com.treinos.api.fotos.SessaoMidiaException;
import br.com.treinos.api.fotos.VideoCurto;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.unit.DataSize;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Vídeo próprio do treinador num exercício da biblioteca (docs/planos/video-do-treinador.md). O aparelho grava direto no bucket, num
 * nome de envio; no {@code confirmar} o servidor lê o arquivo, confere e regrava no nome do vídeo, que nunca teve URL de envio. Todo
 * envio nasce com a remoção agendada na fila. O que fala com o bucket fica fora das transações; o que conta ou troca linha trava a
 * consultoria. A permissão é conferida na rota; exercício de outra consultoria dá 404.
 */
@Service
public class ExercicioVideoService {

    /** Para somar o uso sem excluir exercício nenhum. */
    private static final UUID NENHUM = new UUID(0, 0);

    private final ExercicioRepository exercicios;
    private final ExercicioVideoRepository videos;
    private final ConsultoriaRepository consultorias;
    private final VideoCurto armazenamento;
    private final Auditoria auditoria;
    private final BibliotecaService biblioteca;
    private final long limite;
    private final LimiteTentativas tentativas;
    private final int enviosPorDia;
    private final TransactionTemplate escrita;
    private final TransactionTemplate leitura;

    public ExercicioVideoService(ExercicioRepository exercicios, ExercicioVideoRepository videos,
                                 ConsultoriaRepository consultorias, VideoCurto armazenamento, Auditoria auditoria,
                                 BibliotecaService biblioteca,
                                 @Value("${treinos.exercicio-video.limite-por-consultoria:1GB}") DataSize limite,
                                 LimiteTentativas tentativas,
                                 @Value("${treinos.exercicio-video.envios-por-dia:200}") int enviosPorDia,
                                 PlatformTransactionManager gerenteDeTransacao) {
        this.exercicios = exercicios;
        this.videos = videos;
        this.consultorias = consultorias;
        this.armazenamento = armazenamento;
        this.auditoria = auditoria;
        this.biblioteca = biblioteca;
        this.limite = limite.toBytes();
        this.tentativas = tentativas;
        this.enviosPorDia = enviosPorDia;
        this.escrita = new TransactionTemplate(gerenteDeTransacao);
        this.leitura = new TransactionTemplate(gerenteDeTransacao);
        this.leitura.setReadOnly(true);
    }

    public UsoDosVideos uso() {
        return leitura.execute(s -> new UsoDosVideos(videos.bytesUsados(enviosDesde(), NENHUM), limite,
                armazenamento.disponivel()));
    }

    /** Reserva o espaço e devolve o PUT pré-assinado. Um envio anterior do mesmo exercício, ainda não confirmado, é descartado. */
    public EnvioDeVideoIniciado iniciar(UUID exercicioId, PedidoDeVideo pedido) {
        armazenamento.exigirEnvioDeExercicio(pedido);
        ExercicioVideo novo = escrita.execute(s -> reservar(exercicioId, pedido));
        VideoIniciado url = armazenamento.iniciarDeExercicio(novo.getConsultoriaId(), novo.getEnvioId(), pedido);
        return new EnvioDeVideoIniciado(novo.getId(), url.urlPut(), url.cabecalhos(), url.expiraEm());
    }

    private ExercicioVideo reservar(UUID exercicioId, PedidoDeVideo pedido) {
        travar();
        exercicioAtivo(exercicioId);
        // O vídeo atual deste exercício sai quando o novo for confirmado, então não entra na soma.
        if (videos.bytesUsados(enviosDesde(), exercicioId) + pedido.tamanho() > limite) {
            throw new ValidacaoException("O espaço de vídeos da consultoria está cheio. Remova um vídeo para enviar outro.",
                    "VIDEO_ESPACO_CHEIO", List.of());
        }
        // Cada envio trocado sai da soma do espaço antes de o arquivo sair do bucket: o teto diário limita esse intervalo.
        if (!tentativas.videoDeExercicioCabe(TenantContext.get(), enviosPorDia)) {
            throw new ValidacaoException("Muitos vídeos enviados hoje. Tente de novo amanhã.", "VIDEO_LIMITE_DIARIO", List.of());
        }
        videos.findByExercicioIdAndSituacao(exercicioId, ExercicioVideo.PENDENTE).ifPresent(this::apagar);
        videos.flush();
        ExercicioVideo novo = videos.saveAndFlush(new ExercicioVideo(exercicioId, pedido.tamanho().intValue(),
                pedido.duracaoSegundos(), Instant.now()));
        armazenamento.remover(TenantContext.get(), novo.getEnvioId(), novo.getCriadoEm());
        return novo;
    }

    /** O que o confirmar precisa saber da linha antes de falar com o bucket. */
    private record Envio(UUID consultoriaId, UUID envioId, int tamanho, boolean pronto) { }

    /**
     * Confere o arquivo enviado e troca o vídeo do exercício. Repetir depois de pronto devolve o mesmo. Arquivo ausente, fora do
     * tamanho ou recusado descarta o envio (o vídeo atual continua); armazenamento fora do ar mantém o envio para tentar de novo.
     */
    public ExercicioResponse confirmar(UUID exercicioId, UUID videoId) {
        Envio envio = leitura.execute(s -> {
            exercicioAtivo(exercicioId);
            ExercicioVideo v = doExercicio(exercicioId, videoId);
            if (!v.estaOk() && !v.getCriadoEm().isAfter(enviosDesde())) {
                return null;
            }
            return new Envio(v.getConsultoriaId(), v.getEnvioId(), v.getTamanho(), v.estaOk());
        });
        if (envio == null) {
            throw SessaoMidiaException.envioVencido();
        }
        if (envio.pronto()) {
            return leitura.execute(s -> biblioteca.responder(exercicioAtivo(exercicioId)));
        }
        VideoCurto.VideoConferido video;
        try {
            video = armazenamento.conferirDeExercicio(envio.consultoriaId(), envio.envioId(), envio.tamanho());
        } catch (FotoException falha) {
            // Outro confirmar do mesmo envio pode ter publicado e apagado o arquivo entre a conferência e a leitura.
            if (leitura.execute(s -> videos.findById(videoId).map(ExercicioVideo::estaOk).orElse(false))) {
                return leitura.execute(s -> biblioteca.responder(exercicioAtivo(exercicioId)));
            }
            throw falha;
        } catch (SessaoMidiaException recusado) {
            // Outro confirmar do mesmo envio pode ter publicado, e apagado o arquivo, enquanto este lia.
            ExercicioResponse feito = escrita.execute(s -> {
                travar();
                ExercicioVideo v = videos.findById(videoId).orElse(null);
                if (v != null && v.estaOk()) {
                    return biblioteca.responder(exercicioAtivo(exercicioId));
                }
                if (v != null) {
                    videos.delete(v);
                }
                return null;
            });
            if (feito != null) {
                return feito;
            }
            armazenamento.apagarEnvioDeExercicio(envio.consultoriaId(), envio.envioId());
            throw recusado;
        }
        // Antes de gravar o nome final, marca para remoção: se algo parar no meio, a fila apaga. Quem fica pronto desmarca.
        boolean jaPronto = escrita.execute(s -> {
            travar();
            if (doExercicio(exercicioId, videoId).estaOk()) {
                return true;
            }
            armazenamento.remover(envio.consultoriaId(), videoId, Instant.now());
            return false;
        });
        if (!jaPronto) {
            armazenamento.gravarDeExercicio(envio.consultoriaId(), videoId, video.bytes());
        }
        ExercicioResponse resposta = escrita.execute(s -> publicar(exercicioId, videoId, video.duracaoSegundos()));
        armazenamento.apagarEnvioDeExercicio(envio.consultoriaId(), envio.envioId());
        return resposta;
    }

    private ExercicioResponse publicar(UUID exercicioId, UUID videoId, int duracaoMedida) {
        travar();
        Exercicio exercicio = exercicioAtivo(exercicioId);
        ExercicioVideo novo = doExercicio(exercicioId, videoId);
        if (!novo.estaOk()) {
            videos.findByExercicioIdAndSituacao(exercicioId, ExercicioVideo.OK).ifPresent(this::apagar);
            videos.flush();
            novo.ficarOk(duracaoMedida);
            videos.flush();
            auditoria.registrarEvento("EXERCICIO_VIDEO_ENVIADO", "EXERCICIO", exercicioId,
                    "Enviou o vídeo de um exercício da biblioteca.");
        }
        armazenamento.manter(novo.getConsultoriaId(), videoId);
        return biblioteca.responder(exercicio);
    }

    /** Tira o vídeo (e um envio em andamento). Vale também para exercício inativado, que ainda ocupa espaço. */
    public ExercicioResponse remover(UUID exercicioId) {
        return escrita.execute(s -> {
            travar();
            Exercicio exercicio = exercicio(exercicioId);
            List<ExercicioVideo> linhas = videos.findByExercicioId(exercicioId);
            if (linhas.stream().noneMatch(ExercicioVideo::estaOk)) {
                throw new NaoEncontradoException("Este exercício não tem vídeo próprio.");
            }
            linhas.forEach(this::apagar);
            videos.flush();
            auditoria.registrarEvento("EXERCICIO_VIDEO_REMOVIDO", "EXERCICIO", exercicioId,
                    "Removeu o vídeo de um exercício da biblioteca.");
            return biblioteca.responder(exercicio);
        });
    }

    /** Endereço de 5 min do vídeo pronto. Quem chama já conferiu que a pessoa pode ver este exercício. */
    LinkDoVideoDoExercicio link(UUID exercicioId) {
        return leitura.execute(s -> {
            ExercicioVideo v = videos.findByExercicioIdAndSituacao(exercicioId, ExercicioVideo.OK)
                    .orElseThrow(() -> new NaoEncontradoException("Vídeo não encontrado."));
            LinkDoVideo link = armazenamento.linkDeExercicio(v.getConsultoriaId(), v.getId());
            return new LinkDoVideoDoExercicio(v.getId(), link.url(), link.expiraEm());
        });
    }

    /** Equipe: exercício da consultoria, inativo também. */
    public LinkDoVideoDoExercicio linkDaEquipe(UUID exercicioId) {
        if (!exercicios.existsById(exercicioId)) {
            throw new NaoEncontradoException("Exercício não encontrado.");
        }
        return link(exercicioId);
    }

    /** O vídeo pronto sai na hora; o envio, só depois de a URL dele vencer. */
    private void apagar(ExercicioVideo v) {
        videos.delete(v);
        if (v.estaOk()) {
            armazenamento.remover(v.getConsultoriaId(), v.getId(), Instant.EPOCH);
        } else {
            armazenamento.remover(v.getConsultoriaId(), v.getEnvioId(), v.getCriadoEm());
        }
    }

    private void travar() {
        if (consultorias.travar(TenantContext.get()).isEmpty()) {
            throw new NaoEncontradoException("Consultoria não encontrada.");
        }
    }

    private ExercicioVideo doExercicio(UUID exercicioId, UUID videoId) {
        return videos.findById(videoId).filter(v -> v.getExercicioId().equals(exercicioId))
                .orElseThrow(() -> new NaoEncontradoException("Vídeo não encontrado."));
    }

    private Exercicio exercicio(UUID id) {
        return exercicios.findById(id).orElseThrow(() -> new NaoEncontradoException("Exercício não encontrado."));
    }

    private Exercicio exercicioAtivo(UUID id) {
        return exercicios.findById(id).filter(Exercicio::isAtivo)
                .orElseThrow(() -> new NaoEncontradoException("Exercício não encontrado."));
    }

    private static Instant enviosDesde() {
        return Instant.now().minus(VideoCurto.PRAZO_DO_ENVIO);
    }
}
