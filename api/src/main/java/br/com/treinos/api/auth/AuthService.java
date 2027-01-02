package br.com.treinos.api.auth;

import br.com.plataforma.comum.auth.Autenticador;
import br.com.plataforma.comum.auth.Mfa;
import br.com.plataforma.comum.seguranca.login.LimiteLogin;
import br.com.plataforma.comum.seguranca.login.LimiteLoginException;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.plataforma.comum.web.UnauthorizedException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.dto.EuResponse;
import br.com.treinos.api.auth.dto.UsuarioResumo;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.MarcaPublica;
import br.com.treinos.api.integracao.AcessoBloqueadoException;
import br.com.treinos.api.integracao.AcessoPorDireitos;
import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.termos.Termos;
import br.com.treinos.api.termos.TermosService;
import br.com.treinos.api.web.Emails;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Predicate;

/**
 * Login, renovação, logout e troca de senha. Tokens, rotação do refresh e segundo fator são do {@link Autenticador} e do
 * {@link Mfa} da plataforma; aqui ficam o e-mail normalizado, a conferência da senha em cada conta do e-mail (V146: uma conta por
 * consultoria, então a senha pode bater em mais de uma e a pessoa escolhe em qual entrar), a consultoria suspensa pela Central e
 * os dados da tela. {@code entrar} e {@code renovar} <b>não</b> rodam dentro de transação: o módulo revoga as sessões em transação
 * própria quando detecta o reuso de um refresh.
 */
@Service
public class AuthService {

    private static final String SESSAO_INVALIDA = "Sessão inválida ou expirada. Entre de novo.";
    static final String TROCA_DE_SENHA_NECESSARIA = "TROCA_DE_SENHA_NECESSARIA";
    /** Quanto tempo a pessoa tem para escolher a conta depois da senha ou do código (D4). */
    static final Duration VALIDADE_DA_ESCOLHA = Duration.ofMinutes(5);
    /** BCrypts por login, no mínimo, completando com o hash falso: o tempo não diz se o e-mail tem 0, 1 ou 2 contas. */
    private static final int MINIMO_DE_BCRYPTS = 2;

    private final UsuarioRepository usuarios;
    private final ConsultoriaRepository consultorias;
    private final AlunoRepository alunos;
    private final PasswordEncoder passwordEncoder;
    private final Autenticador autenticador;
    private final AcessoRetirado acessoRetirado;
    private final Mfa mfa;
    private final EscolhaDeContaRepositorio escolhas;
    private volatile String hashFalso;
    private final br.com.treinos.api.equipe.PerfilRepository perfis;
    private final br.com.treinos.api.equipe.PermissoesDoUsuario permissoes;
    private final AcessoPorDireitos acesso;
    private final TermosService termos;
    private final AberturaDeSessao abertura;
    private final br.com.treinos.api.conta.PlanoDaConsultoria plano;
    private final LimiteLogin limite;
    private final Auditoria auditoria;
    private final br.com.treinos.api.pagamentos.PagamentosProperties pagamentos;
    private final br.com.treinos.api.pagamentos.InfinitePayProperties infinitePay;
    private final br.com.treinos.api.pagamentos.KiwifyProperties kiwify;
    private final br.com.treinos.api.pagamentos.AsaasProperties asaas;
    private final br.com.treinos.api.ciclo.CicloProperties ciclo;
    private final br.com.treinos.api.retorno.RetornoProperties retorno;
    private final br.com.treinos.api.push.PushProperties push;
    private final br.com.treinos.api.push.PushService pushTokens;
    private final br.com.treinos.api.unidadecarga.UnidadeDeCargaProperties unidadeDeCarga;
    private final br.com.treinos.api.migracao.MigracaoAssistidaProperties migracao;
    private final br.com.treinos.api.vitrine.VitrineProperties vitrine;
    private final br.com.treinos.api.whatsapp.WhatsAppProperties whatsapp;
    private final br.com.treinos.api.conversas.ConversasProperties conversas;
    private final br.com.treinos.api.googleagenda.GoogleAgendaProperties googleAgenda;
    private final br.com.treinos.api.dominioemail.DominioDeEmailProperties dominioDeEmail;
    private final br.com.treinos.api.contratos.ContratosProperties contratos;
    private final br.com.treinos.api.contratos.TravaPorContrato travaPorContrato;
    private final br.com.treinos.api.alunos.PoliticaDeAcesso politicaDeAcesso;
    private final br.com.treinos.api.atencao.RegrasAtencaoProperties regrasAtencao;
    private final br.com.treinos.api.agente.AgenteDisponibilidade agente;
    private final br.com.treinos.api.versao.BloqueioDoAndroid bloqueioDoAndroid;
    private final br.com.treinos.api.treino.CardioProperties cardio;
    private final br.com.treinos.api.importacao.assistida.ia.ConfiguracaoIaImportacao ia;
    private final TransactionTemplate transacao;
    private final TransactionTemplate leitura;
    private final br.com.treinos.api.integracao.SuporteService suporte;

