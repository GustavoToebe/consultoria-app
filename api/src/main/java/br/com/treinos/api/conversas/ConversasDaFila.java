package br.com.treinos.api.conversas;

import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conversas.ConversasDtos.SituacaoDaMensagem;
import br.com.treinos.api.conversas.ConversasDtos.Tipo;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.push.PushDeReengajamento;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.whatsapp.MetaCliente;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;
import java.util.function.Supplier;
import java.util.stream.Collectors;

/**
 * O job das conversas: aplica os eventos guardados pelo webhook e envia o que está na fila, só com a chave ligada (apagar o evento
 * vencido vale sempre). Cada item roda na
 * consultoria dele, com a transação dentro. A chamada à Meta é fora de transação e nunca se repete sozinha quando o resultado é
 * incerto. Log só com a classe da exceção ou o código: o detalhe do banco traz telefone.
 */
@Component
public class ConversasDaFila {

    private static final Logger LOG = LoggerFactory.getLogger(ConversasDaFila.class);

    static final int EVENTOS_POR_RODADA = 50;
    static final int HISTORICO_POR_RODADA = 2;
    private static final int SEGUNDOS_ATE_REAPLICAR_CONTATOS = 600;
    /** Os contatos chegam antes das conversas antigas: ficam na caixa até o histórico entrar, no máximo por este tempo. */
    static final Duration ESPERA_PELO_HISTORICO = Duration.ofHours(6);
    /** shortcut: 20 a cada 2 s, um por vez, fica abaixo dos 20 por segundo por número da coexistência; medir antes de paralelizar. */
    static final int ENVIOS_POR_RODADA = 20;
    static final int SEGUNDOS_SEM_CONCLUIR = 120;
    static final Duration ESPERA_PELO_ID = Duration.ofMinutes(2);
    static final Duration LIMITE_DE_TAXA = Duration.ofMinutes(5);
    /** Parado mais que isto na fila (job fora do ar, chave desligada), já não sai sozinho: quem escreveu decide de novo. */
    static final Duration VALIDADE_DO_ENVIO = Duration.ofMinutes(15);

    private record Preparo(String motivo, Supplier<MetaCliente.EnvioDeTexto> chamada) {
        static Preparo recusado(String motivo) {
            return new Preparo(motivo, null);
        }
    }

    private final ConversasProperties propriedades;
    private final FilaDasConversas fila;
    private final AplicadorDeEventos aplicador;
    private final CifraDasConversas cifra;
    private final ConexaoDeConversasRepository conexoes;
    private final ConversaRepository conversas;
    private final MensagemRepository mensagens;
    private final ConsultoriaRepository consultorias;
    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final PushDeReengajamento push;
    private final MetaCliente meta;
    private final JsonMapper json;
    private final TransactionTemplate transacao;
    private final boolean agendada;
    private final AtomicBoolean rodando = new AtomicBoolean();
    private final AtomicBoolean rodandoAntigas = new AtomicBoolean();
    private final ContaLocalRepositorio contas;
    private final List<EnvioPorTipo> envios;
    private final AplicadorDeHistorico historico;
    private final SincronizacaoDasConversas sincronizacao;

    ConversasDaFila(ConversasProperties propriedades, FilaDasConversas fila, AplicadorDeEventos aplicador, CifraDasConversas cifra,
                    ConexaoDeConversasRepository conexoes, ConversaRepository conversas, MensagemRepository mensagens,
                    ConsultoriaRepository consultorias, UsuarioRepository usuarios, PermissoesDoUsuario permissoes,
                    PushDeReengajamento push, MetaCliente meta, JsonMapper json, PlatformTransactionManager transacoes,
                    @Value("${treinos.whatsapp-conversas.fila-agendada:true}") boolean agendada, ContaLocalRepositorio contas,
                    List<EnvioPorTipo> envios, AplicadorDeHistorico historico, SincronizacaoDasConversas sincronizacao) {
        this.historico = historico;
        this.sincronizacao = sincronizacao;
        this.envios = envios;
        this.contas = contas;
        this.propriedades = propriedades;
        this.fila = fila;
        this.aplicador = aplicador;
        this.cifra = cifra;
        this.conexoes = conexoes;
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.consultorias = consultorias;
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.push = push;
        this.meta = meta;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
        this.agendada = agendada;
    }

