package br.com.treinos.api.auth;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.plataforma.comum.web.ConflictException;
import br.com.plataforma.comum.web.ResourceNotFoundException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.dto.CadastroTreinadorRequest;
import br.com.treinos.api.integracao.TesteGratisNoCadastro;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.termos.Termos;
import br.com.treinos.api.web.Emails;
import br.com.treinos.api.web.Formatos;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

/**
 * Cadastro público de treinador ("Sou treinador, criar conta") em dois passos: {@link #solicitar} guarda o pedido em
 * {@code cadastro_pendente} e manda o link ao e-mail; {@link #confirmar}, com o código do link e a senha, cria a consultoria com a
 * configuração padrão (7.3), o usuário TREINADOR, as receitas padrão (9.6) e a sessão. Nada entra em {@code usuario} nem em
 * {@code consultoria} antes de o e-mail ser provado: a adoção do provisionamento da Central pelo e-mail depende disso. Com a integração
 * ligada, a mesma transação grava o teste grátis de 7 dias ({@link TesteGratisNoCadastro}).
 *
 * <p>Sem transação no topo, de propósito: o Hibernate lê a consultoria ao abrir a sessão, e as receitas ({@code @TenantId}) só
 * podem ser gravadas numa transação aberta depois que a consultoria existe e está no {@link TenantContext}. Se as receitas
 * falharem, a conta continua válida e o treinador cria as dele.</p>
 */
@Service
public class CadastroTreinadorService {

    private static final Logger LOG = LoggerFactory.getLogger(CadastroTreinadorService.class);

    private final CriacaoDeConta criacaoDeConta;
    private final ReceitaService receitas;
    private final AuthService authService;
    private final UsuarioRepository usuarios;
    private final CadastroPendenteRepositorio pendentes;
    private final LimiteTentativas limite;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final TesteGratisNoCadastro testeGratis;
    private final Auditoria auditoria;
    private final JsonMapper json;
    private final TransactionTemplate transacao;
    private final boolean aberto;
    private final boolean emailDeVerdade;
    private final Duration validade;
    private final String appUrl;
    private final String nomeApp;

    public CadastroTreinadorService(CriacaoDeConta criacaoDeConta, ReceitaService receitas, AuthService authService,
                                    UsuarioRepository usuarios, CadastroPendenteRepositorio pendentes, LimiteTentativas limite,
                                    ObjectProvider<EnviadorDeEmail> emails, TesteGratisNoCadastro testeGratis, Auditoria auditoria,
                                    JsonMapper json, PlatformTransactionManager transacoes,
                                    @Value("${treinos.cadastro.aberto:false}") boolean aberto,
                                    @Value("${plataforma.auth.email.habilitado:false}") boolean emailHabilitado,
                                    @Value("${plataforma.auth.email.provedor:log}") String provedor,
                                    @Value("${treinos.cadastro.aceita-provedor-log:false}") boolean aceitaProvedorLog,
                                    @Value("${treinos.cadastro.validade-horas:48}") int validadeHoras,
                                    @Value("${treinos.app-url}") String appUrl,
                                    @Value("${plataforma.auth.email.nome-app:Overtraining}") String nomeApp) {
        if (validadeHoras < 1 || validadeHoras > 720) {
            throw new IllegalArgumentException("treinos.cadastro.validade-horas deve ficar entre 1 e 720.");
        }
        this.criacaoDeConta = criacaoDeConta;
        this.receitas = receitas;
        this.authService = authService;
        this.usuarios = usuarios;
        this.pendentes = pendentes;
        this.limite = limite;
        this.emails = emails;
        this.testeGratis = testeGratis;
        this.auditoria = auditoria;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
        this.aberto = aberto;
        // O provedor "log" finge o envio: com ele ninguém receberia o link (só os testes o aceitam).
        this.emailDeVerdade = emailHabilitado
                && (aceitaProvedorLog || !"log".equals(provedor == null ? "" : provedor.strip().toLowerCase(Locale.ROOT)));
        this.validade = Duration.ofHours(validadeHoras);
        this.appUrl = appUrl.endsWith("/") ? appUrl.substring(0, appUrl.length() - 1) : appUrl;
        this.nomeApp = nomeApp == null || nomeApp.isBlank() ? "Overtraining" : nomeApp.replaceAll("[\\r\\n]+", " ").strip();
    }