    public AuthService(UsuarioRepository usuarios, ConsultoriaRepository consultorias, AlunoRepository alunos,
                       PasswordEncoder passwordEncoder, Autenticador autenticador, Mfa mfa, EscolhaDeContaRepositorio escolhas,
                       br.com.treinos.api.equipe.PerfilRepository perfis,
                       br.com.treinos.api.equipe.PermissoesDoUsuario permissoes, AcessoPorDireitos acesso,
                       TermosService termos, AberturaDeSessao abertura, PlatformTransactionManager transacoes,
                       br.com.treinos.api.conta.PlanoDaConsultoria plano, LimiteLogin limite, Auditoria auditoria,
                       br.com.treinos.api.pagamentos.PagamentosProperties pagamentos,
                       br.com.treinos.api.pagamentos.InfinitePayProperties infinitePay,
                       br.com.treinos.api.ciclo.CicloProperties ciclo,
                       br.com.treinos.api.retorno.RetornoProperties retorno,
                       br.com.treinos.api.push.PushProperties push, br.com.treinos.api.push.PushService pushTokens,
                       br.com.treinos.api.unidadecarga.UnidadeDeCargaProperties unidadeDeCarga,
                       br.com.treinos.api.migracao.MigracaoAssistidaProperties migracao,
                       br.com.treinos.api.vitrine.VitrineProperties vitrine,
                       br.com.treinos.api.pagamentos.KiwifyProperties kiwify,
                       br.com.treinos.api.pagamentos.AsaasProperties asaas,
                       br.com.treinos.api.whatsapp.WhatsAppProperties whatsapp,
                       br.com.treinos.api.conversas.ConversasProperties conversas,
                       br.com.treinos.api.googleagenda.GoogleAgendaProperties googleAgenda,
                       br.com.treinos.api.dominioemail.DominioDeEmailProperties dominioDeEmail,
                       br.com.treinos.api.contratos.ContratosProperties contratos,
                       br.com.treinos.api.contratos.TravaPorContrato travaPorContrato,
                       br.com.treinos.api.atencao.RegrasAtencaoProperties regrasAtencao,
                       br.com.treinos.api.treino.CardioProperties cardio,
                       br.com.treinos.api.importacao.assistida.ia.ConfiguracaoIaImportacao ia,
                       br.com.treinos.api.integracao.SuporteService suporte,
                       br.com.treinos.api.agente.AgenteDisponibilidade agente,
                       br.com.treinos.api.alunos.PoliticaDeAcesso politicaDeAcesso,
                       br.com.treinos.api.versao.BloqueioDoAndroid bloqueioDoAndroid,
                       AcessoRetirado acessoRetirado) {
        this.acessoRetirado = acessoRetirado;
        this.bloqueioDoAndroid = bloqueioDoAndroid;
        this.politicaDeAcesso = politicaDeAcesso;
        this.agente = agente;
        this.dominioDeEmail = dominioDeEmail;
        this.suporte = suporte;
        this.ia = ia;
        this.regrasAtencao = regrasAtencao;
        this.cardio = cardio;
        this.travaPorContrato = travaPorContrato;
        this.contratos = contratos;
        this.whatsapp = whatsapp;
        this.conversas = conversas;
        this.googleAgenda = googleAgenda;
        this.asaas = asaas;
        this.kiwify = kiwify;
        this.vitrine = vitrine;
        this.pagamentos = pagamentos;
        this.ciclo = ciclo;
        this.retorno = retorno;
        this.push = push;
        this.pushTokens = pushTokens;
        this.unidadeDeCarga = unidadeDeCarga;
        this.migracao = migracao;
        this.infinitePay = infinitePay;
        this.plano = plano;
        this.limite = limite;
        this.auditoria = auditoria;
        this.abertura = abertura;
        this.perfis = perfis;
        this.permissoes = permissoes;
        this.acesso = acesso;
        this.termos = termos;
        this.usuarios = usuarios;
        this.consultorias = consultorias;
        this.alunos = alunos;
        this.passwordEncoder = passwordEncoder;
        this.autenticador = autenticador;
        this.mfa = mfa;
        this.escolhas = escolhas;
        this.transacao = new TransactionTemplate(transacoes);
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setReadOnly(true);
    }

