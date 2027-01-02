package br.com.treinos.api.conversas;

import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.fotos.ArmazenamentoDeFotos;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.whatsapp.MetaCliente;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Supplier;

/**
 * O job da mídia: apaga do bucket o que perdeu a mensagem (sempre, com a chave desligada também), desiste do envio que o app não
 * concluiu e baixa da Meta o que chegou, um de cada vez. Log só com a classe da exceção.
 */
@Component
public class MidiaDaFila {

    private static final Logger LOG = LoggerFactory.getLogger(MidiaDaFila.class);
    private static final int POR_RODADA = 5;
    private static final int APAGADOS_POR_RODADA = 50;
    /** Enquanto um download anda, ninguém mais pega a linha nem a apaga. */
    private static final Duration RESERVA = Duration.ofMinutes(10);
    /** O id de mídia do webhook vale 7 dias na Meta; depois disso só no celular. */
    private static final Duration VALIDADE_NA_META = Duration.ofDays(7);

    private record Plano(String token, String numero, String idMeta, String mime) {
        @Override
        public String toString() {
            return "Plano[...]";
        }
    }

    private final ConversasProperties propriedades;
    private final FilaDaMidia fila;
    private final MidiaRepository midias;
    private final MensagemRepository mensagens;
    private final ConversaRepository conversas;
    private final ConexaoDeConversasRepository conexoes;
    private final ConsultoriaRepository consultorias;
    private final ContaLocalRepositorio contas;
    private final CifraDasConversas cifra;
    private final BucketDeMidia bucket;
    private final MetaDeMidia meta;
    private final TransactionTemplate transacao;
    private final boolean agendada;
    private final AtomicBoolean rodando = new AtomicBoolean();

    MidiaDaFila(ConversasProperties propriedades, FilaDaMidia fila, MidiaRepository midias, MensagemRepository mensagens,
                ConversaRepository conversas, ConexaoDeConversasRepository conexoes, ConsultoriaRepository consultorias,
                ContaLocalRepositorio contas, CifraDasConversas cifra, BucketDeMidia bucket, MetaDeMidia meta,
                PlatformTransactionManager transacoes,
                @Value("${treinos.whatsapp-conversas.fila-agendada:true}") boolean agendada) {
        this.propriedades = propriedades;
        this.fila = fila;
        this.midias = midias;
        this.mensagens = mensagens;
        this.conversas = conversas;
        this.conexoes = conexoes;
        this.consultorias = consultorias;
        this.contas = contas;
        this.cifra = cifra;
        this.bucket = bucket;
        this.meta = meta;
        this.transacao = new TransactionTemplate(transacoes);
        this.agendada = agendada;
    }

    // cron, e não fixedDelay: com threads virtuais só o cron roda fora da thread única do agendador, e o download espera a Meta e o bucket.
    @Scheduled(cron = "*/5 * * * * *")
    void rodarAgendado() {
        // O cron não espera a rodada anterior terminar: uma por vez.
        if (!agendada || !rodando.compareAndSet(false, true)) {
            return;
        }
        try {
            rodar();
        } catch (RuntimeException e) {
            LOG.warn("Mídia das conversas falhou ({}).", e.getClass().getSimpleName());
        } finally {
            rodando.set(false);
        }
    }

    /** Uma rodada. Os testes a chamam à mão. */
    public void rodar() {
        if (!bucket.ligado()) {
            return;
        }
        apagar();
        if (!propriedades.habilitado()) {
            return;
        }
        fila.enviosAbandonados(APAGADOS_POR_RODADA).forEach(this::desistirDoEnvio);
        fila.paraBaixar(POR_RODADA).forEach(this::baixar);
    }

    private void apagar() {
        ArmazenamentoDeFotos armazenamento = bucket.exigir();
        for (FilaDaMidia.Item i : fila.paraApagar(APAGADOS_POR_RODADA)) {
            try {
                armazenamento.apagar(BucketDeMidia.chave(i.consultoriaId(), i.id()));
                armazenamento.apagar(BucketDeMidia.chaveDoEnvio(i.consultoriaId(), i.id()));
                fila.apagarSemMensagem(i);
            } catch (RuntimeException e) {
                LOG.warn("Remoção de arquivo das conversas falhou ({}); tenta de novo.", e.getClass().getSimpleName());
            }
        }
    }

    private void desistirDoEnvio(FilaDaMidia.Item i) {
        try {
            naConsultoria(i.consultoriaId(), () -> {
                consultorias.travar(i.consultoriaId());
                midias.findById(i.id()).filter(x -> x.getSituacao() == MidiaDoWhatsApp.Situacao.ENVIAR
                                && x.getMensagemId() != null && x.getProximaEm().isBefore(Instant.now()))
                        .flatMap(x -> mensagens.findById(x.getMensagemId()))
                        .filter(m -> m.getSituacao() == ConversasDtos.SituacaoDaMensagem.ENVIANDO)
                        .ifPresent(m -> m.mudar(ConversasDtos.SituacaoDaMensagem.NAO_ENVIADA, "SEM_ARQUIVO"));
                return null;
            });
            bucket.exigir().apagar(BucketDeMidia.chaveDoEnvio(i.consultoriaId(), i.id()));
        } catch (RuntimeException e) {
            LOG.warn("Envio de arquivo abandonado não fechou ({}).", e.getClass().getSimpleName());
        }
    }