    // cron, e não fixedDelay: com threads virtuais só o cron roda fora da thread única do agendador, e o envio espera a Meta.
    @Scheduled(cron = "*/2 * * * * *")
    void rodarAgendado() {
        // O cron não espera a rodada anterior terminar: uma por vez.
        if (!agendada || !rodando.compareAndSet(false, true)) {
            return;
        }
        try {
            rodarAoVivo();
        } catch (RuntimeException e) {
            LOG.warn("Conversas do WhatsApp falharam ({}).", e.getClass().getSimpleName());
        } finally {
            rodando.set(false);
        }
    }

    // Outra pista: um histórico grande não segura a mensagem que chega nem a resposta que sai.
    @Scheduled(cron = "*/2 * * * * *")
    void rodarAntigasAgendado() {
        if (!agendada || !propriedades.habilitado() || !rodandoAntigas.compareAndSet(false, true)) {
            return;
        }
        try {
            rodarAntigas();
        } catch (RuntimeException e) {
            LOG.warn("Conversas antigas do WhatsApp falharam ({}).", e.getClass().getSimpleName());
        } finally {
            rodandoAntigas.set(false);
        }
    }

    /** Uma rodada das duas pistas. Os testes a chamam à mão. */
    public void rodar() {
        rodarAoVivo();
        if (propriedades.habilitado()) {
            rodarAntigas();
        }
    }

    /** Chave desligada = só apaga o que venceu. */
    private void rodarAoVivo() {
        fila.apagarEventosVencidos();
        if (!propriedades.habilitado()) {
            return;
        }
        processar(fila.eventosProntos(EVENTOS_POR_RODADA));
        enviar();
    }

    private void rodarAntigas() {
        processar(fila.eventosDasAntigas(EVENTOS_POR_RODADA, HISTORICO_POR_RODADA));
        sincronizacao.pedirPendentes();
    }

    private void processar(List<FilaDasConversas.Evento> prontos) {
        for (FilaDasConversas.Evento e : prontos) {
            try {
                if ("history".equals(e.campo())) {
                    historico.processar(e.consultoriaId(), e.id()); // abre as próprias transações
                    continue;
                }
                Set<UUID> novas = naConsultoria(e.consultoriaId(), () -> aplicar(e));
                novas.forEach(conversa -> avisar(e.consultoriaId(), conversa));
            } catch (RuntimeException falha) {
                LOG.warn("Evento das conversas adiado ({}).", falha.getClass().getSimpleName());
                fila.adiarEvento(e.consultoriaId(), e.id(), 30);
            }
        }
    }

    private Set<UUID> aplicar(FilaDasConversas.Evento pronto) {
        // A mesma ordem de travas da anonimização: consultoria antes de qualquer linha de conversa.
        consultorias.travar(pronto.consultoriaId());
        FilaDasConversas.Evento e = fila.travarEvento(pronto.consultoriaId(), pronto.id()).orElse(null);
        if (e == null) {
            return Set.of();
        }
        ConexaoDeConversas conexao = conexoes.findFirstBy().filter(ConexaoDeConversas::temToken)
                .filter(c -> c.getPhoneNumberId().equals(e.phoneNumberId())).orElse(null);
        // Suspensa depois de o evento entrar na caixa: sai sem ser lido.
        if (conexao == null || contas.suspensa(e.consultoriaId())) {
            fila.apagarEvento(e.consultoriaId(), e.id());
            return Set.of();
        }
        String corpo = Objects.requireNonNull(cifra.decifrar(e.consultoriaId(), e.corpoCifrado()));
        if ("smb_app_state_sync".equals(e.campo())) {
            contatos(e, conexao, json.readTree(corpo));
            return Set.of();
        }
        AplicadorDeEventos.Resultado r = aplicador.aplicar(conexao, e.campo(), json.readTree(corpo));
        if (r.faltouStatus() && e.recebidoEm().isAfter(Instant.now().minus(ESPERA_PELO_ID))) {
            fila.adiarEvento(e.consultoriaId(), e.id(), 15);
        } else {
            fila.apagarEvento(e.consultoriaId(), e.id());
        }
        return r.novas();
    }

