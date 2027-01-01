package br.com.treinos.api.vitrine;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.plataforma.comum.web.ApiError.FieldError;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.OQueRetirar;
import br.com.treinos.api.web.Emails;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.BiFunction;

/**
 * Retirar a avaliação, as fotos de antes e depois ou as duas sem entrar no app, por link enviado ao e-mail de acesso, para quem está com
 * o acesso desativado. O link vale uma confirmação, por 7 dias, e só enquanto o usuário segue sem acesso. O banco guarda só o hash;
 * token, e-mail e nome não vão a log nem auditoria, e a avaliação continua fora da auditoria.
 */
@Service
public class RetiradaPorLinkService {

    static final Duration VALIDADE = Duration.ofDays(7);
    static final String INVALIDO = "Este link não vale mais. Peça outro nesta página.";
    private static final Logger LOG = LoggerFactory.getLogger(RetiradaPorLinkService.class);

    private final AvaliacaoDaConsultoriaRepository avaliacoes;
    private final VitrineResultadoRepository resultados;
    private final AlunoRepository alunos;
    private final UsuarioRepository usuarios;
    private final ConsultoriaRepository consultorias;
    private final VitrinePublicaRepositorio links;
    private final Auditoria auditoria;
    private final LimiteTentativas limite;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final TransactionTemplate transacao;
    private final String appUrl;

    public RetiradaPorLinkService(AvaliacaoDaConsultoriaRepository avaliacoes, VitrineResultadoRepository resultados,
                                  AlunoRepository alunos, UsuarioRepository usuarios, ConsultoriaRepository consultorias,
                                  VitrinePublicaRepositorio links, Auditoria auditoria, LimiteTentativas limite,
                                  ObjectProvider<EnviadorDeEmail> emails, PlatformTransactionManager transacoes,
                                  @Value("${treinos.app-url}") String appUrl) {
        this.avaliacoes = avaliacoes;
        this.resultados = resultados;
        this.alunos = alunos;
        this.usuarios = usuarios;
        this.consultorias = consultorias;
        this.links = links;
        this.auditoria = auditoria;
        this.limite = limite;
        this.emails = emails;
        this.transacao = new TransactionTemplate(transacoes);
        this.appUrl = appUrl.replaceAll("/+$", "");
    }

    /** Na transação de quem desativa o acesso: o link nasce junto e o e-mail só sai depois do commit. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void aoDesativar(UUID alunoId, String email) {
        EnviadorDeEmail envio = emails.getIfAvailable();
        if (envio == null) {
            return;
        }
        preparar(alunoId, email).ifPresent(mensagem -> TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        emSegundoPlano(() -> envio.enviar(mensagem));
                    }
                }));
    }

    /** O "sim" das fotos é confirmado no e-mail de acesso. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void avisarAutorizacaoDasFotos(Aluno aluno) {
        EnviadorDeEmail envio = emails.getIfAvailable();
        Usuario usuario = aluno.getUsuarioId() == null ? null : usuarios.findById(aluno.getUsuarioId()).orElse(null);
        // Ligar e desligar as fotos várias vezes não enche a caixa do aluno.
        if (envio == null || usuario == null || !limite.avisoDeFotosCabe(aluno.getId())) {
            return;
        }
        String consultoria = consultorias.findById(TenantContext.get()).map(Consultoria::getNome).orElse("")
                .replaceAll("[\\r\\n]+", " ").strip();
        String texto = "Suas fotos foram liberadas para aparecer na página pública da consultoria " + consultoria
                + ". Para retirar, entre no aplicativo e abra a Página da consultoria. Se não foi você, troque a sua senha e fale com a sua equipe.";
        EnviadorDeEmail.Mensagem mensagem = new EnviadorDeEmail.Mensagem(usuario.getEmail(), "Fotos liberadas na página - " + consultoria,
                texto, "<!doctype html><html><body style=\"font-family:sans-serif\"><p>" + escapar(texto) + "</p></body></html>");
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                emSegundoPlano(() -> envio.enviar(mensagem));
            }
        });
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void revogar(UUID alunoId) {
        links.revogarLink(TenantContext.get(), alunoId);
    }

    /**
     * O pedido da página pública. Tudo roda fora da thread da requisição: a resposta e o tempo dela são os mesmos, exista o e-mail ou
     * não. O mesmo e-mail pode ter conta em várias consultorias: sai uma mensagem por consultoria, e a falha numa não cala as outras.
     */
    public void pedirLink(String email) {
        EnviadorDeEmail envio = emails.getIfAvailable();
        if (envio == null) {
            return;
        }
        String normalizado = Emails.normalizar(email);
        emSegundoPlano(() -> {
            if (!limite.retiradaPorEmailCabe(normalizado)) {
                return;
            }
            for (Usuario u : usuarios.buscarTodosPorEmail(normalizado)) {
                if (u.getPapel() == Papel.ALUNO && !u.isAtivo() && u.getAlunoId() != null) {
                    tentar(() -> TenantContext.executarComo(u.getConsultoriaId(),
                            () -> transacao.execute(s -> preparar(u.getAlunoId(), u.getEmail()))).ifPresent(envio::enviar));
                }
            }
        });
    }

    /** O que a página oferece: só lê. */
    public OQueRetirar consultar(String token) {
        return comOLink(token, (consultoriaId, hash) -> {
            OQueRetirar tem = oQueTem(semAcesso(consultoriaId, hash));
            if (!tem.avaliacao() && !tem.fotos()) {
                throw invalido();
            }
            return tem;
        });
    }

