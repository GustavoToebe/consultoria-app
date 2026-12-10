package br.com.treinos.api.auth;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.plataforma.comum.auth.RedefinicaoDeSenha;
import br.com.plataforma.comum.auth.RedefinicaoProperties;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.web.Emails;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

/**
 * "Esqueci a senha" de treinador e aluno (mesma tabela {@code usuario}). Token, prazo, limites, MFA e sessões são do
 * {@link RedefinicaoDeSenha} da plataforma; aqui ficam só a busca da conta pelo e-mail, a regra de senha do app e a gravação do
 * hash. Chamar fora de transação: o módulo abre a dele e encerra as sessões depois do commit.
 *
 * <p>A busca por e-mail roda numa thread solta do módulo (sem requisição nem tenant): conta sem senha (convite ainda não
 * aceito) ou inativa não recebe nada, igual a e-mail que não existe.
 *
 * <p>O e-mail pode ter uma conta em cada consultoria (V146). Com uma conta, tudo como antes. Com várias, cada conta ganha o seu
 * link (token do módulo pelo {@code emitirConvite}, que o {@code redefinir} aceita igual e que o app não usa para mais nada) e sai
 * um e-mail só, com um link por conta rotulado "Aluno em X" / "Treinador em Y"; a busca devolve vazio para o módulo não mandar
 * outro. O limite do pedido, o despacho fora da requisição e o 202 continuam do módulo.
 *
 * <p>Redefinir também apaga os tokens de push do usuário, como as outras trocas de senha: o aparelho precisa ligar o aviso de
 * novo. Isso roda só depois de o módulo gravar a senha e encerrar as sessões, e uma falha ao apagar só fica no log (pela
 * classe do erro): nunca desfaz a redefinição nem impede o encerramento das sessões.
 */
@Service
public class RedefinicaoSenhaService {

    private static final Logger LOG = LoggerFactory.getLogger(RedefinicaoSenhaService.class);

    /** Quem teve a senha gravada nesta redefinição (só os ids), para apagar os tokens de push depois. */
    private record Redefinido(UUID consultoriaId, UUID usuarioId) { }

    private final ObjectProvider<RedefinicaoDeSenha> redefinicao;
    private final UsuarioRepository usuarios;
    private final Auditoria auditoria;
    private final PushService push;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final ObjectProvider<RedefinicaoProperties> propriedades;
    private final ConsultoriaRepository consultorias;
    private final String nomeApp;

    public RedefinicaoSenhaService(ObjectProvider<RedefinicaoDeSenha> redefinicao, UsuarioRepository usuarios, Auditoria auditoria,
                                   PushService push, ObjectProvider<EnviadorDeEmail> emails,
                                   ObjectProvider<RedefinicaoProperties> propriedades, ConsultoriaRepository consultorias,
                                   @Value("${plataforma.auth.email.nome-app:Overtraining}") String nomeApp) {
        this.redefinicao = redefinicao;
        this.usuarios = usuarios;
        this.auditoria = auditoria;
        this.push = push;
        this.emails = emails;
        this.propriedades = propriedades;
        this.consultorias = consultorias;
        this.nomeApp = nomeApp == null || nomeApp.isBlank() ? "Overtraining" : nomeApp.replaceAll("[\r\n]+", " ").strip();
    }

    public void solicitar(String email, String ip) {
        modulo().solicitar(Emails.normalizar(email), ip, this::contaPorEmail);
    }

    public void redefinir(String token, String novaSenha, String codigoMfa, String ip) {
        AtomicReference<Redefinido> redefinido = new AtomicReference<>();
        modulo().redefinir(token, novaSenha, codigoMfa, ip, this::validarSenha,
                (sujeito, novoHash) -> redefinido.set(gravar(sujeito, novoHash)));
        // Aqui a senha nova já foi gravada (commit) e as sessões já caíram: só então os tokens de push saem.
        Redefinido quem = redefinido.get();
        if (quem != null) {
            try {
                push.apagarDoUsuario(quem.consultoriaId(), quem.usuarioId());
            } catch (RuntimeException e) {
                LOG.warn("Tokens de push não apagados na redefinição de senha ({}).", e.getClass().getSimpleName());
            }
        }
    }