    private void baixar(FilaDaMidia.Item i) {
        try {
            Plano p = naConsultoria(i.consultoriaId(), () -> reservar(i));
            if (p == null) {
                return;
            }
            byte[] limpo;
            try {
                MetaDeMidia.Endereco endereco = meta.endereco(p.token(), p.idMeta(), p.numero());
                if (endereco.bytes() > TiposDeMidia.LIMITE_DE_RECEBIMENTO) {
                    desistir(i);
                    return;
                }
                limpo = TiposDeMidia.conferir(p.mime(), meta.baixar(p.token(), endereco.url(), TiposDeMidia.LIMITE_DE_RECEBIMENTO));
            } catch (IllegalArgumentException e) {
                desistir(i); // não é do tipo anunciado: baixar de novo não muda
                return;
            } catch (MetaDeMidia.Falha e) {
                if (!e.definitiva()) {
                    throw e;
                }
                desistir(i); // inclui o endereço que não é da Meta, para onde o token não vai
                return;
            } catch (MetaCliente.FalhaNaMeta e) {
                if (!e.definitiva()) {
                    throw e;
                }
                desistir(i);
                return;
            }
            bucket.exigir().gravar(BucketDeMidia.chave(i.consultoriaId(), i.id()), limpo, p.mime());
            guardar(i, limpo.length);
        } catch (RuntimeException e) {
            LOG.warn("Arquivo das conversas não baixou ({}); tenta de novo.", e.getClass().getSimpleName());
            adiar(i);
        }
    }

    /** Nulo = não há o que baixar agora. */
    private Plano reservar(FilaDaMidia.Item i) {
        consultorias.travar(i.consultoriaId());
        MidiaDoWhatsApp midia = midias.findById(i.id()).orElse(null);
        if (midia == null || midia.getSituacao() != MidiaDoWhatsApp.Situacao.BAIXAR || midia.getMensagemId() == null
                || midia.getProximaEm().isAfter(Instant.now())) {
            return null;
        }
        Mensagem m = mensagens.findById(midia.getMensagemId()).orElseThrow();
        // Suspensa não guarda nada; o que venceu na Meta não vem mais.
        if (contas.suspensa(i.consultoriaId()) || midia.getCriadoEm().isBefore(Instant.now().minus(VALIDADE_NA_META))) {
            tirar(midia, m);
            return null;
        }
        midia.tentar(Instant.now().plus(RESERVA));
        Conversa c = conversas.findById(m.getConversaId()).orElseThrow();
        ConexaoDeConversas conexao = conexoes.findFirstBy().filter(ConexaoDeConversas::temToken)
                .filter(x -> x.getPhoneNumberId().equals(c.getPhoneNumberId())).orElse(null);
        String token = conexao == null ? null : cifra.decifrar(i.consultoriaId(), conexao.getTokenCifrado());
        return token == null ? null : new Plano(token, c.getPhoneNumberId(), midia.getIdMeta(), midia.getTipoMime());
    }

    private void guardar(FilaDaMidia.Item i, long bytes) {
        boolean sumiu = naConsultoria(i.consultoriaId(), () -> {
            consultorias.travar(i.consultoriaId());
            MidiaDoWhatsApp midia = midias.findById(i.id()).orElse(null);
            if (midia == null || midia.getMensagemId() == null) {
                return true; // apagada no meio do download
            }
            midia.pronta(bytes);
            midia.adiar(Instant.now());
            mensagens.findById(midia.getMensagemId()).ifPresent(MidiaDaFila::mudou);
            return false;
        });
        if (sumiu) {
            bucket.exigir().apagar(BucketDeMidia.chave(i.consultoriaId(), i.id()));
        }
    }

    /** Não vai dar: a mensagem fica sem anexo e a tela manda ver no celular. */
    private void desistir(FilaDaMidia.Item i) {
        naConsultoria(i.consultoriaId(), () -> {
            consultorias.travar(i.consultoriaId());
            midias.findById(i.id()).ifPresent(midia -> {
                if (midia.getMensagemId() != null) {
                    tirar(midia, mensagens.findById(midia.getMensagemId()).orElseThrow());
                }
            });
            return null;
        });
    }

    /** Solta em vez de apagar: um download anterior pode ter gravado no bucket sem o banco saber. O {@link #apagar} leva os dois. */
    private void tirar(MidiaDoWhatsApp midia, Mensagem m) {
        midia.soltar();
        midia.adiar(Instant.now());
        mudou(m);
    }

    /** Espera que dobra, até uma hora. */
    private void adiar(FilaDaMidia.Item i) {
        try {
            naConsultoria(i.consultoriaId(), () -> {
                consultorias.travar(i.consultoriaId());
                midias.findById(i.id()).ifPresent(midia -> midia.adiar(Instant.now()
                        .plusSeconds(Math.min(3600, 30L << Math.min(midia.getTentativas(), 7)))));
                return null;
            });
        } catch (RuntimeException e) {
            LOG.warn("Arquivo das conversas sem nova tentativa marcada ({}).", e.getClass().getSimpleName());
        }
    }

    /** Para o "?depois=" da tela trazer a mensagem de novo. */
    private static void mudou(Mensagem m) {
        m.mudar(m.getSituacao(), m.getMotivo());
    }

    private <T> T naConsultoria(UUID consultoriaId, Supplier<T> acao) {
        return TenantContext.executarComo(consultoriaId, () -> transacao.execute(s -> acao.get()));
    }
}