    /** O botão da página. Link errado, vencido, trocado ou já usado dão o mesmo 404. */
    public void retirar(String token, boolean avaliacao, boolean fotos) {
        comOLink(token, (consultoriaId, hash) -> {
            apagar(consultoriaId, hash, avaliacao, fotos);
            return null;
        });
    }

    private <T> T comOLink(String token, BiFunction<UUID, String, T> acao) {
        String hash = OpaqueTokenGenerator.hash(token);
        UUID consultoriaId = links.consultoriaDaRetirada(hash).orElseThrow(RetiradaPorLinkService::invalido);
        return TenantContext.executarComo(consultoriaId, () -> transacao.execute(s -> acao.apply(consultoriaId, hash)));
    }

    /** O aluno do link, travado e ainda sem acesso. */
    private Aluno semAcesso(UUID consultoriaId, String hash) {
        UUID alunoId = links.alunoDoLink(consultoriaId, hash, Instant.now()).orElseThrow(RetiradaPorLinkService::invalido);
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(RetiradaPorLinkService::invalido);
        if (aluno.getUsuarioId() == null || usuarios.findById(aluno.getUsuarioId()).filter(u -> !u.isAtivo()).isEmpty()) {
            throw invalido();
        }
        return aluno;
    }

    private void apagar(UUID consultoriaId, String hash, boolean avaliacao, boolean fotos) {
        Aluno aluno = semAcesso(consultoriaId, hash);
        UUID alunoId = aluno.getId();
        // Gasta sob a trava do aluno: dois cliques não retiram duas vezes. A recusa abaixo desfaz junto.
        if (links.gastarLink(consultoriaId, hash, Instant.now()) == 0) {
            throw invalido();
        }
        boolean apagou = avaliacao && avaliacoes.apagarDoAluno(alunoId) > 0;
        if (fotos && aluno.getFotosNaPaginaEm() != null) {
            aluno.definirFotosNaPagina(null, false);
            alunos.flush();
            resultados.apagarDoAluno(alunoId);
            auditoria.registrarDoSistema(consultoriaId, "FOTOS_NA_PAGINA_REVOGADAS", "ALUNO", alunoId,
                    AvaliacaoDoAlunoService.RESUMO_FOTOS_RETIRADAS);
            apagou = true;
        }
        if (!apagou) {
            throw new ValidacaoException("Marque o que retirar.", "RETIRADA_SEM_ESCOLHA",
                    List.of(new FieldError("avaliacao", "Marque a avaliação, as fotos ou as duas.")));
        }
    }

    private OQueRetirar oQueTem(Aluno aluno) {
        return new OQueRetirar(avaliacoes.findByAlunoId(aluno.getId()).isPresent(), aluno.getFotosNaPaginaEm() != null);
    }

    /** Vazio = nada a retirar. Roda dentro da consultoria e de uma transação; o link novo invalida o anterior. */
    private Optional<EnviadorDeEmail.Mensagem> preparar(UUID alunoId, String email) {
        OQueRetirar tem = alunos.findById(alunoId).map(this::oQueTem).orElse(new OQueRetirar(false, false));
        if (!tem.avaliacao() && !tem.fotos()) {
            return Optional.empty();
        }
        String token = OpaqueTokenGenerator.gerar();
        links.guardarLink(TenantContext.get(), alunoId, OpaqueTokenGenerator.hash(token), Instant.now().plus(VALIDADE));
        String consultoria = consultorias.findById(TenantContext.get()).map(Consultoria::getNome).orElse("")
                .replaceAll("[\\r\\n]+", " ").strip();
        return Optional.of(mensagem(email, consultoria, tem, appUrl + "/retirar-avaliacao#codigo=" + token));
    }

    /** Sem "responder para": a resposta levaria o link a um endereço da consultoria. */
    private static EnviadorDeEmail.Mensagem mensagem(String para, String consultoria, OQueRetirar tem, String link) {
        String oQue = !tem.fotos() ? "a sua avaliação"
                : !tem.avaliacao() ? "as fotos que você autorizou" : "a sua avaliação, as fotos que você autorizou ou as duas";
        String abertura = "Você está sem acesso ao aplicativo da consultoria " + consultoria + ". Sem entrar nele, você pode retirar "
                + oQue + ". Enquanto não retirar, continua como está. Para retirar, abra o link:";
        String fecho = "O link vale por " + VALIDADE.toDays() + " dias, só pode ser usado uma vez e é só seu: não encaminhe este "
                + "e-mail. Se não quiser retirar, ignore esta mensagem.";
        String html = "<!doctype html><html><body style=\"font-family:sans-serif\"><p>" + escapar(abertura) + "</p><p><a href=\""
                + escapar(link) + "\">Retirar avaliação ou fotos</a></p><p>" + escapar(fecho) + "</p></body></html>";
        return new EnviadorDeEmail.Mensagem(para, "Retirar avaliação ou fotos - " + consultoria,
                abertura + "\n\n" + link + "\n\n" + fecho, html);
    }

    private static void tentar(Runnable envio) {
        try {
            envio.run();
        } catch (RuntimeException falha) {
            LOG.warn("Link de retirada não enviado ({}).", falha.getClass().getSimpleName());
        }
    }

    private static void emSegundoPlano(Runnable envio) {
        Thread.ofVirtual().name("retirada-avaliacao").start(() -> tentar(envio));
    }

    private static String escapar(String texto) {
        return texto.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    private static NaoEncontradoException invalido() {
        return new NaoEncontradoException(INVALIDO);
    }
}