    /**
     * Login com senha. O e-mail pode ter uma conta em cada consultoria (V146): a senha é conferida em todas as contas com senha do
     * e-mail (sem nenhuma, contra um hash falso, para o tempo não dizer se o e-mail existe). Nenhuma bateu: o mesmo 401 de sempre.
     * Uma: o login de sempre (segundo fator, senha provisória, sessão). Duas ou mais: devolve a {@link Escolha}, sem sessão, e a
     * pessoa termina em {@link #escolher}. O limite de tentativas é o do módulo, por IP e por e-mail (todas as contas juntas, D6).
     *
     * <p>Cada entrada aceita só o seu público ({@code publico}; nulo = sem filtro): o filtro vem depois do limite e dos BCrypts e antes
     * de todo o resto, então conta só do outro público responde, demora e conta igual à senha errada, e a escolha, o segundo fator e a
     * senha provisória nunca a enxergam. É regra da tela, não de permissão (quem omite o campo entra como antes).
     *
     * <p>Com a senha provisória do treinador ({@code trocarSenha}), a sessão só abre quando vem {@code novaSenha}: sem ela,
     * 401 {@code TROCA_DE_SENHA_NECESSARIA} (nenhuma sessão, nenhum registro de login). Sem a marca, {@code novaSenha} é ignorada.
     */
    public Entrada entrar(String email, String senha, Papel publico, String codigoMfa, String novaSenha, String ip) {
        String login = Emails.normalizar(email);
        limite.registrar(ip, login);
        List<Usuario> bateram = contasQueBatem(login, senha);
        if (publico != null) {
            bateram.removeIf(conta -> conta.getPapel() != publico);
        }
        if (bateram.isEmpty()) {
            throw credenciaisInvalidas();
        }
        if (bateram.size() > 1) {
            return emitirEscolha(bateram, EscolhaDeContaRepositorio.Canal.SENHA);
        }
        Usuario usuario = bateram.get(0);
        mfa.verificarLogin(usuario.getId().toString(), codigoMfa);
        return abrirPelaSenha(usuario.getId(), usuario.getCredenciaisVersao(), novaSenha,
                atual -> passwordEncoder.matches(senha, atual.getSenhaHash()), () -> { }, ip);
    }

    /**
     * Termina o login de quem tinha várias contas: abre a sessão da conta escolhida pelo mesmo caminho do login de uma conta (senha:
     * segundo fator, senha provisória e {@code LOGIN_SUCESSO}; código: como o {@code OtpAlunoService}). O token vale 5 minutos e abre
     * no máximo uma sessão; segundo fator pedido ou errado e "crie sua senha" não o gastam, para o app mandar o código e tentar de
     * novo. Token desconhecido, vencido, já usado, conta fora dele ou conta que mudou (senha, e-mail, desativada) dão o mesmo 401.
     * Cada tentativa passa pelo limite de login do e-mail da conta.
     */
    public Sessao escolher(String token, UUID usuarioId, String codigoMfa, String novaSenha, String ip) {
        String tokenHash = token == null || token.isBlank() ? null : OpaqueTokenGenerator.hash(token.trim());
        var opcao = tokenHash == null || usuarioId == null ? Optional.<EscolhaDeContaRepositorio.Opcao>empty()
                : escolhas.buscar(tokenHash, usuarioId);
        Usuario usuario = opcao.flatMap(o -> usuarios.findById(o.usuarioId()))
                .filter(u -> u.isAtivo() && u.getCredenciaisVersao() == opcao.get().versao()).orElse(null);
        // Token desconhecido gasta só o IP e um balde dele mesmo: nunca o limite de um e-mail de verdade. O canal código usa o balde
        // "otp:" do OtpAlunoService, para não gastar o do login com senha.
        try {
            limite.registrar(ip, usuario == null ? "escolha:" + tokenHash
                    : (opcao.get().canal() == EscolhaDeContaRepositorio.Canal.CODIGO ? "otp:" : "") + Emails.normalizar(usuario.getEmail()));
        } catch (LimiteLoginException bloqueado) {
            // Como o login: só a tentativa que cruza o limite vira auditoria, nas contas do e-mail (token desconhecido não tem conta).
            if (bloqueado.primeiroBloqueio() && usuario != null) {
                auditoria.bloqueioLogin(usuario.getEmail());
            }
            throw bloqueado;
        }
        if (usuario == null) {
            throw escolhaInvalida();
        }
        Runnable consumir = () -> {
            if (!escolhas.consumir(tokenHash)) {
                throw escolhaInvalida();
            }
        };
        if (opcao.get().canal() == EscolhaDeContaRepositorio.Canal.CODIGO) {
            liberarAcesso(usuario); // consultoria suspensa não gasta a escolha: a pessoa ainda pode escolher a outra conta
            consumir.run();
            return sessaoNova(usuario);
        }
        long versao = opcao.get().versao();
        mfa.verificarLogin(usuario.getId().toString(), codigoMfa);
        return abrirPelaSenha(usuario.getId(), versao, novaSenha, atual -> atual.getCredenciaisVersao() == versao, consumir, ip);
    }