    /** A variável {@code treinos.cadastro.aberto}: fechado, as rotas respondem 404. */
    public boolean aberto() {
        return aberto;
    }

    /** Há envio de e-mail de verdade; sem ele o pedido responde 503 e a configuração pública esconde o cadastro. */
    public boolean emailDisponivel() {
        return emailDeVerdade && emails.getIfAvailable() != null;
    }

    /** A variável {@code treinos.cadastro.validade-horas}: o prazo do link, o mesmo que o app escreve na tela. */
    public int validadeHoras() {
        return (int) validade.toHours();
    }

    /** O nome digitado no pedido, só para quem tem o código do link; não consome o pedido. */
    public String nomeDoPedido(String codigo) {
        return pendentes.nomeVigente(OpaqueTokenGenerator.hash(codigo.trim()), Instant.now())
                .orElseThrow(CadastroTreinadorService::linkInvalido);
    }

    /**
     * Guarda o pedido e manda o link, ou não faz nada: quem chama responde sempre o mesmo 202, para não dizer se o e-mail já tem
     * conta, tem convite da Central ou passou do limite. O limite por e-mail conta sempre; o teto do dia só conta o pedido que de
     * fato gravaria e enviaria, para quem pede e-mails que já têm conta não esgotar a cota de e-mails dos outros.
     */
    public void solicitar(CadastroTreinadorRequest request) {
        String email = Emails.normalizar(request.email());
        if (!limite.cadastroPorEmailCabe(email) || usuarios.existeTreinadorComEmail(email) || pendentes.conviteDaCentralPendente(email)) {
            return;
        }
        if (!limite.cadastroDoDiaCabe()) {
            LOG.warn("Teto diário de pedidos de cadastro atingido: pedido recebido sem envio.");
            return;
        }
        EnviadorDeEmail envio = emails.getIfAvailable();
        if (envio == null) {
            return;
        }
        String codigo = OpaqueTokenGenerator.gerar();
        // Uma instrução em autocommit: quando volta, o pedido já está gravado e o envio pode sair.
        pendentes.substituir(email, request.nomeConsultoria().trim(), request.nome().trim(),
                json.writeValueAsString(dadosDeCobranca(request)), OpaqueTokenGenerator.hash(codigo), Instant.now().plus(validade));
        EnviadorDeEmail.Mensagem mensagem = mensagem(email, appUrl + "/cadastro-confirmar#codigo=" + codigo);
        // Fora da requisição, como o "esqueci a senha": o tempo de resposta não depende do provedor.
        Thread.ofVirtual().name("cadastro-confirmacao-email").start(() -> {
            try {
                envio.enviar(mensagem);
            } catch (RuntimeException falha) {
                LOG.warn("Pedido de cadastro gravado, mas o e-mail de confirmação não foi enviado ({}).", falha.getClass().getSimpleName());
            }
        });
    }

