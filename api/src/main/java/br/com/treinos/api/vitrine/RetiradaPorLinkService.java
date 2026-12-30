package br.com.treinos.api.vitrine;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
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
import br.com.treinos.api.web.Emails;
import br.com.treinos.api.web.NaoEncontradoException;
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
import java.util.Optional;
import java.util.UUID;

/**
 * Retirar a avaliação (e as fotos de antes e depois) sem entrar no app, por link enviado ao e-mail de acesso, para quem está com o
 * acesso desativado. O link vale uma vez, por 7 dias, e só enquanto o usuário segue sem acesso. O banco guarda só o hash; token,
 * e-mail e nome não vão a log nem auditoria, e a avaliação continua fora da auditoria.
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
    private final VitrinePublicaRepositorio busca;
    private final Auditoria auditoria;
    private final LimiteTentativas limite;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final TransactionTemplate transacao;
    private final String appUrl;

    public RetiradaPorLinkService(AvaliacaoDaConsultoriaRepository avaliacoes, VitrineResultadoRepository resultados,
                                  AlunoRepository alunos, UsuarioRepository usuarios, ConsultoriaRepository consultorias,
                                  VitrinePublicaRepositorio busca, Auditoria auditoria, LimiteTentativas limite,
                                  ObjectProvider<EnviadorDeEmail> emails, PlatformTransactionManager transacoes,
                                  @Value("${treinos.app-url}") String appUrl) {
        this.avaliacoes = avaliacoes;
        this.resultados = resultados;
        this.alunos = alunos;
        this.usuarios = usuarios;
        this.consultorias = consultorias;
        this.busca = busca;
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

    @Transactional(propagation = Propagation.MANDATORY)
    public void revogar(UUID alunoId) {
        avaliacoes.guardarLink(alunoId, null, null);
    }

    /**
     * O pedido da página pública. Tudo roda fora da thread da requisição: a resposta e o tempo dela são os mesmos, exista o e-mail ou
     * não. O mesmo e-mail pode ter conta em várias consultorias: sai uma mensagem por consultoria.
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
                    TenantContext.executarComo(u.getConsultoriaId(),
                            () -> transacao.execute(s -> preparar(u.getAlunoId(), u.getEmail()))).ifPresent(envio::enviar);
                }
            }
        });
    }

    /** O botão da página. Link errado, vencido, trocado ou já usado dão o mesmo 404. */
    public void retirar(String token) {
        String hash = OpaqueTokenGenerator.hash(token);
        UUID consultoriaId = busca.consultoriaDaRetirada(hash).orElseThrow(RetiradaPorLinkService::invalido);
        TenantContext.executarComo(consultoriaId, () -> {
            transacao.executeWithoutResult(s -> apagar(consultoriaId, hash));
            return null;
        });
    }

    private void apagar(UUID consultoriaId, String hash) {
        UUID alunoId = avaliacoes.alunoDoLink(hash, Instant.now()).orElseThrow(RetiradaPorLinkService::invalido);
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(RetiradaPorLinkService::invalido);
        // Relido sob a trava do aluno: dois cliques não retiram duas vezes.
        boolean semAcesso = aluno.getUsuarioId() != null
                && usuarios.findById(aluno.getUsuarioId()).filter(u -> !u.isAtivo()).isPresent();
        if (!semAcesso || avaliacoes.alunoDoLink(hash, Instant.now()).isEmpty()) {
            throw invalido();
        }
        avaliacoes.apagarDoAluno(alunoId);
        if (aluno.getFotosNaPaginaEm() != null) {
            aluno.definirFotosNaPagina(null, false);
            alunos.flush();
            resultados.apagarDoAluno(alunoId);
            auditoria.registrarDoSistema(consultoriaId, "FOTOS_NA_PAGINA_REVOGADAS", "ALUNO", alunoId,
                    "Retirou as fotos da página pelo link do e-mail.");
        }
    }

    /** Vazio = o aluno não tem avaliação. Roda dentro da consultoria e de uma transação; o link novo invalida o anterior. */
    private Optional<EnviadorDeEmail.Mensagem> preparar(UUID alunoId, String email) {
        String token = OpaqueTokenGenerator.gerar();
        if (avaliacoes.guardarLink(alunoId, OpaqueTokenGenerator.hash(token), Instant.now().plus(VALIDADE)) == 0) {
            return Optional.empty();
        }
        String consultoria = consultorias.findById(TenantContext.get()).map(Consultoria::getNome).orElse("")
                .replaceAll("[\\r\\n]+", " ").strip();
        return Optional.of(mensagem(email, consultoria, appUrl + "/retirar-avaliacao#codigo=" + token));
    }

    /** Sem "responder para": a resposta levaria o link a um endereço da consultoria. */
    private static EnviadorDeEmail.Mensagem mensagem(String para, String consultoria, String link) {
        String abertura = "Você avaliou a consultoria " + consultoria + " e está sem acesso ao aplicativo. A sua avaliação continua "
                + "guardada. Se quiser retirá-la, junto com as imagens de antes e depois feitas com as suas fotos, abra o link:";
        String fecho = "O link vale por " + VALIDADE.toDays() + " dias, só pode ser usado uma vez e é só seu: não encaminhe este "
                + "e-mail. Se não quiser retirar, ignore esta mensagem.";
        String html = "<!doctype html><html><body style=\"font-family:sans-serif\"><p>" + escapar(abertura) + "</p><p><a href=\""
                + escapar(link) + "\">Retirar a minha avaliação</a></p><p>" + escapar(fecho) + "</p></body></html>";
        return new EnviadorDeEmail.Mensagem(para, "Retirar a sua avaliação - " + consultoria, abertura + "\n\n" + link + "\n\n" + fecho,
                html);
    }

    private static void emSegundoPlano(Runnable envio) {
        Thread.ofVirtual().name("retirada-avaliacao").start(() -> {
            try {
                envio.run();
            } catch (RuntimeException falha) {
                LOG.warn("Link de retirada não enviado ({}).", falha.getClass().getSimpleName());
            }
        });
    }

    private static String escapar(String texto) {
        return texto.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    private static NaoEncontradoException invalido() {
        return new NaoEncontradoException(INVALIDO);
    }
}
