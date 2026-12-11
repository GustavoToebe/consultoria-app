package br.com.treinos.api.integracao;

import br.com.plataforma.comum.auth.JwtService;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.dto.LoginResponse;
import br.com.treinos.api.auth.dto.UsuarioResumo;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.MarcaPublica;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.security.SessaoDeSuporte;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/**
 * Código de suporte da Central (contrato v1, 5.4): a Central pede o código para um operador; o app guarda só o hash, por 2
 * minutos, e devolve o link da tela pública {@code /suporte} com o código no fragmento. A troca (rota pública, limitada por IP)
 * consome o código uma vez só e devolve o JWT de suporte do próprio app, de 30 minutos e sem refresh ({@link SessaoDeSuporte}).
 * A sessão age como o usuário técnico "Suporte da Central" da consultoria (criado na primeira troca, perfil Administrador) e
 * toda ação dela vai para a auditoria com o operador ({@code auditoria.suporte_id}); o motivo fica em {@code suporte_codigo} e
 * nunca vai a log. Instância bloqueada continua aceita (contrato).
 */
@Service
public class SuporteService {

    /** O que a Central recebe (201). {@code expiraEm} em ISO-8601, lido pelo {@code Instant.parse} dela. */
    public record Codigo(String codigo, String urlAcesso, Instant expiraEm) {
        @Override
        public String toString() {
            return "Codigo[expiraEm=" + expiraEm + "]";
        }
    }

    static final String CODIGO_INVALIDO = "Código de suporte inválido ou vencido. Peça outro na Central.";

    private final SuporteRepositorio suportes;
    private final IntegracaoRepositorio integracao;
    private final ContaLocalRepositorio contas;
    private final ConsultoriaRepository consultorias;
    private final JwtService jwt;
    private final Auditoria auditoria;
    private final String appUrl;

    public SuporteService(SuporteRepositorio suportes, IntegracaoRepositorio integracao, ContaLocalRepositorio contas,
                          ConsultoriaRepository consultorias, JwtService jwt, Auditoria auditoria,
                          @Value("${treinos.app-url}") String appUrl) {
        this.suportes = suportes;
        this.integracao = integracao;
        this.contas = contas;
        this.consultorias = consultorias;
        this.jwt = jwt;
        this.auditoria = auditoria;
        this.appUrl = appUrl.endsWith("/") ? appUrl.substring(0, appUrl.length() - 1) : appUrl;
    }

    /** Instância = consultoria que veio da Central (tem linha em {@code direitos_locais}), como na consulta e no consumo. */
    @Transactional
    public Codigo emitir(UUID consultoriaId, String operadorId, String operadorNome, String operadorEmail, String motivo) {
        if (integracao.consultoria(consultoriaId).isEmpty() || contas.direitos(consultoriaId).isEmpty()) {
            throw IntegracaoException.instanciaNaoEncontrada();
        }
        String codigo = OpaqueTokenGenerator.gerar();
        Instant expiraEm = Instant.now().plus(SessaoDeSuporte.VALIDADE_DO_CODIGO).truncatedTo(ChronoUnit.SECONDS);
        suportes.criar(UUID.randomUUID(), consultoriaId, OpaqueTokenGenerator.hash(codigo), vazioComoNulo(operadorId),
                operadorNome.strip(), operadorEmail.strip(), motivo.strip(), expiraEm);
        return new Codigo(codigo, appUrl + "/suporte#codigo=" + URLEncoder.encode(codigo, StandardCharsets.UTF_8), expiraEm);
    }

    /**
     * Consome o código, audita a entrada e emite o token numa transação só: se a auditoria falha, o código volta a valer e nenhum
     * token sai. Código inexistente, já usado ou vencido: o mesmo 404.
     */
    @Transactional
    public LoginResponse trocar(String codigo) {
        var sessao = suportes.consumir(OpaqueTokenGenerator.hash(codigo.strip()), SessaoDeSuporte.VALIDADE)
                .orElseThrow(() -> new NaoEncontradoException(CODIGO_INVALIDO));
        var consultoria = consultorias.findById(sessao.consultoriaId()).orElseThrow(() -> new NaoEncontradoException(CODIGO_INVALIDO));
        UUID tecnico = suportes.usuarioTecnico(sessao.consultoriaId());
        auditoria.registrarDoSuporte(sessao.consultoriaId(), tecnico, sessao.id(), Auditoria.SUPORTE_INICIADO, "SUPORTE", sessao.id(),
                "Entrou em modo suporte pela Central.");
        // Operador e motivo não vão ao token (os claims são legíveis e viajam em todo Authorization): ficam só em suporte_codigo.
        String token = jwt.emitirSuporte(sessao.id().toString(), SessaoDeSuporte.VERSAO, "central", "ver suporte_codigo",
                SessaoDeSuporte.VALIDADE);
        return new LoginResponse(token, SessaoDeSuporte.VALIDADE.toSeconds(), null,
                usuario(sessao, tecnico), MarcaPublica.de(consultoria));
    }

    /** "Sair" do suporte: a sessão deixa de valer na hora (o token é recusado na próxima requisição). */
    @Transactional
    public void encerrar(UsuarioAutenticado eu) {
        if (!eu.suporte()) {
            throw new NaoEncontradoException("Sessão de suporte não encontrada.");
        }
        auditoria.registrarEvento(Auditoria.SUPORTE_ENCERRADO, "SUPORTE", eu.suporteId(), "Saiu do modo suporte.");
        suportes.encerrar(eu.suporteId());
    }

    /** Usuário que a sessão de suporte mostra ({@code GET /eu}); vazio se a sessão acabou no meio da requisição. */
    public java.util.Optional<SuporteRepositorio.Sessao> sessao(UsuarioAutenticado eu) {
        return eu.suporte() ? suportes.ativa(eu.suporteId(), SessaoDeSuporte.VALIDADE) : java.util.Optional.empty();
    }

    /** O usuário técnico da consultoria, mostrado com o nome do operador da sessão. */
    public static UsuarioResumo usuario(SuporteRepositorio.Sessao sessao, UUID tecnicoId) {
        return new UsuarioResumo(tecnicoId, "Suporte — " + sessao.operadorNome(), sessao.operadorEmail(), Papel.TREINADOR.name(), null);
    }

    private static String vazioComoNulo(String valor) {
        return valor == null || valor.isBlank() ? null : valor.strip();
    }
}
