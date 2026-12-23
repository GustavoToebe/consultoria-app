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
import br.com.treinos.api.auth.Papel;

/**
 * Valida o Bearer, carrega o usuário ativo com a mesma versão de credenciais ({@link CacheDeAutenticacao}: banco, guardado até
 * 10 s e invalidado no commit de qualquer mudança do usuário ou do perfil) e preenche o {@link TenantContext} com a
 * consultoria <b>do banco</b> (nunca do token nem do corpo). Token inválido não autentica: a rota protegida responde
 * 401. O contexto é limpo no {@code finally}, mesmo com exceção.
 * <p>
 * Rota pública ({@link SecurityConfig#rotaPublica}) ignora o Bearer: aceitar convite, entrar ou se cadastrar num navegador
 * que guarda a sessão de outra conta (ou de outra consultoria) não pode agir nem ser auditado em nome dela. A sessão antiga
 * não é revogada (é de outra pessoa ou de outro acesso da mesma); o app troca os tokens pelos da resposta.
 * <p>
 * Token de suporte da Central ({@link SessaoDeSuporte}): a consultoria vem da linha do código no banco, a sessão vale enquanto o
 * código foi trocado há menos que a validade e não foi encerrado, e a instância bloqueada continua aceita (contrato 5.4). O
 * principal é o usuário técnico "Suporte da Central" da consultoria, com as permissões do perfil dele (Administrador) lidas do
 * banco como as de qualquer membro, e o {@code suporteId} da sessão; o usuário técnico nunca entra por um token comum.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final Autenticador autenticador;
    private final UsuarioRepository usuarioRepository;

    private final PermissoesDoUsuario permissoes;
    private final AcessoPorDireitos direitos;
    private final SuporteRepositorio suportes;
    private final CacheDeAutenticacao cache;

    public JwtAuthenticationFilter(Autenticador autenticador, UsuarioRepository usuarioRepository, PermissoesDoUsuario permissoes,
                                   AcessoPorDireitos acesso, SuporteRepositorio suportes, CacheDeAutenticacao cache) {
        this.cache = cache;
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
                autenticar(request.getHeader(HttpHeaders.AUTHORIZATION));
            }
            chain.doFilter(request, response);
        } finally {
            TenantContext.clear();
        }
    }

    private void autenticar(String header) {
        if (header == null || !header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return;
        }
        // Assinatura, validade e a versão das credenciais (o claim cv) são conferidas pelo módulo de autenticação.
        JwtService.Token token;
        try {
            token = autenticador.autenticar(header.substring(7).trim());
        } catch (UnauthorizedException recusado) {
            autenticarSuporte(header.substring(7).trim());
            return;
        }
        UUID usuarioId;
        try {
            usuarioId = UUID.fromString(token.sujeito());
        } catch (IllegalArgumentException semUuid) {
            return;
        }
        // A mesma entrada que o módulo acabou de usar para conferir o cv (CacheDeAutenticacao): uma leitura do banco no máximo.
        var usuario = cache.buscar(usuarioId).filter(u -> !u.tecnico()).orElse(null);
        if (usuario == null) {
            return;
        }
        // Consultoria suspensa pela Central, sem confirmação além da tolerância ou com o teste encerrado: a sessão deixa de valer na
        // hora (401), menos a do Administrador no teste encerrado ou no atraso, que segue só nas rotas de assinar ou pagar
        // (AcessoSoAssinaturaInterceptor).
        var decisao = direitos.decidir(usuario.consultoriaId(), usuario.usuarioId(), Papel.valueOf(usuario.papel()), usuario.tecnico());
        if (!decisao.entra()) {
            return;
        }
        TenantContext.set(usuario.consultoriaId());
        var autenticado = new UsuarioAutenticado(usuario.usuarioId(), usuario.consultoriaId(), usuario.papel(), usuario.alunoId());
        List<GrantedAuthority> autoridades = new ArrayList<>(usuario.autoridades());
        if (decisao.soAssinatura()) {
            autoridades.add(new SimpleGrantedAuthority(AcessoSoAssinaturaInterceptor.autoridade(decisao.bloqueio())));
        }
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(autenticado, null, autoridades));
    }

    private void autenticarSuporte(String bruto) {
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
        Usuario tecnico = usuarioRepository.tecnicoDa(sessao.consultoriaId()).orElse(null);
        if (tecnico == null) {
            return;
        }
        TenantContext.set(sessao.consultoriaId()); // antes das permissões: o perfil é lido pelo tenant
        List<GrantedAuthority> autoridades = new ArrayList<>(permissoes.autoridades(tecnico));
        autoridades.add(new SimpleGrantedAuthority(SessaoDeSuporte.AUTORIDADE));
        var autenticado = new UsuarioAutenticado(tecnico.getId(), sessao.consultoriaId(), tecnico.getPapel().name(), null, sessao.id());
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(autenticado, null, autoridades));
    }
}