    /** Aplica os nomes e, com o histórico a caminho, guarda o evento para aplicar de novo às conversas que ele criar. */
    private void contatos(FilaDasConversas.Evento e, ConexaoDeConversas conexao, JsonNode valor) {
        int vieram = historico.contatos(conexao, valor);
        boolean trazendo = fila.sincronizacao(e.consultoriaId()).filter(FilaDasConversas.Sincronizacao::emAndamento).isPresent();
        if (trazendo && e.recebidoEm().isAfter(Instant.now().minus(ESPERA_PELO_HISTORICO))) {
            fila.adiarEvento(e.consultoriaId(), e.id(), SEGUNDOS_ATE_REAPLICAR_CONTATOS);
            return;
        }
        fila.contarContatos(e.consultoriaId(), vieram);
        fila.apagarEvento(e.consultoriaId(), e.id());
    }

    /** "Nova mensagem", sem nome nem conteúdo: ao responsável do aluno, se vê as conversas; senão ao dono do número. */
    private void avisar(UUID consultoriaId, UUID conversaId) {
        try {
            UUID para = naConsultoria(consultoriaId, () -> conversas.findById(conversaId).map(c -> {
                UUID responsavel = c.getAlunoId() == null ? null
                        : conversas.responsavelDoAluno(c.getAlunoId()).stream().filter(Objects::nonNull).findFirst().orElse(null);
                return responsavel != null && ve(responsavel, conversaId) ? responsavel
                        : ve(c.getDonoId(), conversaId) ? c.getDonoId() : null;
            }).orElse(null));
            if (para != null) {
                push.avisarConversa(consultoriaId, para);
            }
        } catch (RuntimeException e) {
            LOG.warn("Aviso de mensagem nova não saiu ({}).", e.getClass().getSimpleName());
        }
    }