    private RedefinicaoDeSenha modulo() {
        RedefinicaoDeSenha modulo = redefinicao.getIfAvailable();
        if (modulo == null) {
            throw new RedefinicaoIndisponivelException();
        }
        return modulo;
    }

    private Optional<RedefinicaoDeSenha.Conta> contaPorEmail(String email) {
        List<Usuario> contas = usuarios.buscarTodosPorEmail(email).stream().filter(u -> u.isAtivo() && u.getSenhaHash() != null).toList();
        if (contas.size() > 1) {
            enviarUmLinkPorConta(contas);
            return Optional.empty();
        }
        return contas.stream().findFirst().map(u -> new RedefinicaoDeSenha.Conta(u.getId().toString(), u.getEmail()));
    }

    /**
     * Roda na thread do despacho do módulo, já depois do limite do pedido. Uma falha aqui fica só no log do módulo (pela classe do
     * erro), como a do e-mail de uma conta. Texto fixo: o rótulo de cada link leva só o papel e o nome da consultoria.
     */
    private void enviarUmLinkPorConta(List<Usuario> contas) {
        RedefinicaoDeSenha modulo = modulo();
        RedefinicaoProperties config = propriedades.getObject();
        EnviadorDeEmail envio = emails.getObject();
        StringBuilder texto = new StringBuilder();
        StringBuilder html = new StringBuilder();
        for (Usuario conta : contas) {
            String link = config.urlBase() + "#token=" + modulo.emitirConvite(conta.getId().toString(), config.prazo());
            String rotulo = (conta.getPapel() == Papel.TREINADOR ? "Treinador em " : "Aluno em ") + consultorias.findById(conta.getConsultoriaId())
                    .map(Consultoria::getNome).orElse("").replaceAll("[\r\n]+", " ").strip();
            texto.append(rotulo).append(":\n").append(link).append("\n\n");
            html.append("<p>").append(escapar(rotulo)).append(":<br><a href=\"").append(escapar(link)).append("\">").append(escapar(link))
                    .append("</a></p>");
        }
        long minutos = Math.max(1, config.prazo().toMinutes());
        String abertura = "Recebemos um pedido para redefinir a sua senha no " + nomeApp + ". Este e-mail tem mais de uma conta: abra o link "
                + "da conta que quer redefinir. Cada link vale por " + minutos + " minutos e só pode ser usado uma vez.";
        String fecho = "Se você não fez este pedido, ignore esta mensagem: as suas senhas continuam as mesmas.";
        envio.enviar(new EnviadorDeEmail.Mensagem(contas.get(0).getEmail(), "Redefinição de senha - " + nomeApp,
                abertura + "\n\n" + texto + fecho,
                "<p>" + escapar(abertura) + "</p>" + html + "<p>" + escapar(fecho) + "</p>"));
    }

    private static String escapar(String texto) {
        return texto.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }

    private void validarSenha(String sujeito, String novaSenha) {
        String email = usuarios.findById(UUID.fromString(sujeito)).map(Usuario::getEmail).orElse("");
        RegrasSenha.validar(novaSenha, email);
    }

    private Redefinido gravar(String sujeito, String novoHash) {
        Usuario usuario = usuarios.buscarParaAlterar(UUID.fromString(sujeito))
                .orElseThrow(() -> new IllegalStateException("Conta da redefinição não encontrada."));
        usuario.trocarSenha(novoHash);
        usuarios.saveAndFlush(usuario);
        auditoria.senhaRedefinida(usuario);
        return new Redefinido(usuario.getConsultoriaId(), usuario.getId());
    }
}