    /**
     * O fim comum do login de uma conta com senha (depois da senha e do segundo fator). {@code provisoriaVale} reconfere, com o
     * usuário travado, que a senha provisória ainda é a que entrou; {@code antesDeAbrir} roda logo antes de qualquer escrita (a
     * escolha gasta o token ali).
     */
    private Sessao abrirPelaSenha(UUID usuarioId, long versaoConferida, String novaSenha, Predicate<Usuario> provisoriaVale,
                                  Runnable antesDeAbrir, String ip) {
        Usuario usuario = carregar(usuarioId.toString());
        liberarAcesso(usuario);
        long versao = versaoConferida;
        if (usuario.isTrocarSenha()) {
            if (novaSenha == null || novaSenha.isEmpty()) {
                throw new UnauthorizedException("Crie a sua senha para entrar.", TROCA_DE_SENHA_NECESSARIA);
            }
            // Antes de gastar a escolha: a senha recusada pode ser corrigida (trocarSenhaProvisoria reconfere com o usuário travado).
            RegrasSenha.validar(novaSenha, usuario.getEmail());
            if (passwordEncoder.matches(novaSenha, usuario.getSenhaHash())) {
                throw senhaIgualAProvisoria();
            }
            antesDeAbrir.run();
            versao = trocarSenhaProvisoria(usuario.getId(), provisoriaVale, novaSenha);
        } else {
            antesDeAbrir.run();
        }
        Usuario registrado = abertura.entrou(usuario.getId());
        return montar(registrado, autenticador.novaSessao(usuario.getId().toString(), versao, ip));
    }

    /**
     * Todas as contas ativas do e-mail em que a senha confere. O BCrypt roda em cada conta com senha (ativa ou não) e completa até
     * {@link #MINIMO_DE_BCRYPTS} com o hash falso. Conta sem senha (aluno que entra por código) nunca autentica.
     */
    // shortcut: no mínimo dois BCrypts (completa com o hash falso), então 0, 1 e 2 contas levam o mesmo tempo; 3 ou mais ainda levam
    // mais. Subir o mínimo se e-mail com 3+ contas deixar de ser raro.
    private List<Usuario> contasQueBatem(String login, String senha) {
        List<Usuario> comSenha = usuarios.buscarTodosPorEmail(login).stream().filter(Usuario::temSenha).toList();
        List<Usuario> bateram = new ArrayList<>();
        for (Usuario conta : comSenha) {
            if (passwordEncoder.matches(senha, conta.getSenhaHash()) && conta.isAtivo()) {
                bateram.add(conta);
            }
        }
        for (int i = comSenha.size(); i < MINIMO_DE_BCRYPTS; i++) {
            passwordEncoder.matches(senha, hashFalso());
        }
        return bateram;
    }

    /**
     * Grava o token da escolha (só o hash, preso às contas que bateram, à versão das credenciais de cada uma e ao canal) e devolve a
     * lista para a tela "Entrar como". Só depois da credencial verificada (D4): antes disso nada diz quais consultorias usam o e-mail.
     */
    Escolha emitirEscolha(List<Usuario> contas, EscolhaDeContaRepositorio.Canal canal) {
        String token = OpaqueTokenGenerator.gerar();
        Map<UUID, Long> versoes = new LinkedHashMap<>();
        contas.forEach(c -> versoes.put(c.getId(), c.getCredenciaisVersao()));
        escolhas.gravar(OpaqueTokenGenerator.hash(token), canal, Instant.now().plus(VALIDADE_DA_ESCOLHA), versoes);
        List<ContaDaEscolha> lista = leitura.execute(status -> contas.stream().map(c -> {
            MarcaPublica marca = marca(c);
            return new ContaDaEscolha(c.getId(), c.getPapel(), marca.nome(), marca.logoUrl());
        }).toList());
        return new Escolha(token, lista);
    }

    private String hashFalso() {
        String hash = hashFalso;
        if (hash == null) {
            hash = passwordEncoder.encode("consultoria-sem-usuario");
            hashFalso = hash;
        }
        return hash;
    }

