package br.com.treinos.api.googleagenda;

import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Conexao;
import br.com.treinos.api.googleagenda.GoogleCliente.Concessao;
import br.com.treinos.api.security.CifraAesGcm;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Ligar e desligar o Google Agenda do próprio membro. Nenhum método é uma transação só: a chamada ao Google acontece sempre
 * fora dela. O "state" é aleatório, de uso único, vale por 10 minutos e só para o mesmo membro e consultoria que o pediu
 * (o retorno do Google é concluído por uma chamada autenticada).
 */
@Service
public class GoogleAgendaService {

    private static final Logger LOG = LoggerFactory.getLogger(GoogleAgendaService.class);

    static final Duration VALIDADE_DO_ESTADO = Duration.ofMinutes(10);
    static final String NOME_DA_AGENDA = "Overtraining";
    /** Rota do app (web) para onde o Google devolve a pessoa. */
    static final String CAMINHO_DE_RETORNO = "/treinador/google-agenda";
    static final int TENTATIVAS_DE_ENCERRAR = 20;

    /** {@code REVOGADO} e {@code AGENDA_APAGADA}: parou de sincronizar e a pessoa precisa conectar de novo. */
    public enum Situacao { DESCONECTADA, CONECTADA, REVOGADO, AGENDA_APAGADA }

    private final GoogleAgendaRepositorio repositorio;
    private final GoogleCliente google;
    private final GoogleAgendaProperties propriedades;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;
    private final CifraAesGcm cifra;
    private final String enderecoDeRetorno;

    GoogleAgendaService(GoogleAgendaRepositorio repositorio, GoogleCliente google, GoogleAgendaProperties propriedades,
                        Auditoria auditoria, PlatformTransactionManager transacoes, @Value("${treinos.app-url}") String appUrl) {
        this.repositorio = repositorio;
        this.google = google;
        this.propriedades = propriedades;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
        this.cifra = new CifraAesGcm("consultoria:google-agenda:", propriedades.chaves(), propriedades.chaveAtiva(),
                "TREINOS_GOOGLE_AGENDA_CHAVES", "TREINOS_GOOGLE_AGENDA_CHAVE_ATIVA");
        this.enderecoDeRetorno = appUrl.replaceAll("/+$", "") + CAMINHO_DE_RETORNO;
    }

    public Situacao situacao(UUID consultoriaId, UUID usuarioId) {
        Conexao c = repositorio.doUsuario(consultoriaId, usuarioId).orElse(null);
        if (c == null) {
            return Situacao.DESCONECTADA;
        }
        if (c.conectada()) {
            return Situacao.CONECTADA;
        }
        return c.erro() == null || c.encerrando() ? Situacao.DESCONECTADA : Situacao.valueOf(c.erro());
    }

    /** O endereço da tela de consentimento do Google, com o "state" deste pedido. */
    public String autorizar(UUID consultoriaId, UUID usuarioId) {
        String estado = OpaqueTokenGenerator.gerar();
        repositorio.iniciar(consultoriaId, usuarioId, OpaqueTokenGenerator.hash(estado),
                Instant.now().plus(VALIDADE_DO_ESTADO));
        return propriedades.autorizacaoUrl() + "?client_id=" + codificar(propriedades.clientId())
                + "&redirect_uri=" + codificar(enderecoDeRetorno) + "&response_type=code&scope=" + codificar(GoogleCliente.ESCOPO)
                + "&access_type=offline&prompt=consent&state=" + codificar(estado);
    }

