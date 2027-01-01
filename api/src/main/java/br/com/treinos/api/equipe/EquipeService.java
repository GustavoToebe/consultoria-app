package br.com.treinos.api.equipe;
import br.com.plataforma.comum.auth.Autenticador;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auth.*;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.EquipeDtos.*;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.*;
import br.com.plataforma.comum.web.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.beans.factory.annotation.Value;
import tools.jackson.databind.JsonNode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Toda mutação da equipe trava a consultoria: dois administradores não conseguem remover ambos ao mesmo tempo. */
@Service
public class EquipeService {
    private final PerfilRepository perfis;
    private final UsuarioRepository usuarios;
    private final UsuarioConviteRepository convites;
    private final ConsultoriaRepository consultorias;
    private final Autenticador autenticador;
    private final AcessoRetirado acessoRetirado;
    private final PasswordEncoder senhas;
    private final String appUrl;
    private final br.com.treinos.api.auditoria.Auditoria auditoria;
    private final PermissoesDoUsuario permissoesDoUsuario;
    private final br.com.treinos.api.conta.PlanoDaConsultoria plano;
    private final br.com.treinos.api.push.PushService push;
    private final br.com.treinos.api.profissionais.PerfilProfissionalService perfisPublicos;
    private final br.com.treinos.api.conversas.ConexaoDeConversasService conversasDoWhatsApp;
    public EquipeService(PerfilRepository perfis,UsuarioRepository usuarios,UsuarioConviteRepository convites,
                        ConsultoriaRepository consultorias,Autenticador autenticador,AcessoRetirado acessoRetirado,
                        PasswordEncoder senhas,@Value("${treinos.app-url}") String appUrl,br.com.treinos.api.auditoria.Auditoria auditoria,PermissoesDoUsuario permissoesDoUsuario,
                        br.com.treinos.api.conta.PlanoDaConsultoria plano,br.com.treinos.api.push.PushService push,
                        br.com.treinos.api.profissionais.PerfilProfissionalService perfisPublicos,
                        br.com.treinos.api.conversas.ConexaoDeConversasService conversasDoWhatsApp) {
        this.conversasDoWhatsApp=conversasDoWhatsApp;this.perfisPublicos=perfisPublicos;
        this.plano=plano;this.push=push;this.auditoria=auditoria;this.permissoesDoUsuario=permissoesDoUsuario;
        this.perfis=perfis;this.usuarios=usuarios;this.convites=convites;this.consultorias=consultorias;
        this.autenticador=autenticador;this.acessoRetirado=acessoRetirado;this.senhas=senhas;this.appUrl=appUrl.replaceAll("/+$","");
    }
    @Transactional(readOnly=true)
    public List<PerfilResponse> perfis() { return perfis.findAllByOrderByNomeAsc().stream().map(this::perfilResponse).toList(); }
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="PERFIL_CRIADO",entidade="PERFIL",resumo="Criou um perfil.")
    public PerfilResponse criarPerfil(PerfilRequest r) {
        travar();var permissoes=CatalogoPermissoes.validar(r.permissoes());
        boolean trava=Boolean.TRUE.equals(r.soAlunosProprios());
        exigirDentroDoTeto(ator(),permissoes,trava);
        nomeDisponivel(r.nome(),null);
        var p=new Perfil(r.nome().trim(),Buscas.opcional(r.descricao()),permissoes);
        p.alterar(p.getNome(),p.getDescricao(),r.ativo()==null || r.ativo(),permissoes);
        p.travarNosAlunosProprios(trava);
        return perfilResponse(perfis.saveAndFlush(p));
    }
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="PERFIL_ALTERADO",entidade="PERFIL",resumo="Editou um perfil.")
    public PerfilResponse alterarPerfil(UUID id,PerfilRequest r) {
        travar();var p=perfil(id);exigirEditavel(p);
        var permissoes=CatalogoPermissoes.validar(r.permissoes());
        var ator=ator();
        // Ausente mantém o gravado: o app que ainda não conhece o campo não destrava o perfil sem querer.
        boolean trava=r.soAlunosProprios()==null?p.isSoAlunosProprios():r.soAlunosProprios();
        exigirDentroDoTeto(ator,permissoes,trava);
        var antes=permissoesDoPerfil(p);
        exigirDentroDoTeto(ator,antes,p.isSoAlunosProprios());
        if(!ator.administrador() && p.getId().equals(ator.perfilId())) throw negada("Você não pode editar o perfil que você mesmo usa.");
        if(r.versao()==null || !r.versao().equals(p.getVersao())) throw new ConflictException("Outra pessoa alterou; recarregue.","CONFLITO_EDICAO");
        nomeDisponivel(r.nome(),id);
        boolean ativo=r.ativo()==null || r.ativo();
        // Desativar o perfil, tirar permissões ou ligar a trava dos próprios alunos derruba a sessão de quem o usa (como trocar de
        // perfil ou desativar o membro).
        boolean perdeAcesso=(p.isAtivo() && !ativo) || !permissoes.containsAll(antes) || (!p.isSoAlunosProprios() && trava);
        p.alterar(r.nome().trim(),Buscas.opcional(r.descricao()),ativo,permissoes);
        p.travarNosAlunosProprios(trava);
        if(perdeAcesso) usuarios.findByConsultoriaIdAndPerfilId(TenantContext.get(),p.getId()).forEach(m -> { m.invalidarCredenciais();autenticador.encerrarSessoes(m.getId().toString());push.apagarDoUsuario(TenantContext.get(),m.getId()); });
        var gravado=perfis.saveAndFlush(p);
        if(perdeAcesso) perfisPublicos.despublicarSemAcesso();
        return perfilResponse(gravado);
    }
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="PERFIL_DUPLICADO",entidade="PERFIL",resumo="Duplicou um perfil.")
    public PerfilResponse duplicarPerfil(UUID id) {
        travar();var original=perfil(id);
        exigirDentroDoTeto(ator(),permissoesDoPerfil(original),original.isSoAlunosProprios());
        String base=original.getNome();if(base.length()>100) base=base.substring(0,100);
        String nome=base+" (cópia)";for(int n=2;nomeExiste(nome,null);n++) nome=base+" (cópia "+n+")";
        var p=new Perfil(nome,original.getDescricao(),original.isAcessoTotal()?CatalogoPermissoes.CODIGOS:original.getPermissoes());
        p.travarNosAlunosProprios(original.isSoAlunosProprios());
        return perfilResponse(perfis.saveAndFlush(p));
    }
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="PERFIL_APAGADO",entidade="PERFIL",resumo="Apagou um perfil.")
    public void apagarPerfil(UUID id) {
        travar();var p=perfil(id);exigirEditavel(p);
        exigirDentroDoTeto(ator(),permissoesDoPerfil(p),p.isSoAlunosProprios()); // apagar também respeita o teto, como editar
        if(usuarios.countByConsultoriaIdAndPerfilId(TenantContext.get(),id)>0 || convites.countByPerfilIdAndUsadoEmIsNullAndExpiraEmAfter(id,Instant.now())>0)
            throw new ConflictException("Este perfil está vinculado a um membro ou convite.","PERFIL_EM_USO");
        convites.deleteByPerfilId(id);convites.flush();
        perfis.delete(p);perfis.flush();
    }
    @Transactional(readOnly=true)
    public List<UsuarioResponse> usuarios() {
        List<UsuarioResponse> lista=new ArrayList<>();
        for(var u:usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(TenantContext.get(),Papel.TREINADOR)) lista.add(usuarioResponse(u));
        for(var c:convites.findByUsadoEmIsNullOrderByCriadoEmDesc()) {
            var p=perfil(c.getPerfilId());lista.add(new UsuarioResponse(c.getId(),c.getNome(),c.getEmail(),p.getId(),p.getNome(),false,true,c.getExpiraEm(),null,null));
        }
        return List.copyOf(lista);
    }
    public record Responsavel(UUID id,String nome) { }
    @Transactional(readOnly=true)
    public List<Responsavel> responsaveis() {
        return usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(TenantContext.get(),Papel.TREINADOR).stream()
                .filter(Usuario::isAtivo).map(u -> new Responsavel(u.getId(),u.getNome())).toList();
    }
    /**
     * O código e o link voltam a quem convida (copiar, compartilhar) e o controller manda o link ao e-mail convidado. Só o link não
     * aceita: o aceite pede também o código de 6 dígitos enviado a esse e-mail ({@link #gerarCodigoDoAceite}).
     */
    public record ConviteGerado(String codigo,String link,Instant expiraEm) {
        @Override public String toString() { return "ConviteGerado[***]"; }
    }
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="USUARIO_CONVIDADO",entidade="USUARIO",resumo="Gerou um convite de equipe.")
    public ConviteGerado convidar(ConviteRequest r,UUID criadoPor) {
        travar();var p=perfil(r.perfilId());
        exigirPodeAtribuir(ator(),p);
        if(!p.isAtivo()) throw new BadRequestException("Escolha um perfil ativo.");
        String email=Emails.normalizar(r.email());if(usuarios.existeEmailNaConsultoria(TenantContext.get(),email)) throw new ConflictException("Este e-mail já tem uma conta.","EMAIL_EM_USO");
        // Substituir o convite pendente do mesmo e-mail é cancelá-lo: vale o teto do perfil dele, como em cancelarConvite.
        var ator=ator();
        for(var antigo:convites.findByEmailAndUsadoEmIsNull(email)) exigirPodeAtribuir(ator,perfil(antigo.getPerfilId()));
        convites.deleteByEmailAndUsadoEmIsNull(email);convites.flush();
        plano.exigirVagaDeMembro(); // depois de apagar o convite antigo do mesmo e-mail: reconvidar não conta duas vezes
        String codigo=OpaqueTokenGenerator.gerar();Instant expira=Instant.now().plus(7,ChronoUnit.DAYS);
        convites.saveAndFlush(new UsuarioConvite(r.nome().trim(),email,p.getId(),OpaqueTokenGenerator.hash(codigo),expira,criadoPor));
        return new ConviteGerado(codigo,appUrl+"/convite-equipe#"+codigo,expira);
    }
    /** Cancela convite ainda não aceito (vencido ou não), com o mesmo teto de quem convida; de outra consultoria ou já aceito = 404. */
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="CONVITE_EQUIPE_CANCELADO",entidade="USUARIO",resumo="Cancelou um convite de equipe.")
    public void cancelarConvite(UUID id) {
        travar();var c=convites.findById(id).filter(v -> v.getUsadoEm()==null).orElseThrow(EquipeService::naoEncontrado);
        exigirPodeAtribuir(ator(),perfil(c.getPerfilId()));
        convites.delete(c);convites.flush();
    }
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="USUARIO_ALTERADO",entidade="USUARIO",resumo="Editou nome, perfil ou situação de um membro.")
    public UsuarioResponse alterarUsuario(UUID id,UsuarioRequest r) {
        travar();var u=usuario(id);var p=perfil(r.perfilId());
        var anterior=perfil(u.getPerfilId());
        var ator=ator();
        if(!ator.administrador()) {
            if(anterior.isAcessoTotal()) throw negada("Somente administradores podem alterar administradores.");
            exigirPodeAtribuir(ator,anterior); // o perfil ATUAL do membro também precisa caber no teto (nome, situação e perfil)
            if(!u.getPerfilId().equals(p.getId())) {
                exigirPodeAtribuir(ator,p);
                if(u.getId().equals(ator.usuarioId())) throw negada("Você não pode trocar o seu próprio perfil.");
            }
        }
        if(!p.isAtivo()) throw new BadRequestException("Escolha um perfil ativo.");
        if(u.isAtivo() && anterior.isAcessoTotal() && (!r.ativo() || !p.isAcessoTotal()) && administradoresAtivos()<=1)
            throw new ConflictException("A consultoria precisa de pelo menos um administrador ativo.","ULTIMO_ADMINISTRADOR");
        if(!u.isAtivo() && r.ativo()) {
            plano.exigirFuncionalidade(br.com.treinos.api.conta.RecursosDoApp.FUNCIONALIDADE_EQUIPE);
            plano.exigirVagaDeMembro(); // reativar ocupa uma vaga; desativar e editar nunca são barrados
        }
        boolean troca=!u.getPerfilId().equals(p.getId());boolean desativar=u.isAtivo() && !r.ativo();
        u.alterarNome(r.nome().trim());u.alterarPerfil(p.getId());u.alterarAtivo(r.ativo());
        // Quem perdeu ou mudou de acesso deixa de receber push (o aviso de atenção depende do perfil); o app registra de novo ao abrir.
        if(troca || desativar) { acessoRetirado.encerrarSessoes(u);push.apagarDoUsuario(TenantContext.get(),u.getId()); }
        if(troca) auditoria.registrarEvento("USUARIO_PERFIL_ALTERADO","USUARIO",u.getId(),"Trocou o perfil de um membro.");
        if(desativar) auditoria.registrarEvento("USUARIO_DESATIVADO","USUARIO",u.getId(),"Desativou um membro.");
        usuarios.saveAndFlush(u);
        if(troca || desativar) perfisPublicos.despublicarSemAcesso();
        if(desativar) conversasDoWhatsApp.desconectarDoDono(u.getId());
        return usuarioResponse(u);
    }
    /** O que a tela de aceite mostra além da marca: o papel (nome do perfil), o e-mail convidado e se o aceite pede o código. */
    public record ConviteParaATela(String papel,String email,boolean exigeCodigo) {
        @Override public String toString() { return "ConviteParaATela[***]"; }
    }
    @Transactional(readOnly=true)
    public ConviteParaATela conviteParaATela(String hash) {
        var c=convites.findByCodigoHash(hash).filter(EquipeService::vivo).orElseThrow(EquipeService::conviteInvalido);
        return new ConviteParaATela(perfil(c.getPerfilId()).getNome(),c.getEmail(),!c.doSistema());
    }
    /** Código de 6 dígitos gerado para o e-mail do próprio convite (nunca outro). {@code toString} não mostra nada. */
    public record CodigoDoAceite(String email,String codigo) {
        @Override public String toString() { return "CodigoDoAceite[***]"; }
    }
    /** Espera mínima entre dois envios do código do mesmo convite. */
    public static final java.time.Duration INTERVALO_DO_CODIGO=java.time.Duration.ofSeconds(60);
    /**
     * Troca o código do aceite (o anterior deixa de valer) e devolve o e-mail do convite com o código, para o controller mandar depois
     * do commit. Convite do sistema não usa código: o mesmo 404 do convite inválido. Antes de {@link #INTERVALO_DO_CODIGO} desde o
     * último envio, 429 com {@code Retry-After}. A auditoria sai sem autor (a rota é pública).
     */
    @Transactional
    public CodigoDoAceite gerarCodigoDoAceite(String hash) {
        var c=convites.travarPorHash(hash).filter(EquipeService::vivo).filter(v -> !v.doSistema()).orElseThrow(EquipeService::conviteInvalido);
        Instant agora=Instant.now();
        if(c.getCodigoAceiteEnviadoEm()!=null) {
            long falta=java.time.Duration.between(agora,c.getCodigoAceiteEnviadoEm().plus(INTERVALO_DO_CODIGO)).toMillis();
            if(falta>0) throw new MuitasRequisicoesException(Math.max(1,(falta+999)/1000));
        }
        String codigo=CodigoDeSeisDigitos.gerar();
        c.novoCodigoDeAceite(hashDoCodigoDoAceite(c.getId(),codigo),agora.plus(CodigoDeSeisDigitos.VALIDADE),agora);
        convites.saveAndFlush(c);
        auditoria.registrarDoSistema(TenantContext.get(),"CONVITE_EQUIPE_CODIGO_ENVIADO","USUARIO",null,"Enviou o código do aceite de um convite de equipe.");
        return new CodigoDoAceite(c.getEmail(),codigo);
    }
    public enum ConferenciaDoCodigo { VALEU, ERROU, SEM_CODIGO, CONVITE_INVALIDO }
    /**
     * Primeira fase do aceite: confere o código do e-mail sem consumir nada e <b>sem lançar</b>, para o erro somado ficar gravado
     * (no 5º o código sai). O aceite ({@link #aceitar}) confere de novo sob a trava antes de criar a conta.
     */
    @Transactional
    public ConferenciaDoCodigo conferirCodigoDoAceite(String hash,String codigo) {
        var c=convites.travarPorHash(hash).filter(EquipeService::vivo).orElse(null);
        if(c==null) return ConferenciaDoCodigo.CONVITE_INVALIDO;
        if(c.doSistema()) return ConferenciaDoCodigo.VALEU;
        Instant agora=Instant.now();
        if(!c.temCodigoDeAceite(agora,CodigoDeSeisDigitos.TENTATIVAS_POR_CODIGO)) {
            if(c.getCodigoAceiteHash()!=null) { c.apagarCodigoDeAceite();convites.saveAndFlush(c); }
            return ConferenciaDoCodigo.SEM_CODIGO;
        }
        if(CodigoDeSeisDigitos.confere(hashDoCodigoDoAceite(c.getId(),CodigoDeSeisDigitos.limpar(codigo)),c.getCodigoAceiteHash())) return ConferenciaDoCodigo.VALEU;
        c.errouCodigoDeAceite(CodigoDeSeisDigitos.TENTATIVAS_POR_CODIGO);convites.saveAndFlush(c);
        return ConferenciaDoCodigo.ERROU;
    }
    /** 400 do código do e-mail errado, vencido, já usado ou ausente (nunca 401: o app trataria como sessão perdida). */
    public static BadRequestException codigoDoAceiteInvalido() { return new BadRequestException("Código inválido ou expirado.","CODIGO_INVALIDO"); }
    /**
     * SHA-256 do código com o id do convite como sal: o código de um convite nunca vale em outro. A proteção de verdade são os limites
     * (5 erros por código, 10 por consultoria e e-mail convidado por dia, reenvio a cada 60 s).
     */
    // shortcut: SHA-256 salgado em vez de HMAC com segredo do servidor, como o OtpAlunoService; trocar junto com ele.
    static String hashDoCodigoDoAceite(UUID conviteId,String codigo) {
        return OpaqueTokenGenerator.hash(conviteId+":CONVITE_EQUIPE:"+codigo);
    }
    private static boolean vivo(UsuarioConvite c) { return c.getUsadoEm()==null && c.getExpiraEm().isAfter(Instant.now()); }
    /**
     * Cria a conta do membro. O convite de uma consultoria exige o código de 6 dígitos vivo enviado ao e-mail convidado
     * (conferido de novo aqui, sob a trava: um reenvio entre as duas fases derruba o código anterior); o do sistema não.
     */
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="CONVITE_EQUIPE_ACEITO",entidade="USUARIO",resumo="Aceitou um convite de equipe.")
    public Usuario aceitar(String hash,String senha,String codigoDoEmail) {
        travar();var c=convites.travarPorHash(hash).filter(EquipeService::vivo).orElseThrow(EquipeService::conviteInvalido);
        if(!c.doSistema() && !(c.temCodigoDeAceite(Instant.now(),CodigoDeSeisDigitos.TENTATIVAS_POR_CODIGO)
                && CodigoDeSeisDigitos.confere(hashDoCodigoDoAceite(c.getId(),CodigoDeSeisDigitos.limpar(codigoDoEmail)),c.getCodigoAceiteHash())))
            throw codigoDoAceiteInvalido();
        var p=perfil(c.getPerfilId());if(!p.isAtivo() || usuarios.existeEmailNaConsultoria(TenantContext.get(),c.getEmail())) throw conviteInvalido();
        RegrasSenha.validar(senha,c.getEmail());
        var u=Usuario.treinador(TenantContext.get(),c.getEmail(),c.getNome(),senhas.encode(senha));u.alterarPerfil(p.getId());
        usuarios.saveAndFlush(u);c.consumir();convites.saveAndFlush(c);return u;
    }
    @Transactional
    public void meuPerfil(UUID id,MeuPerfilRequest r) {
        var u=usuarios.buscarParaAlterar(id).filter(v -> v.getConsultoriaId().equals(TenantContext.get())).orElseThrow(EquipeService::naoEncontrado);
        u.alterarNome(r.nome().trim());u.alterarTelefone(Formatos.telefone(r.telefone()));usuarios.saveAndFlush(u);
    }
    /** Quem age: lido do banco a cada chamada, nunca do token. Sem usuário autenticado nada é permitido. */
    private record Ator(UUID usuarioId,UUID perfilId,boolean administrador,Set<String> permissoes,boolean soAlunosProprios) { }
    private Ator ator() {
        var auth=SecurityContextHolder.getContext().getAuthentication();
        if(auth==null || !(auth.getPrincipal() instanceof UsuarioAutenticado eu)) throw negada(MENSAGEM_TETO);
        var u=usuarios.findById(eu.usuarioId()).filter(v -> v.getConsultoriaId().equals(TenantContext.get())).orElseThrow(() -> negada(MENSAGEM_TETO));
        var p=u.getPerfilId()==null?null:perfis.buscar(u.getPerfilId(),TenantContext.get()).filter(Perfil::isAtivo).orElse(null);
        if(p==null) throw negada(MENSAGEM_TETO);
        return new Ator(u.getId(),p.getId(),p.isAcessoTotal(),permissoesDoUsuario.codigos(u),p.isSoAlunosProprios());
    }
    private static Set<String> permissoesDoPerfil(Perfil p) { return p.isAcessoTotal()?CatalogoPermissoes.CODIGOS:p.getPermissoes(); }
    /**
     * A trava dos próprios alunos reduz poder: perfil travado cabe no teto de qualquer um; perfil sem trava não cabe no teto de
     * quem está travado (ele daria a outro o que não tem). Desligar a trava, portanto, só quem não a tem (ou o Administrador).
     */
    private static void exigirDentroDoTeto(Ator ator,Set<String> permissoes,boolean perfilTravado) {
        if(ator.administrador()) return;
        if(!ator.permissoes().containsAll(permissoes) || (ator.soAlunosProprios() && !perfilTravado)) throw negada(MENSAGEM_TETO);
    }
    /** Perfil de acesso total só um administrador atribui; os demais só os que cabem nas permissões de quem atribui. */
    private static void exigirPodeAtribuir(Ator ator,Perfil perfil) {
        if(ator.administrador()) return;
        if(perfil.isAcessoTotal()) throw negada(MENSAGEM_TETO);
        exigirDentroDoTeto(ator,permissoesDoPerfil(perfil),perfil.isSoAlunosProprios());
    }
    private static final String MENSAGEM_TETO="Você não pode dar permissões que não tem.";
    private static ForbiddenException negada(String mensagem) { return new ForbiddenException(mensagem,"PERMISSAO_NEGADA"); }
    private long administradoresAtivos() {
        return usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(TenantContext.get(),Papel.TREINADOR).stream()
            .filter(Usuario::isAtivo).filter(u -> { var p=perfil(u.getPerfilId());return p.isAtivo() && p.isAcessoTotal(); }).count();
    }
    private Perfil perfil(UUID id) { return perfis.buscar(id,TenantContext.get()).orElseThrow(EquipeService::naoEncontrado); }
    /** Membro da equipe; o usuário técnico do suporte (V149) não é membro: 404, como fora da consultoria. */
    private Usuario usuario(UUID id) { return usuarios.buscarParaAlterar(id).filter(u -> u.getConsultoriaId().equals(TenantContext.get()) && u.getPapel()==Papel.TREINADOR && !u.isTecnico()).orElseThrow(EquipeService::naoEncontrado); }
    private void travar() { Exigir.existe(consultorias.travar(TenantContext.get()),EquipeService::naoEncontrado); }
    private PerfilResponse perfilResponse(Perfil p) { return new PerfilResponse(p.getId(),p.getNome(),p.getDescricao(),p.isAcessoTotal(),p.isSistema(),p.isAtivo(),p.isAcessoTotal()?CatalogoPermissoes.CODIGOS:p.getPermissoes(),AlunosDoEscopo.ativo()?null:usuarios.countByConsultoriaIdAndPerfilId(TenantContext.get(),p.getId()),p.getVersao(),p.isSoAlunosProprios()); }
    private UsuarioResponse usuarioResponse(Usuario u) { var p=perfil(u.getPerfilId());return new UsuarioResponse(u.getId(),u.getNome(),u.getEmail(),p.getId(),p.getNome(),u.isAtivo(),false,null,u.getUltimoLoginEm(),u.getLimiteDeAlunos()); }
    private boolean nomeExiste(String nome,UUID exceto) { return perfis.findAllByOrderByNomeAsc().stream().anyMatch(p -> !p.getId().equals(exceto) && p.getNome().equalsIgnoreCase(nome.trim())); }
    private void nomeDisponivel(String nome,UUID exceto) { if(nomeExiste(nome,exceto)) throw new ConflictException("Já existe um perfil com este nome.","NOME_EM_USO"); }
    private static void exigirEditavel(Perfil p) { if(p.isSistema()) throw new ConflictException("O perfil Administrador é do sistema.","PERFIL_DE_SISTEMA"); }
    private static NaoEncontradoException naoEncontrado() { return new NaoEncontradoException("Recurso não encontrado."); }
    public static NaoEncontradoException conviteInvalido() { return new NaoEncontradoException("Convite inválido ou expirado."); }
    /**
     * Limite de alunos do membro (D13, D14): só o Administrador (perfil de acesso total) grava; {@code null} apaga; de 0 a 999, senão 422
     * no campo {@code limite} sem repetir o valor. Rota própria, para o {@code PUT /usuarios/{id}} não apagar o limite sem querer.
     * Não mexe em aluno nenhum (D4). A auditoria tem resumo fixo, sem o valor nem o nome.
     */
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="USUARIO_LIMITE_DE_ALUNOS_ALTERADO",entidade="USUARIO",resumo="Alterou o limite de alunos de um membro.")
    public void definirLimiteDeAlunos(UUID id,JsonNode corpo) {
        if(!ator().administrador()) throw negada("Somente administradores definem o limite de alunos.");
        travar();var u=usuario(id);
        // O campo é obrigatório: {} ou {"limites":5} não apagam o limite (só {"limite":null} apaga, D13).
        if(corpo==null || !corpo.isObject() || !corpo.has("limite")) throw limiteInvalido();
        JsonNode valor=corpo.get("limite");
        Integer limite=null;
        if(!valor.isNull()) {
            // Só número inteiro de verdade: 1.5, 7.0, "7" e true não são arredondados nem convertidos (D14).
            if(!valor.isIntegralNumber() || !valor.canConvertToInt()) throw limiteInvalido();
            limite=valor.intValue();
        }
        if(limite!=null && (limite<0 || limite>LIMITE_MAXIMO_DE_ALUNOS)) throw limiteInvalido();
        u.alterarLimiteDeAlunos(limite);usuarios.saveAndFlush(u);
    }
    private static final int LIMITE_MAXIMO_DE_ALUNOS=999;
    private static ValidacaoException limiteInvalido() {
        return new ValidacaoException("Confira os campos.","LIMITE_DE_ALUNOS_INVALIDO",List.of(new ApiError.FieldError("limite",
            "Informe um número inteiro de 0 a "+LIMITE_MAXIMO_DE_ALUNOS+", ou deixe em branco para não ter limite.")));
    }
}