    /**
     * Primeiro acesso: troca a senha provisória pela do aluno e devolve a versão nova das credenciais (a da identidade
     * ficou velha). Com o usuário travado confere de novo que a provisória é a mesma que entrou: se o treinador definiu outra no
     * meio, recusa.
     */
    private long trocarSenhaProvisoria(UUID usuarioId, Predicate<Usuario> provisoriaVale, String novaSenha) {
        return transacao.execute(status -> {
            Usuario usuario = usuarios.buscarParaAlterar(usuarioId).orElseThrow(AuthService::credenciaisInvalidas);
            if (!usuario.isTrocarSenha() || !provisoriaVale.test(usuario)) {
                throw credenciaisInvalidas();
            }
            RegrasSenha.validar(novaSenha, usuario.getEmail());
            if (passwordEncoder.matches(novaSenha, usuario.getSenhaHash())) {
                throw senhaIgualAProvisoria();
            }
            usuario.trocarSenha(passwordEncoder.encode(novaSenha));
            usuarios.saveAndFlush(usuario);
            auditoria.senhaDoPrimeiroAcesso(usuario);
            return usuario.getCredenciaisVersao();
        });
    }

    public Sessao renovar(String refreshTokenBruto, String ip) {
        // A conferência da consultoria roda dentro da rotação: se ela recusar, o refresh antigo continua valendo.
        try {
            Autenticador.Sessao sessao = autenticador.renovar(refreshTokenBruto, ip, sujeito -> {
                Usuario usuario = carregar(sujeito);
                if (usuario.isTrocarSenha()) { // não deveria acontecer: definir a senha provisória já encerra as sessões
                    throw new UnauthorizedException(SESSAO_INVALIDA);
                }
                liberarAcesso(usuario, true);
                return Map.of();
            });
            return montar(carregar(sessao.sujeito()), sessao);
        } catch (UnauthorizedException recusada) {
            // Todo 401 da renovação leva código: o app de computador só encerra a sessão com ele (um HTML de borda não é recusa).
            throw new UnauthorizedException(recusada.getMessage(),
                    acessoRetirado.foiRetirado(refreshTokenBruto) ? "ACESSO_RETIRADO" : "SESSAO_EXPIRADA");
        }
    }

    public void sair(String refreshTokenBruto) {
        if (refreshTokenBruto != null && !refreshTokenBruto.isBlank()) {
            autenticador.sair(refreshTokenBruto);
        }
    }

    /** Sessão para um usuário recém-criado (cadastro de treinador, convite aceito). */
    public Sessao sessaoNova(Usuario usuario) {
        liberarAcesso(usuario);
        abertura.abriu(usuario);
        return montar(usuario, autenticador.novaSessao(usuario.getId().toString(), usuario.getCredenciaisVersao(), ipAtual()));
    }

    @Transactional(readOnly = true)
    public EuResponse eu(UsuarioAutenticado autenticado) {
        Usuario usuario = usuarios.findById(autenticado.usuarioId())
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
        if (autenticado.suporte()) {
            return euDoSuporte(autenticado, usuario);
        }
        EuResponse.AlunoResumo aluno = null;
        if (usuario.getAlunoId() != null) {
            aluno = alunos.findById(usuario.getAlunoId())
                    .map(a -> {
                        var prazo = politicaDeAcesso.prazo(usuario.getConsultoriaId(), a.getId()).orElse(null);
                        return new EuResponse.AlunoResumo(a.getId(), a.getNome(),
                                a.getSexo() == null ? null : a.getSexo().name(),
                                a.getAcessoDesativadoMotivo() == null ? null : a.getAcessoDesativadoMotivo().name(),
                                travaPorContrato.contratoPendenteVencido(usuario.getConsultoriaId(), a.getId()),
                                prazo == null ? null : prazo.ate(),
                                prazo == null ? null : prazo.origem().name());
                    })
                    .orElse(null);
        }
        var perfil = perfilResumo(usuario);
        var consultoria = consultorias.findById(usuario.getConsultoriaId())
                .orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada."));
        // Contato da consultoria só vai ao aluno; o treinador o lê em GET /consultoria.
        var contato = usuario.getPapel() == Papel.ALUNO ? java.util.Optional.of(consultoria)
                : java.util.Optional.<br.com.treinos.api.consultoria.Consultoria>empty();
        var codigos = usuario.getPapel() == Papel.TREINADOR ? permissoes.codigos(usuario) : null;
        boolean dadosCobrancaPendentes = usuario.getPapel() == Papel.TREINADOR
                && codigos != null && codigos.contains("CONTA_LER")
                && consultoria.isDadosCobrancaPendentes();
        return montarEu(UsuarioResumo.de(usuario), MarcaPublica.de(consultoria), aluno, perfil,
                codigos,
                termos.pendente(usuario.getId()), usuario.getConsultoriaId(), contato,
                usuario.getPapel() == Papel.TREINADOR && usuario.getModoDoEditor() != null ? usuario.getModoDoEditor().name() : null,
                usuario.temSenha(), null, bloqueio(usuario), dadosCobrancaPendentes);
    }

