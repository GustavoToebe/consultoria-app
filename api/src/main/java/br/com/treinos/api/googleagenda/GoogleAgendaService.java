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
import java.util.Arrays;
import java.util.List;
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

    /**
     * {@code REVOGADO} e {@code AGENDA_APAGADA}: parou de sincronizar e a pessoa precisa conectar de novo.
     * {@code DESCONECTANDO}: o Google ainda não confirmou o encerramento. {@code FALHA_NO_ENVIO}: ligada, mas algum
     * compromisso não chegou ao Google depois de todas as tentativas. {@code NAO_TERMINOU}: pediu para conectar e a
     * autorização venceu sem uso, foi recusada ou não foi concluída.
     */
    public enum Situacao { DESCONECTADA, CONECTADA, DESCONECTANDO, FALHA_NO_ENVIO, REVOGADO, AGENDA_APAGADA, NAO_TERMINOU }

    private final GoogleAgendaRepositorio repositorio;
    private final GoogleCliente google;
    private final GoogleAgendaProperties propriedades;
    private final GoogleAgendaOutrasProperties outras;
    private final CacheDasOutrasAgendas cache;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;
    private final CifraAesGcm cifra;
    private final String enderecoDeRetorno;

    GoogleAgendaService(GoogleAgendaRepositorio repositorio, GoogleCliente google, GoogleAgendaProperties propriedades,
                        GoogleAgendaOutrasProperties outras, CacheDasOutrasAgendas cache, Auditoria auditoria,
                        PlatformTransactionManager transacoes, @Value("${treinos.app-url}") String appUrl) {
        this.repositorio = repositorio;
        this.google = google;
        this.propriedades = propriedades;
        this.outras = outras;
        this.cache = cache;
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
        if (c.tokenCifrado() != null) {
            if (c.encerrando()) {
                return Situacao.DESCONECTANDO;
            }
            return c.erro() == null ? Situacao.CONECTADA : Situacao.valueOf(c.erro());
        }
        if (c.encerrando() || (c.erro() == null && c.autorizando())) {
            return Situacao.DESCONECTADA;
        }
        // A linha só nasce no pedido de autorização: sem token nem erro, ele não terminou.
        return c.erro() == null ? Situacao.NAO_TERMINOU : Situacao.valueOf(c.erro());
    }

    /** O endereço da tela de consentimento do Google, com o "state" deste pedido. */
    public String autorizar(UUID consultoriaId, UUID usuarioId) {
        repositorio.doUsuario(consultoriaId, usuarioId).ifPresent(this::exigirSemToken);
        String estado = OpaqueTokenGenerator.gerar();
        repositorio.iniciar(consultoriaId, usuarioId, OpaqueTokenGenerator.hash(estado),
                Instant.now().plus(VALIDADE_DO_ESTADO), false);
        return consentimento(GoogleCliente.ESCOPO, "", estado);
    }

    private String consentimento(String escopos, String extra, String estado) {
        return propriedades.autorizacaoUrl() + "?client_id=" + codificar(propriedades.clientId())
                + "&redirect_uri=" + codificar(enderecoDeRetorno) + "&response_type=code&scope=" + codificar(escopos)
                + "&access_type=offline&prompt=consent" + extra + "&state=" + codificar(estado);
    }

    /** "Mostrar minhas outras agendas" existe para a consultoria (chave geral ou lista; a principal precisa estar ligada). */
    boolean outrasLiberadas(UUID consultoriaId) {
        return propriedades.habilitado() && outras.liberadaPara(consultoriaId);
    }

    void exigirOutras(UUID consultoriaId) {
        if (!outrasLiberadas(consultoriaId)) {
            throw new GoogleAgendaException(HttpStatus.SERVICE_UNAVAILABLE, "Este recurso não está disponível no momento.",
                    "GOOGLE_AGENDA_OUTRAS_INDISPONIVEL");
        }
    }

    /**
     * Autorização incremental, só dos dois escopos de leitura, pedida depois de a pessoa ligar a opção. Só com a ida e volta
     * conectada.
     */
    public String autorizarOutras(UUID consultoriaId, UUID usuarioId) {
        exigirOutras(consultoriaId);
        exigirConectada(consultoriaId, usuarioId);
        String estado = OpaqueTokenGenerator.gerar();
        repositorio.iniciar(consultoriaId, usuarioId, OpaqueTokenGenerator.hash(estado),
                Instant.now().plus(VALIDADE_DO_ESTADO), true);
        return consentimento(GoogleCliente.ESCOPO_LISTA + " " + GoogleCliente.ESCOPO_EVENTOS_PROPRIOS,
                "&include_granted_scopes=true", estado);
    }

    Conexao exigirConectada(UUID consultoriaId, UUID usuarioId) {
        // Com FALHA_NO_ENVIO a conta segue ligada; acesso retirado e agenda apagada já tiraram o token.
        return repositorio.doUsuario(consultoriaId, usuarioId).filter(Conexao::conectada)
                .orElseThrow(() -> new GoogleAgendaException(HttpStatus.CONFLICT,
                        "Conecte o Google Agenda antes de mostrar suas outras agendas.", "GOOGLE_AGENDA_OUTRAS_SEM_CONEXAO"));
    }

    /**
     * Nada aqui revoga token: no Google a concessão é uma só (ida e volta mais leitura), e revogar o novo derrubaria a conexão
     * que já funciona. O que é recusado é só descartado.
     */
    private Situacao ligarOutras(Conexao atual, String codigo) {
        UUID consultoriaId = atual.consultoriaId();
        UUID usuarioId = atual.usuarioId();
        exigirOutras(consultoriaId);
        exigirConectada(consultoriaId, usuarioId);
        Concessao concessao;
        try {
            concessao = google.trocarCodigo(codigo, enderecoDeRetorno);
        } catch (GoogleCliente.Falha e) {
            throw recusado(consultoriaId, usuarioId);
        }
        // Vale o que o Google concedeu, não o que foi pedido: a pessoa pode desmarcar.
        if (concessao.tokenDeRenovacao().isEmpty() || !Arrays.asList(concessao.escopos().split(" "))
                .containsAll(List.of(GoogleCliente.ESCOPO_LISTA, GoogleCliente.ESCOPO_EVENTOS_PROPRIOS))) {
            throw erro(consultoriaId, usuarioId, HttpStatus.UNPROCESSABLE_CONTENT,
                    "Faltam permissões. Ligue de novo e deixe marcadas as duas opções pedidas pelo Google.",
                    "GOOGLE_AGENDA_OUTRAS_SEM_PERMISSAO");
        }
        // Na tela do Google dá para escolher outra conta: só a da ida e volta enxerga a agenda "Overtraining".
        boolean mesmaConta;
        try {
            mesmaConta = google.agendaExiste(concessao.tokenDeAcesso(), atual.agendaId());
        } catch (GoogleCliente.Indisponivel e) {
            throw recusado(consultoriaId, usuarioId);
        } catch (GoogleCliente.Falha e) {
            mesmaConta = false;
        }
        if (!mesmaConta) {
            throw erro(consultoriaId, usuarioId, HttpStatus.UNPROCESSABLE_CONTENT,
                    "Escolha no Google a mesma conta que já está conectada.", "GOOGLE_AGENDA_OUTRAS_OUTRA_CONTA");
        }
        // A nova só substitui (ou passa a existir) depois de ler a lista de verdade.
        try {
            google.agendasProprias(concessao.tokenDeAcesso());
        } catch (GoogleCliente.Falha e) {
            throw recusado(consultoriaId, usuarioId);
        }
        String cifrado = cifra.cifrar(consultoriaId, concessao.tokenDeRenovacao());
        boolean ligou = Boolean.TRUE.equals(transacao.execute(s -> {
            if (!repositorio.ligarOutras(consultoriaId, atual.id(), cifrado, atual.tokenCifrado())) {
                return false;
            }
            auditoria.registrarEvento("GOOGLE_AGENDA_ALTERADA", "GOOGLE_AGENDA", atual.id(),
                    "Ligou as outras agendas do Google.");
            return true;
        }));
        if (!ligou) {
            // Desligou ou desconectou enquanto o Google respondia: o que veio é descartado.
            throw erro(consultoriaId, usuarioId, HttpStatus.CONFLICT,
                    "A opção foi desligada enquanto o Google respondia. Ligue de novo se quiser.",
                    "GOOGLE_AGENDA_OUTRAS_DESLIGADAS");
        }
        cache.esquecer(atual.id());
        return Situacao.CONECTADA;
    }

    /** Apaga na hora o token de leitura, as escolhas e o que estiver em memória. */
    public void desligarOutras(UUID consultoriaId, UUID usuarioId) {
        exigirOutras(consultoriaId);
        repositorio.doUsuario(consultoriaId, usuarioId).ifPresent(c -> {
            transacao.executeWithoutResult(s -> {
                repositorio.desligarOutras(consultoriaId, c.id());
                // Desconectando, o token de leitura ainda está na linha (espera a revogação): nada foi desligado aqui.
                if (c.conectada() && c.outrasToken() != null) {
                    auditoria.registrarEvento("GOOGLE_AGENDA_ALTERADA", "GOOGLE_AGENDA", c.id(),
                            "Desligou as outras agendas do Google.");
                }
            });
            cache.esquecer(c.id());
        });
    }

    public Situacao conectar(UUID consultoriaId, UUID usuarioId, String codigo, String estado) {
        boolean dasOutras = repositorio.consumirEstado(consultoriaId, usuarioId, OpaqueTokenGenerator.hash(estado))
                .orElseThrow(() -> erro(consultoriaId, usuarioId, HttpStatus.UNPROCESSABLE_CONTENT,
                        "Este pedido de conexão venceu ou já foi usado. Toque em Conectar de novo.",
                        "GOOGLE_AGENDA_PEDIDO_VENCIDO"));
        Conexao atual = repositorio.doUsuario(consultoriaId, usuarioId)
                .orElseThrow(() -> recusado(consultoriaId, usuarioId));
        if (dasOutras) {
            return ligarOutras(atual, codigo);
        }
        exigirSemToken(atual);
        Concessao concessao;
        try {
            concessao = google.trocarCodigo(codigo, enderecoDeRetorno);
        } catch (GoogleCliente.Falha e) {
            throw recusado(consultoriaId, usuarioId);
        }
        if (concessao.tokenDeRenovacao().isEmpty() || !concessao.escopos().contains(GoogleCliente.ESCOPO)) {
            revogarSemFalhar(concessao.tokenDeRenovacao().isEmpty() ? concessao.tokenDeAcesso()
                    : concessao.tokenDeRenovacao());
            throw erro(consultoriaId, usuarioId, HttpStatus.UNPROCESSABLE_CONTENT,
                    "Falta a permissão de agenda. Conecte de novo e deixe marcada a opção pedida pelo Google.",
                    "GOOGLE_AGENDA_SEM_PERMISSAO");
        }
        // Quem teve o acesso retirado ainda tem a agenda no Google: ela é reaproveitada, a menos que não exista mais (404).
        String agendaId = atual.agendaId();
        boolean criada = false;
        try {
            if (agendaId == null || !google.agendaExiste(concessao.tokenDeAcesso(), agendaId)) {
                agendaId = google.criarAgenda(concessao.tokenDeAcesso(), NOME_DA_AGENDA);
                criada = true;
            }
        } catch (GoogleCliente.ContaRecusada e) {
            revogarSemFalhar(concessao.tokenDeRenovacao());
            throw erro(consultoriaId, usuarioId, HttpStatus.UNPROCESSABLE_CONTENT,
                    "O Google não deixa esta conta usar a agenda. Contas de empresa ou escola podem bloquear: conecte uma "
                            + "conta pessoal do Google.", "GOOGLE_AGENDA_CONTA_RECUSADA");
        } catch (GoogleCliente.Falha e) {
            revogarSemFalhar(concessao.tokenDeRenovacao());
            throw recusado(consultoriaId, usuarioId);
        }
        String cifrado = cifra.cifrar(consultoriaId, concessao.tokenDeRenovacao());
        String agenda = agendaId;
        boolean nova = criada;
        boolean ligou = Boolean.TRUE.equals(transacao.execute(s -> {
            if (!repositorio.conectar(consultoriaId, atual.id(), cifrado, agenda)) {
                return false;
            }
            if (nova) {
                repositorio.esquecerAgenda(consultoriaId, atual.id());
                repositorio.destravarEventos(consultoriaId, usuarioId);
            }
            repositorio.enfileirarFuturos(consultoriaId, atual.id());
            auditoria.registrarEvento("GOOGLE_AGENDA_CONECTADA", "GOOGLE_AGENDA", atual.id(), "Conectou o Google Agenda.");
            return true;
        }));
        if (!ligou) {
            // Outra conclusão chegou antes. Sem revogar: na mesma conta do Google, derrubaria também a que valeu.
            if (criada) {
                try {
                    google.apagarAgenda(concessao.tokenDeAcesso(), agenda);
                } catch (GoogleCliente.Falha e) {
                    LOG.warn("Google Agenda sobrando não apagada ({}).", e.getMessage());
                }
            }
            throw emUso(consultoriaId, usuarioId);
        }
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
            transacao.executeWithoutResult(s -> {
                repositorio.destravarEventos(consultoriaId, usuarioId);
                repositorio.remover(consultoriaId, c.id(), null);
            });
            return;
        }
        transacao.executeWithoutResult(s -> {
            repositorio.pedirEncerramento(consultoriaId, c.id());
            auditoria.registrarEvento("GOOGLE_AGENDA_DESCONECTADA", "GOOGLE_AGENDA", c.id(), "Desconectou o Google Agenda.");
        });
        cache.esquecer(c.id());
        encerrar(c);
    }

    /** Apaga a agenda no Google, revoga e apaga o token. Falha não sobe: fica para a próxima rodada do job. */
    void encerrar(Conexao c) {
        try {
            String token = decifrar(c);
            if (c.agendaId() != null) {
                google.apagarAgenda(google.renovar(token), c.agendaId());
                repositorio.apagarAgendaId(c.consultoriaId(), c.id(), c.tokenCifrado());
            }
            google.revogar(token);
            // O de leitura também, antes de remover a linha: depois dela a pessoa já pode conectar de novo, e a revogação
            // atingiria a conexão nova.
            revogarDasOutras(c);
            repositorio.remover(c.consultoriaId(), c.id(), c.tokenCifrado());
        } catch (GoogleCliente.Revogado e) {
            revogarDasOutras(c);
            repositorio.remover(c.consultoriaId(), c.id(), c.tokenCifrado());
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda não encerrado ({}).", motivo(e));
            if (repositorio.adiarEncerramento(c.consultoriaId(), c.id()) >= TENTATIVAS_DE_ENCERRAR) {
                // Desistindo: última chance de o token não continuar valendo no Google depois de apagado daqui.
                try {
                    revogarSemFalhar(decifrar(c));
                } catch (RuntimeException semChave) {
                    LOG.warn("Google Agenda não revogado ({}).", motivo(semChave));
                }
                revogarDasOutras(c);
                repositorio.remover(c.consultoriaId(), c.id(), c.tokenCifrado());
            }
        }
    }

    String decifrar(Conexao c) {
        return cifra.decifrar(c.consultoriaId(), c.tokenCifrado());
    }

    /** Para o job, depois de ele apagar do banco o que era das outras agendas. */
    void esquecerDasOutras(UUID conexaoId) {
        cache.esquecer(conexaoId);
    }

    String decifrarDasOutras(Conexao c) {
        return cifra.decifrar(c.consultoriaId(), c.outrasToken());
    }

    /** O token de leitura, se houver, antes de ele sair do banco; nada sobe para quem chamou. */
    void revogarDasOutras(Conexao c) {
        if (c.outrasToken() == null) {
            return;
        }
        try {
            revogarSemFalhar(decifrarDasOutras(c));
        } catch (RuntimeException semChave) {
            LOG.warn("Google Agenda não revogado ({}).", motivo(semChave));
        }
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

    /** Token guardado (ligado ou ainda encerrando): conectar por cima perderia o token e a agenda antigos. */
    private void exigirSemToken(Conexao c) {
        if (c.tokenCifrado() != null) {
            throw emUso(c.consultoriaId(), c.usuarioId());
        }
    }

    private GoogleAgendaException emUso(UUID consultoriaId, UUID usuarioId) {
        return erro(consultoriaId, usuarioId, HttpStatus.CONFLICT,
                "Já há uma conta do Google ligada ou ainda sendo desligada. Desconecte, aguarde terminar e tente de novo.",
                "GOOGLE_AGENDA_EM_USO");
    }

    private GoogleAgendaException recusado(UUID consultoriaId, UUID usuarioId) {
        return erro(consultoriaId, usuarioId, HttpStatus.UNPROCESSABLE_CONTENT,
                "O Google não confirmou a conexão. Tente conectar de novo.", "GOOGLE_AGENDA_RECUSADO");
    }

    /** A recusa com o código curto do registro, para a pessoa mandar ao suporte. */
    private GoogleAgendaException erro(UUID consultoriaId, UUID usuarioId, HttpStatus status, String mensagem,
                                       String codigo) {
        return new GoogleAgendaException(status, mensagem, codigo,
                repositorio.registrarErro(consultoriaId, usuarioId, codigo.replace("GOOGLE_AGENDA_", "")));
    }

    private static String codificar(String valor) {
        return URLEncoder.encode(valor, StandardCharsets.UTF_8);
    }
}