    /** A mesma regra da tela ({@link ConversaRepository#VISIVEL}): quem não vê a conversa não é avisado dela. */
    private boolean ve(UUID usuarioId, UUID conversaId) {
        return usuarios.findById(usuarioId).filter(u -> u.isAtivo() && u.getPapel() == Papel.TREINADOR).filter(u -> {
            Set<String> pode = permissoes.autoridades(u).stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet());
            return pode.contains("PERM_WHATSAPP_CONVERSAS_VER") && conversas.visivel(conversaId, usuarioId,
                    pode.contains(PermissoesDoUsuario.ESCOPO_SO_ALUNOS_PROPRIOS), pode.contains("PERM_INSCRICAO_LER")).isPresent();
        }).isPresent();
    }

    private void enviar() {
        for (FilaDasConversas.Envio e : fila.enviosInterrompidos(SEGUNDOS_SEM_CONCLUIR)) {
            concluir(e, m -> m.mudar(SituacaoDaMensagem.CONFERIR, "ENVIO_INTERROMPIDO"));
        }
        for (FilaDasConversas.Envio e : fila.enviosProntos(ENVIOS_POR_RODADA)) {
            if (fila.iniciarEnvio(e)) {
                enviar(e);
            }
        }
    }

    private void enviar(FilaDasConversas.Envio e) {
        Preparo p;
        try {
            p = naConsultoria(e.consultoriaId(), () -> preparar(e));
        } catch (RuntimeException falha) {
            LOG.warn("Envio das conversas adiado ({}).", falha.getClass().getSimpleName());
            fila.soltarEnvio(e, 30); // nada saiu
            return;
        }
        if (p == null) {
            fila.apagarEnvio(e);
            return;
        }
        if (p.motivo() != null) {
            concluir(e, m -> m.mudar(SituacaoDaMensagem.NAO_ENVIADA, p.motivo()));
            return;
        }
        MetaCliente.EnvioDeTexto r = p.chamada().get();
        switch (r.desfecho()) {
            case ENVIADA -> concluir(e, m -> m.aceita(r.idMeta()));
            case RECUSADA -> concluir(e, m -> m.mudar(SituacaoDaMensagem.NAO_ENVIADA, r.motivo()));
            case INCERTA -> concluir(e, m -> m.mudar(SituacaoDaMensagem.CONFERIR, r.motivo()));
            case ESPERAR -> {
                if (e.criadoEm().isBefore(Instant.now().minus(LIMITE_DE_TAXA))) {
                    concluir(e, m -> m.mudar(SituacaoDaMensagem.NAO_ENVIADA, r.motivo()));
                } else {
                    fila.soltarEnvio(e, 5);
                }
            }
        }
    }

    private Preparo preparar(FilaDasConversas.Envio e) {
        Mensagem m = mensagens.findById(e.mensagemId()).orElse(null);
        if (m == null || m.getSituacao() != SituacaoDaMensagem.ENVIANDO) {
            return null;
        }
        if (e.criadoEm().isBefore(Instant.now().minus(VALIDADE_DO_ENVIO))) {
            return Preparo.recusado("DEMOROU");
        }
        if (contas.suspensa(e.consultoriaId())) {
            return Preparo.recusado("SUSPENSA");
        }
        Conversa c = conversas.findById(m.getConversaId()).orElseThrow();
        ConexaoDeConversas conexao = conexoes.findFirstBy().filter(ConexaoDeConversas::temToken)
                .filter(x -> x.getPhoneNumberId().equals(c.getPhoneNumberId())).orElse(null);
        String token = conexao == null ? null : cifra.decifrar(e.consultoriaId(), conexao.getTokenCifrado());
        if (token == null) {
            return Preparo.recusado("DESCONECTADO");
        }
        if (c.getContatoTelefone() == null) {
            return Preparo.recusado("SEM_TELEFONE");
        }
        if (m.getTipo() != Tipo.MODELO && !c.janelaAberta()) {
            return Preparo.recusado("FORA_DA_JANELA");
        }
        String numero = c.getPhoneNumberId();
        String para = c.getContatoTelefone();
        Optional<Supplier<MetaCliente.EnvioDeTexto>> chamada = m.getTipo() == Tipo.TEXTO ? texto(m, token, numero, para)
                : envios.stream().filter(x -> x.tipo() == m.getTipo()).findFirst()
                        .flatMap(x -> x.preparar(m, token, numero, para));
        return chamada.map(x -> new Preparo(null, x)).orElseGet(() -> Preparo.recusado("SEM_TEXTO"));
    }

    private Optional<Supplier<MetaCliente.EnvioDeTexto>> texto(Mensagem m, String token, String numero, String para) {
        String texto = cifra.decifrar(m.getConsultoriaId(), m.getTextoCifrado());
        String respondeA = m.getRespondeAIdMeta();
        return Optional.ofNullable(texto).map(t -> () -> meta.enviarTexto(token, numero, para, t, respondeA));
    }

    /** Grava o desfecho e tira da fila. Se não gravar, a linha fica iniciada e vira CONFERIR: nunca sai duas vezes. */
    private void concluir(FilaDasConversas.Envio e, Consumer<Mensagem> desfecho) {
        try {
            naConsultoria(e.consultoriaId(), () -> {
                consultorias.travar(e.consultoriaId());
                mensagens.findById(e.mensagemId()).filter(m -> m.getSituacao() == SituacaoDaMensagem.ENVIANDO).ifPresent(desfecho);
                fila.apagarEnvio(e);
                return null;
            });
        } catch (RuntimeException falha) {
            LOG.warn("Envio das conversas sem conclusão ({}).", falha.getClass().getSimpleName());
        }
    }

    /** O Hibernate lê o tenant ao abrir a sessão: a consultoria entra antes da transação. */
    private <T> T naConsultoria(UUID consultoriaId, Supplier<T> acao) {
        return TenantContext.executarComo(consultoriaId, () -> transacao.execute(s -> acao.get()));
    }
}