    /** O estado de "entra só para assinar" (teste encerrado do Administrador); nulo para quem está liberado. */
    private EuResponse.BloqueioResumo bloqueio(Usuario usuario) {
        var decisao = acesso.decidir(usuario);
        return decisao.soAssinatura()
                ? new EuResponse.BloqueioResumo(decisao.bloqueio(), acesso.testeJaUsado(usuario.getConsultoriaId())) : null;
    }

    private EuResponse.PerfilResumo perfilResumo(Usuario usuario) {
        return usuario.getPerfilId() == null ? null : perfis.buscar(usuario.getPerfilId(), usuario.getConsultoriaId())
                .map(p -> new EuResponse.PerfilResumo(p.getId(), p.getNome(), p.isAcessoTotal(), p.isSoAlunosProprios())).orElse(null);
    }

    /**
     * Sessão de suporte da Central: o usuário técnico da consultoria (perfil Administrador, as mesmas permissões e funcionalidades
     * do dono), mostrado como "Suporte — operador", sem termos a aceitar nem preferência de conta. A sessão encerrada no meio da
     * requisição dá 404, como o usuário que sumiu.
     */
    private EuResponse euDoSuporte(UsuarioAutenticado autenticado, Usuario tecnico) {
        var sessao = suporte.sessao(autenticado).orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
        return montarEu(br.com.treinos.api.integracao.SuporteService.usuario(sessao, tecnico.getId()), marca(tecnico), null,
                perfilResumo(tecnico), permissoes.codigos(tecnico), false, tecnico.getConsultoriaId(),
                java.util.Optional.empty(), null, false, new EuResponse.SuporteResumo(sessao.operadorNome(), sessao.expiraEm()), null, false);
    }

    private EuResponse montarEu(UsuarioResumo usuario, MarcaPublica marca, EuResponse.AlunoResumo aluno, EuResponse.PerfilResumo perfil,
                                java.util.Set<String> codigos, boolean termosPendentes, UUID consultoriaId,
                                java.util.Optional<br.com.treinos.api.consultoria.Consultoria> contato, String modoDoEditor,
                                boolean temSenha, EuResponse.SuporteResumo suporteResumo, EuResponse.BloqueioResumo bloqueio,
                                boolean dadosCobrancaPendentes) {
        var prazoTeste = Papel.TREINADOR.name().equals(usuario.papel()) && suporteResumo == null && codigos != null && codigos.contains("CONTA_LER")
                ? plano.ultimoDiaDoTeste(consultoriaId).map(ultimoDia -> new EuResponse.PrazoTesteResumo(
                        ultimoDia.plusDays(1).atStartOfDay(br.com.treinos.api.web.Fuso.BRASILIA).toInstant(),
                        java.time.Instant.now())).orElse(null)
                : null;
        return new EuResponse(usuario, marca, aluno, perfil, codigos, termosPendentes, Termos.VERSAO,
                plano.funcionalidadesLiberadas(consultoriaId), pagamentos.habilitado(),
                pagamentos.habilitado() && infinitePay.habilitado(), pagamentos.habilitado() && kiwify.habilitado(),
                pagamentos.habilitado() && asaas.habilitado(),
                pagamentos.pagarNoIos(), pagamentos.pagarNoAndroid(),
                ciclo.habilitado(), retorno.habilitado(), push.habilitado(), unidadeDeCarga.habilitado(), migracao.habilitado(),
                vitrine.habilitada(), vitrine.lojaEfetiva(), vitrine.marketplaceEfetivo(), whatsapp.habilitado(),
                conversas.habilitado(),
                dominioDeEmail.habilitado(),
                contratos.habilitado(), regrasAtencao.habilitado(), cardio.intervaladoHabilitado(), ia.arquivoVaiAoProvedor(),
                contato.map(br.com.treinos.api.consultoria.Consultoria::whatsappParaLink).orElse(null),
                contato.map(br.com.treinos.api.consultoria.Consultoria::getEmailResponderPara).orElse(null),
                contato.map(br.com.treinos.api.consultoria.Consultoria::redesPreenchidas).orElse(null),
                contato.map(c -> c.getTotaisContam().name()).orElse(null),
                contato.map(br.com.treinos.api.consultoria.Consultoria::isAlunoTrocaLivre).orElse(null),
                contato.map(br.com.treinos.api.consultoria.Consultoria::isAlunosAnotamAquecimento).orElse(null),
                modoDoEditor, temSenha, suporteResumo, bloqueio, plano.emTeste(consultoriaId), dadosCobrancaPendentes, prazoTeste,
                agente.disponivel() && Papel.TREINADOR.name().equals(usuario.papel()),
                googleAgenda.habilitado() && Papel.TREINADOR.name().equals(usuario.papel()));
    }

