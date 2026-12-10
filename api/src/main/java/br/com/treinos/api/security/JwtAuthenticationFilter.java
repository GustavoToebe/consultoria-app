package br.com.treinos.api.security;

import br.com.plataforma.comum.auth.Autenticador;
import br.com.plataforma.comum.auth.JwtService;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.integracao.AcessoPorDireitos;
import br.com.treinos.api.integracao.SuporteRepositorio;
import br.com.treinos.api.tenant.TenantContext;
import br.com.plataforma.comum.web.UnauthorizedException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import br.com.treinos.api.equipe.PermissoesDoUsuario;

/**
 * Valida o Bearer, carrega o usuário ativo com a mesma versão de credenciais e preenche o {@link TenantContext} com a
 * consultoria <b>do banco</b> (nunca do token nem do corpo). Token inválido não autentica: a rota protegida responde
 * 401. O contexto é limpo no {@code finally}, mesmo com exceção.
 * <p>
 * Rota pública ({@link SecurityConfig#rotaPublica}) ignora o Bearer: aceitar convite, entrar ou se cadastrar num navegador
 * que guarda a sessão de outra conta (ou de outra consultoria) não pode agir nem ser auditado em nome dela. A sessão antiga
 * não é revogada (é de outra pessoa ou de outro acesso da mesma); o app troca os tokens pelos da resposta.
 * <p>
 * Token de suporte da Central ({@link SessaoDeSuporte}): a consultoria vem da linha do código no banco, a sessão vale enquanto o
 * código foi trocado há menos que a validade e não foi encerrado, e a instância bloqueada continua aceita (contrato 5.4). Só lê:
 * em escrita o principal fica sem papel e sem permissão, e toda rota responde 403.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final Autenticador autenticador;
    private final UsuarioRepository usuarioRepository;

    private final PermissoesDoUsuario permissoes;
    private final AcessoPorDireitos direitos;
    private final SuporteRepositorio suportes;

    public JwtAuthenticationFilter(Autenticador autenticador, UsuarioRepository usuarioRepository, PermissoesDoUsuario permissoes,
                                   AcessoPorDireitos acesso, SuporteRepositorio suportes) {
        this.suportes = suportes;
        this.permissoes=permissoes;
        this.direitos=acesso;
        this.autenticador = autenticador;
        this.usuarioRepository = usuarioRepository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        try {
            if (!SecurityConfig.rotaPublica(request)) {
                autenticar(request.getHeader(HttpHeaders.AUTHORIZATION), request.getMethod());
            }
            chain.doFilter(request, response);
        } finally {
            TenantContext.clear();
        }
    }

    private void autenticar(String header, String metodo) {
        if (header == null || !header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return;
        }
        // Assinatura, validade e a versão das credenciais (o claim cv) são conferidas pelo módulo de autenticação.
        JwtService.Token token;
        try {
            token = autenticador.autenticar(header.substring(7).trim());
        } catch (UnauthorizedException recusado) {
            autenticarSuporte(header.substring(7).trim(), metodo);
            return;
        }
        UUID usuarioId;
        try {
            usuarioId = UUID.fromString(token.sujeito());
        } catch (IllegalArgumentException semUuid) {
            return;
        }
        Usuario usuario = usuarioRepository.findById(usuarioId).filter(Usuario::isAtivo).orElse(null);
        if (usuario == null) {
            return;
        }
        // Consultoria suspensa pela Central (ou sem confirmação além da tolerância): a sessão deixa de valer na hora.
        if (!direitos.liberada(usuario.getConsultoriaId())) {
            return;
        }
        TenantContext.set(usuario.getConsultoriaId());
        var autenticado = new UsuarioAutenticado(usuario.getId(), usuario.getConsultoriaId(),
                usuario.getPapel().name(), usuario.getAlunoId());
        var autenticacao = new UsernamePasswordAuthenticationToken(
                autenticado, null, permissoes.autoridades(usuario));
        SecurityContextHolder.getContext().setAuthentication(autenticacao);
        TenantContext.set(usuario.getConsultoriaId());
    }

    private void autenticarSuporte(String bruto, String metodo) {
        JwtService.Token token;
        UUID codigoId;
        try {
            // Confere assinatura, propósito "suporte", validade e a janela da sessão (UsuariosDoApp.versaoDeSuporte).
            token = autenticador.autenticarSuporte(bruto);
            codigoId = UUID.fromString(token.sujeito());
        } catch (UnauthorizedException | IllegalArgumentException recusado) {
            return;
        }
        var sessao = suportes.ativa(codigoId, SessaoDeSuporte.VALIDADE).orElse(null);
        if (sessao == null) {
            return;
        }
        List<GrantedAuthority> autoridades = new ArrayList<>();
        autoridades.add(new SimpleGrantedAuthority(SessaoDeSuporte.AUTORIDADE));
        if (SessaoDeSuporte.METODOS_DE_LEITURA.contains(metodo)) {
            autoridades.add(new SimpleGrantedAuthority(br.com.treinos.api.auth.Papel.TREINADOR.autoridade()));
            SessaoDeSuporte.PERMISSOES.stream().sorted().forEach(c -> autoridades.add(new SimpleGrantedAuthority("PERM_" + c)));
        }
        TenantContext.set(sessao.consultoriaId());
        var autenticado = new UsuarioAutenticado(sessao.id(), sessao.consultoriaId(), br.com.treinos.api.auth.Papel.TREINADOR.name(),
                null, sessao.id());
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(autenticado, null, autoridades));
    }
}