    /**
     * Confirma o pedido pelo código do link e cria a conta, exatamente como o cadastro direto fazia. Código inexistente, vencido,
     * usado, de e-mail que já tem conta ou que perdeu a corrida dão a mesma resposta; e-mail com convite da Central não usado não
     * cria nada (a pessoa usa o convite da contratação).
     */
    public AuthService.Sessao confirmar(String codigo, String senha) {
        String hash = OpaqueTokenGenerator.hash(codigo.trim());
        Desfecho desfecho;
        try {
            desfecho = transacao.execute(status -> {
                var pedido = pendentes.travarVigente(hash, Instant.now()).orElse(null);
                if (pedido == null) {
                    return Desfecho.invalido();
                }
                if (usuarios.existeTreinadorComEmail(pedido.email())) {
                    pendentes.apagar(pedido.id());
                    return Desfecho.invalido();
                }
                if (pendentes.conviteDaCentralPendente(pedido.email())) {
                    pendentes.apagar(pedido.id());
                    return new Desfecho(null, true);
                }
                // Na mesma transação: sem o teste local e o pedido à Central a conta não nasce (só com a integração ligada).
                var cobranca = pedido.dadosCobranca() == null ? null
                        : json.readValue(pedido.dadosCobranca(), TesteGratisNoCadastro.DadosDeCobranca.class);
                String telefone = cobranca != null ? cobranca.whatsapp() : null;
                Usuario criado = criacaoDeConta.criarTreinador(pedido.nomeConsultoria(), pedido.nome(), pedido.email(), senha, telefone);
                // O aceite (a caixa que a confirmação exige) é agora: o mesmo instante vai a aceite_termo e à Central.
                Instant agora = Instant.now().truncatedTo(ChronoUnit.SECONDS);
                pendentes.gravarAceite(criado.getConsultoriaId(), criado.getId(), Termos.VERSAO, agora);
                auditoria.termosAceitosNoCadastro(criado);
                testeGratis.registrar(criado.getConsultoriaId(), pedido.nome(), pedido.email(), agora, cobranca);
                pendentes.apagar(pedido.id());
                return new Desfecho(criado, false);
            });
        } catch (ConflictException corrida) {
            // CriacaoDeConta recusou: o e-mail já é treinador (existeTreinadorComEmail). É conferência, não índice: desde a V146 nada no
            // banco impede dois treinadores com o mesmo e-mail, então duas confirmações simultâneas ainda podem criar os dois.
            throw linkInvalido();
        }
        if (desfecho != null && desfecho.conviteDaCentral()) {
            throw new ConflictException("Este e-mail tem uma contratação em andamento. Use o convite enviado a ele.",
                    "CADASTRO_CONVITE_DA_CONTRATACAO");
        }
        if (desfecho == null || desfecho.usuario() == null) {
            throw linkInvalido();
        }
        Usuario usuario = desfecho.usuario();
        TenantContext.executarComo(usuario.getConsultoriaId(), () -> {
            receitas.garantirPadrao();
            return null;
        });
        return authService.sessaoNova(usuario);
    }

    /**
     * Os dados de cobrança na forma do contrato 6.8, depois do {@code @Valid} (o formato já foi conferido, então nada aqui lança):
     * complemento vazio vira nulo.
     */
    static TesteGratisNoCadastro.DadosDeCobranca dadosDeCobranca(CadastroTreinadorRequest r) {
        String complemento = r.complemento() == null || r.complemento().isBlank() ? null : r.complemento().strip();
        return new TesteGratisNoCadastro.DadosDeCobranca(Formatos.telefone(r.whatsapp()), r.tipoPessoa(),
                Formatos.documento(r.tipoPessoa(), r.documento()), r.nomeCobranca().strip(), Formatos.cep(r.cep()), r.logradouro().strip(),
                r.numero().strip(), complemento, r.bairro().strip(), r.cidade().strip(), Formatos.uf(r.uf()));
    }

    private record Desfecho(Usuario usuario, boolean conviteDaCentral) {
        static Desfecho invalido() {
            return new Desfecho(null, false);
        }
    }

    private static ResourceNotFoundException linkInvalido() {
        return new ResourceNotFoundException("Link inválido ou vencido. Faça o cadastro de novo.", "CADASTRO_LINK_INVALIDO");
    }

    /** Texto fixo, só com o nome do app e o link: nada que a pessoa digitou no formulário vai para o e-mail de um terceiro. */
    private EnviadorDeEmail.Mensagem mensagem(String para, String link) {
        String assunto = "Confirme seu e-mail - " + nomeApp;
        String texto = "Recebemos um pedido para criar uma conta de treinador no " + nomeApp + " com este e-mail.\n\n"
                + "Para confirmar e definir sua senha, abra o link abaixo. Ele vale por " + validade.toHours() + " horas.\n\n"
                + link + "\n\nSe não foi você, ignore este e-mail: nenhuma conta será criada.";
        String html = "<!doctype html><html><body style=\"font-family:sans-serif\"><p>Recebemos um pedido para criar uma conta de "
                + "treinador no " + escapar(nomeApp) + " com este e-mail.</p><p>Para confirmar e definir sua senha, abra o link abaixo. "
                + "Ele vale por " + validade.toHours() + " horas.</p><p><a href=\"" + escapar(link) + "\">Confirmar meu e-mail</a></p>"
                + "<p>Se não foi você, ignore este e-mail: nenhuma conta será criada.</p></body></html>";
        return new EnviadorDeEmail.Mensagem(para, assunto, texto, html);
    }

    private static String escapar(String texto) {
        return texto.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
}