    /**
     * {@code PUT /eu/modo-do-editor}: a preferência da conta do próprio treinador, por inteiro ({@code null} limpa e ele volta a
     * seguir o padrão da consultoria). Idempotente e sem auditoria (preferência pessoal, sem dado sensível).
     */
    @Transactional
    public br.com.treinos.api.consultoria.Consultoria.ModoDoEditor alterarModoDoEditor(UUID usuarioId,
            br.com.treinos.api.consultoria.Consultoria.ModoDoEditor modo) {
        Usuario usuario = usuarios.buscarParaAlterar(usuarioId)
                .filter(u -> u.getPapel() == Papel.TREINADOR && u.getConsultoriaId().equals(br.com.treinos.api.tenant.TenantContext.get()))
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
        if (usuario.getModoDoEditor() != modo) {
            usuario.alterarModoDoEditor(modo);
        }
        return modo;
    }

    /**
     * Cada troca de senha própria (e a exclusão da conta) passa pelo limite do login (IP e conta), como o MFA: sem isso quem tem a
     * sessão poderia adivinhar a senha atual sem freio. O balde é o da conta ({@code usuario:<id>}), não o do e-mail: o e-mail se
     * repete entre consultorias (V146) e quem tem uma conta com o e-mail alheio travaria o login da outra pessoa em todas. Lança
     * {@code LimiteLoginException} (429); a biblioteca não tem "limpar".
     */
    public void limitarTrocaDeSenha(UUID usuarioId, String ip) {
        limite.registrar(ip, baldeDaConta(usuarioId));
    }

    /** Balde do limite de login para quem já tem sessão: a conta, nunca o e-mail (que se repete entre consultorias). */
    public static String baldeDaConta(UUID usuarioId) {
        return "usuario:" + usuarioId;
    }

    /**
     * Troca a própria senha: confere a atual, incrementa a versão das credenciais (Bearer antigo recusado na hora),
     * encerra todas as sessões e devolve uma sessão nova para esta continuar aberta.
     */
    public Sessao trocarSenha(UsuarioAutenticado autenticado, String senhaAtual, String senhaNova, String ip) {
        long versao = transacao.execute(status -> {
            Usuario usuario = usuarios.buscarParaAlterar(autenticado.usuarioId())
                    .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
            if (!usuario.temSenha()) { // conta só com código no e-mail: não há senha atual para conferir
                throw new ConflictException("Você ainda não tem senha. Use \"Criar senha\".", "SEM_SENHA_DEFINIDA");
            }
            if (!passwordEncoder.matches(senhaAtual, usuario.getSenhaHash())) {
                throw new BadRequestException("A senha atual não confere.");
            }
            RegrasSenha.validar(senhaNova, usuario.getEmail());
            if (passwordEncoder.matches(senhaNova, usuario.getSenhaHash())) {
                throw new BadRequestException("A nova senha precisa ser diferente da atual.");
            }
            usuario.trocarSenha(passwordEncoder.encode(senhaNova));
            usuarios.saveAndFlush(usuario);
            if (usuario.getConsultoriaId() != null) {
                auditoria.registrarEvento("SENHA_ALTERADA", "USUARIO", usuario.getId(), "Trocou a própria senha.");
            }
            return usuario.getCredenciaisVersao();
        });
        return reabrirSessao(autenticado.usuarioId(), versao, ip);
    }

    /**
     * Depois de a versão das credenciais subir (troca de senha, ativação ou desativação do MFA): encerra as demais sessões do
     * usuário e abre uma nova para quem fez a troca continuar.
     */
    public Sessao reabrirSessao(UUID usuarioId, long versao, String ip) {
        String sujeito = usuarioId.toString();
        Usuario usuario = carregar(sujeito);
        autenticador.encerrarSessoes(sujeito);
        // Depois de encerrar: se apagar os tokens falhar, as sessões antigas já caíram junto com a senha nova.
        pushTokens.apagarDoUsuario(usuario.getConsultoriaId(), usuarioId); // o aparelho precisa pedir o push de novo
        return montar(usuario, autenticador.novaSessao(sujeito, versao, ip));
    }