    public Situacao conectar(UUID consultoriaId, UUID usuarioId, String codigo, String estado) {
        if (!repositorio.consumirEstado(consultoriaId, usuarioId, OpaqueTokenGenerator.hash(estado))) {
            throw new GoogleAgendaException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Este pedido de conexão venceu ou já foi usado. Toque em Conectar de novo.", "GOOGLE_AGENDA_PEDIDO_VENCIDO");
        }
        Concessao concessao;
        try {
            concessao = google.trocarCodigo(codigo, enderecoDeRetorno);
        } catch (GoogleCliente.Falha e) {
            throw recusado();
        }
        if (concessao.tokenDeRenovacao().isEmpty() || !concessao.escopos().contains(GoogleCliente.ESCOPO)) {
            revogarSemFalhar(concessao.tokenDeRenovacao().isEmpty() ? concessao.tokenDeAcesso()
                    : concessao.tokenDeRenovacao());
            throw new GoogleAgendaException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Falta a permissão de agenda. Conecte de novo e deixe marcada a opção pedida pelo Google.",
                    "GOOGLE_AGENDA_SEM_PERMISSAO");
        }
        Conexao atual = repositorio.doUsuario(consultoriaId, usuarioId).orElseThrow(GoogleAgendaService::recusado);
        String agendaId = atual.conectada() ? atual.agendaId() : null;
        if (agendaId == null) {
            try {
                agendaId = google.criarAgenda(concessao.tokenDeAcesso(), NOME_DA_AGENDA);
            } catch (GoogleCliente.Falha e) {
                revogarSemFalhar(concessao.tokenDeRenovacao());
                throw recusado();
            }
        }
        String cifrado = cifra.cifrar(consultoriaId, concessao.tokenDeRenovacao());
        String agenda = agendaId;
        transacao.executeWithoutResult(s -> {
            repositorio.conectar(consultoriaId, atual.id(), cifrado, agenda);
            repositorio.enfileirarFuturos(consultoriaId, atual.id());
            auditoria.registrarEvento("GOOGLE_AGENDA_CONECTADA", "GOOGLE_AGENDA", atual.id(), "Conectou o Google Agenda.");
        });
        return Situacao.CONECTADA;
    }

    /**
     * Para de sincronizar na hora e tenta já apagar a agenda no Google, revogar e apagar o token; se o Google não responder,
     * o job tenta de novo.
     */
    public void desconectar(UUID consultoriaId, UUID usuarioId) {
        Conexao c = repositorio.doUsuario(consultoriaId, usuarioId).orElse(null);
        if (c == null) {
            return;
        }
        if (c.tokenCifrado() == null) {
            repositorio.remover(consultoriaId, c.id(), null);
            return;
        }
        transacao.executeWithoutResult(s -> {
            repositorio.pedirEncerramento(consultoriaId, c.id());
            auditoria.registrarEvento("GOOGLE_AGENDA_DESCONECTADA", "GOOGLE_AGENDA", c.id(), "Desconectou o Google Agenda.");
        });
        encerrar(c);
    }

    /** Apaga a agenda no Google, revoga e apaga o token. Falha não sobe: fica para a próxima rodada do job. */
    void encerrar(Conexao c) {
        try {
            String token = decifrar(c);
            if (c.agendaId() != null) {
                google.apagarAgenda(google.renovar(token), c.agendaId());
                repositorio.apagarAgendaId(c.consultoriaId(), c.id());
            }
            google.revogar(token);
            repositorio.remover(c.consultoriaId(), c.id(), c.tokenCifrado());
        } catch (GoogleCliente.Revogado e) {
            repositorio.remover(c.consultoriaId(), c.id(), c.tokenCifrado());
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda não encerrado ({}).", motivo(e));
            if (repositorio.adiarEncerramento(c.consultoriaId(), c.id()) >= TENTATIVAS_DE_ENCERRAR) {
                repositorio.remover(c.consultoriaId(), c.id(), c.tokenCifrado());
            }
        }
    }

    String decifrar(Conexao c) {
        return cifra.decifrar(c.consultoriaId(), c.tokenCifrado());
    }

    void revogarSemFalhar(String token) {
        if (token.isEmpty()) {
            return;
        }
        try {
            google.revogar(token);
        } catch (GoogleCliente.Falha e) {
            LOG.warn("Google Agenda não revogado ({}).", e.getMessage());
        }
    }

    /** Só o motivo curto ou a classe: nunca token, id nem texto do compromisso em log. */
    static String motivo(RuntimeException e) {
        return e instanceof GoogleCliente.Falha ? e.getMessage() : e.getClass().getSimpleName();
    }

    private static GoogleAgendaException recusado() {
        return new GoogleAgendaException(HttpStatus.UNPROCESSABLE_CONTENT,
                "O Google não confirmou a conexão. Tente conectar de novo.", "GOOGLE_AGENDA_RECUSADO");
    }

    private static String codificar(String valor) {
        return URLEncoder.encode(valor, StandardCharsets.UTF_8);
    }
}
