package br.com.treinos.api.security;

import br.com.plataforma.comum.auth.CookieDeRefresh;
import br.com.plataforma.comum.auth.PoliticaCsrf;
import br.com.plataforma.comum.monitoramento.MonitoramentoFilter;
import br.com.treinos.api.auth.ConfiguracaoPublicaController;
import br.com.treinos.api.listadeespera.ListaDeEsperaController;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.authorization.AuthenticatedAuthorizationManager;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;
import java.util.Set;

/**
 * Desenho da Central: sem sessão no servidor, JWT no header, refresh em cookie HttpOnly na web
 * (com CSRF) ou no corpo no app nativo. Toda rota fora da lista pública exige login e, no controller,
 * {@code @PreAuthorize} com o papel (o {@code ArquiteturaTest} confere).
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@EnableConfigurationProperties(SecurityProperties.class)
public class SecurityConfig {

    private static final Set<String> METODOS_SEGUROS = Set.of("GET", "HEAD", "TRACE", "OPTIONS");

    private static final String[] ROTAS_PUBLICAS_POST = {
            "/auth/login", "/auth/refresh", "/auth/logout", "/auth/cadastro-treinador", "/auth/cadastro-treinador/confirmar",
            "/auth/esqueci-senha", "/auth/redefinir-senha", "/auth/otp/solicitar", "/auth/otp/verificar", "/auth/login/escolher",
            "/auth/suporte/trocar"};

    private static final String[] ROTAS_PUBLICAS = {"/publico/**", "/actuator/health", "/error"};

    /** As mesmas rotas do {@code permitAll} abaixo: nelas o {@link JwtAuthenticationFilter} não autentica pelo Bearer. */
    private static final AuthorizationManager<RequestAuthorizationContext> AUTENTICADO = AuthenticatedAuthorizationManager.authenticated();

    static boolean rotaPublica(HttpServletRequest request) {
        String caminho = request.getRequestURI().substring(request.getContextPath().length());
        return caminho.startsWith("/publico/") || "/actuator/health".equals(caminho) || "/error".equals(caminho)
                || ("POST".equals(request.getMethod()) && List.of(ROTAS_PUBLICAS_POST).contains(caminho));
    }

    /**
     * O filtro JWT é um {@code @Component}: sem isto o Spring Boot também o registraria como filtro de servlet global, e
     * ele rodaria em {@code /integracao/**} (cadeia só de HMAC, sem ele) depois da autorização, trocando a autenticação e
     * a consultoria pelo dono de um Bearer que viesse junto. Ele só roda dentro da cadeia de segurança, onde é posto.
     */
    @Bean
    public FilterRegistrationBean<JwtAuthenticationFilter> filtroJwtSoNaCadeia(JwtAuthenticationFilter filtro) {
        FilterRegistrationBean<JwtAuthenticationFilter> registro = new FilterRegistrationBean<>(filtro);
        registro.setEnabled(false);
        return registro;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(SecurityProperties properties) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(properties.cors().allowedOrigins());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-XSRF-TOKEN", "X-Request-Id",
                "Idempotency-Key", DestinoCliente.HEADER,
                br.com.treinos.api.agente.OrigemDoChat.CABECALHO, br.com.treinos.api.agente.ExecucaoDaProposta.CABECALHO));
        configuration.setExposedHeaders(List.of("X-Request-Id", "Retry-After"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        // A landing (www) lê só a configuração pública, por GET simples e sem credencial; nenhuma outra rota se abre para ela.
        CorsConfiguration landing = new CorsConfiguration();
        landing.setAllowedOrigins(List.of(ListaDeEsperaController.ORIGEM));
        landing.setAllowedMethods(List.of("GET"));
        landing.setAllowCredentials(false);
        UrlBasedCorsConfigurationSource daLanding = new UrlBasedCorsConfigurationSource();
        daLanding.registerCorsConfiguration(ConfiguracaoPublicaController.CAMINHO, landing);
        return request -> {
            CorsConfiguration doWww = ListaDeEsperaController.ORIGEM.equals(request.getHeader(HttpHeaders.ORIGIN))
                    ? daLanding.getCorsConfiguration(request) : null;
            return doWww != null ? doWww : source.getCorsConfiguration(request);
        };
    }

    /**
     * Cadeia própria da lista de espera, chamada pela landing (outro site, {@code www}): sem JWT, sem cookie nenhum (nem o do CSRF,
     * que a cadeia do app grava em toda resposta) e CORS só do www, sem credencial. O www não entra em {@code CORS_ALLOWED_ORIGINS}
     * nem ganha as outras rotas; a rota não aceita as origens do app.
     */
    @Bean
    @Order(Ordered.HIGHEST_PRECEDENCE + 20)
    public SecurityFilterChain listaDeEsperaFilterChain(HttpSecurity http, RestAuthenticationEntryPoint authenticationEntryPoint,
                                                        RestAccessDeniedHandler accessDeniedHandler) throws Exception {
        CorsConfiguration landing = new CorsConfiguration();
        landing.setAllowedOrigins(List.of(ListaDeEsperaController.ORIGEM));
        landing.setAllowedMethods(List.of("POST", "OPTIONS"));
        landing.setAllowedHeaders(List.of("Content-Type"));
        landing.setExposedHeaders(List.of("Retry-After"));
        landing.setAllowCredentials(false);
        landing.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource fonte = new UrlBasedCorsConfigurationSource();
        fonte.registerCorsConfiguration(ListaDeEsperaController.CAMINHO, landing);
        http
                .securityMatcher(ListaDeEsperaController.CAMINHO)
                .cors(cors -> cors.configurationSource(fonte))
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
        return http.build();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http,
                                                   JwtAuthenticationFilter jwtAuthenticationFilter,
                                                   CorsConfigurationSource corsConfigurationSource,
                                                   RestAuthenticationEntryPoint authenticationEntryPoint,
                                                   RestAccessDeniedHandler accessDeniedHandler,
                                                   PoliticaCsrf politicaCsrf, CookieDeRefresh cookieDeRefresh,
                                                   @Value("${monitoramento.token:}") String monitoramentoToken) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .csrf(csrf -> csrf
                        .csrfTokenRepository(politicaCsrf.repositorio())
                        .csrfTokenRequestHandler(politicaCsrf.tratador())
                        .requireCsrfProtectionMatcher(exigeCsrf(cookieDeRefresh)))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, ROTAS_PUBLICAS_POST).permitAll()
                        .requestMatchers(ROTAS_PUBLICAS).permitAll()
                        // Sessão de suporte da Central: as escritas de SessaoDeSuporte.barrada dão 403; o resto, autenticado.
                        .anyRequest().access((autenticacao, contexto) ->
                                SessaoDeSuporte.barrada(autenticacao.get(), contexto.getRequest()) ? new AuthorizationDecision(false)
                                        : AUTENTICADO.authorize(autenticacao, contexto)))
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                // Credencial exclusiva de coleta (Authorization: Monitoring <token>); só vale em /monitoramento/metrics.
                .addFilterBefore(new MonitoramentoFilter(monitoramentoToken), JwtAuthenticationFilter.class);
        return http.build();
    }

    /**
     * CSRF só protege quem tem o cookie de refresh (cliente web): {@code /auth/refresh} e {@code /auth/logout} com o
     * cookie, e requisição sem Bearer que carregue o cookie. Bearer dispensa (o navegador não o anexa sozinho).
     * Login, cadastro e convite públicos não usam o cookie (como {@code /auth/login} na Central). O cookie e o cabeçalho
     * do token (nome {@code TREINOS-XSRF-TOKEN}) vêm de {@code plataforma.auth.csrf}.
     */
    static RequestMatcher exigeCsrf(CookieDeRefresh cookieDeRefresh) {
        return request -> {
            if (METODOS_SEGUROS.contains(request.getMethod())) {
                return false;
            }
            String caminho = request.getRequestURI().substring(request.getContextPath().length());
            if ("/auth/login".equals(caminho) || "/auth/login/escolher".equals(caminho) || "/auth/cadastro-treinador".equals(caminho)
                    || "/auth/cadastro-treinador/confirmar".equals(caminho)
                    || "/auth/esqueci-senha".equals(caminho) || "/auth/redefinir-senha".equals(caminho)
                    || "/auth/otp/solicitar".equals(caminho) || "/auth/otp/verificar".equals(caminho)
                    || "/auth/suporte/trocar".equals(caminho) || caminho.startsWith("/publico/")) {
                return false;
            }
            if (caminho.startsWith("/auth/")) {
                return cookieDeRefresh.presente(request);
            }
            String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
            if (authorization != null && authorization.regionMatches(true, 0, "Bearer ", 0, 7)) {
                return false;
            }
            return cookieDeRefresh.presente(request);
        };
    }
}