    private Usuario carregar(String sujeito) {
        try {
            return usuarios.findById(UUID.fromString(sujeito)).filter(Usuario::isAtivo)
                    .orElseThrow(() -> new UnauthorizedException(SESSAO_INVALIDA));
        } catch (IllegalArgumentException semUuid) {
            throw new UnauthorizedException(SESSAO_INVALIDA);
        }
    }

    private static BadRequestException senhaIgualAProvisoria() {
        return new BadRequestException("A nova senha precisa ser diferente da que o treinador passou.");
    }

    /**
     * Todo caminho que abre sessão (login, renovação, convite aceito) passa por aqui: consultoria suspensa não entra. No teste
     * encerrado, quem tem {@code CONTA_LER} entra (só para assinar; o filtro JWT limita as rotas), os demais recebem 403. O APK
     * antigo, quando o Gustavo liga o bloqueio, também para aqui: sessão nova no BLOQUEIO, renovação só no TOTAL.
     */
    private void liberarAcesso(Usuario usuario) {
        liberarAcesso(usuario, false);
    }

    private void liberarAcesso(Usuario usuario, boolean renovacao) {
        var decisao = acesso.decidir(usuario);
        if (!decisao.entra()) {
            throw new AcessoBloqueadoException(decisao, doAlunoNoTesteEncerrado(usuario, decisao, renovacao));
        }
        bloqueioDoAndroid.exigirParaSessao(usuario.getEmail(), renovacao);
    }

    /**
     * O que a tela "Seu acesso está pausado" precisa: que é aluno e, só na entrada com a credencial conferida (senha ou código, nunca
     * na renovação), o WhatsApp público da consultoria, o mesmo que o aluno já lê no {@code GET /eu}.
     */
    private List<ApiError.FieldError> doAlunoNoTesteEncerrado(Usuario usuario, AcessoPorDireitos.Decisao decisao, boolean renovacao) {
        if (usuario.getPapel() != Papel.ALUNO || !AcessoPorDireitos.TESTE_ENCERRADO.equals(decisao.bloqueio())) {
            return List.of();
        }
        var doAluno = new ApiError.FieldError("PAPEL", Papel.ALUNO.name());
        String whatsapp = renovacao ? null : consultorias.findById(usuario.getConsultoriaId())
                .map(br.com.treinos.api.consultoria.Consultoria::whatsappParaLink).orElse(null);
        return whatsapp == null || whatsapp.isBlank() ? List.of(doAluno)
                : List.of(doAluno, new ApiError.FieldError("WHATSAPP_DO_TREINADOR", whatsapp));
    }

    private Sessao montar(Usuario usuario, Autenticador.Sessao sessao) {
        return leitura.execute(status -> new Sessao(sessao.accessToken(), sessao.expiraEmSegundos(), sessao.refreshToken(),
                UsuarioResumo.de(usuario), marca(usuario)));
    }

    private MarcaPublica marca(Usuario usuario) {
        return consultorias.findById(usuario.getConsultoriaId())
                .map(MarcaPublica::de)
                .orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada."));
    }

    private static String ipAtual() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes atributos) {
            HttpServletRequest requisicao = atributos.getRequest();
            return requisicao.getRemoteAddr();
        }
        return null;
    }

    private static UnauthorizedException credenciaisInvalidas() {
        return new UnauthorizedException("E-mail ou senha inválidos.", "CREDENCIAIS_INVALIDAS");
    }

    private static UnauthorizedException escolhaInvalida() {
        return new UnauthorizedException("A escolha da conta expirou. Entre de novo.", "ESCOLHA_INVALIDA");
    }

    /** O que o login (senha ou código) devolve: a sessão de uma conta ou a escolha entre várias. */
    public interface Entrada {
    }

    public record Sessao(String accessToken, long expiresIn, String refreshTokenBruto, UsuarioResumo usuario,
                         MarcaPublica marca) implements Entrada {
    }

    /** Várias contas aceitaram a credencial: o token (bruto, só aqui) e as contas para a tela "Entrar como". */
    public record Escolha(String token, List<ContaDaEscolha> contas) implements Entrada {
        @Override
        public String toString() {
            return "Escolha[contas=" + contas.size() + "]";
        }
    }

    public record ContaDaEscolha(UUID usuarioId, Papel papel, String consultoriaNome, String consultoriaLogoUrl) {
    }
}
