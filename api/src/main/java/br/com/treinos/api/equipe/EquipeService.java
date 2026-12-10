package br.com.treinos.api.equipe;
import br.com.plataforma.comum.auth.Autenticador;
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
    private final PasswordEncoder senhas;
    private final String appUrl;
    private final br.com.treinos.api.auditoria.Auditoria auditoria;
    private final PermissoesDoUsuario permissoesDoUsuario;
    private final br.com.treinos.api.conta.PlanoDaConsultoria plano;
    private final br.com.treinos.api.push.PushService push;
    public EquipeService(PerfilRepository perfis,UsuarioRepository usuarios,UsuarioConviteRepository convites,
                        ConsultoriaRepository consultorias,Autenticador autenticador,
                        PasswordEncoder senhas,@Value("${treinos.app-url}") String appUrl,br.com.treinos.api.auditoria.Auditoria auditoria,PermissoesDoUsuario permissoesDoUsuario,
                        br.com.treinos.api.conta.PlanoDaConsultoria plano,br.com.treinos.api.push.PushService push) {
        this.plano=plano;this.push=push;this.auditoria=auditoria;this.permissoesDoUsuario=permissoesDoUsuario;
        this.perfis=perfis;this.usuarios=usuarios;this.convites=convites;this.consultorias=consultorias;
        this.autenticador=autenticador;this.senhas=senhas;this.appUrl=appUrl.replaceAll("/+$","");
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
        return perfilResponse(perfis.saveAndFlush(p));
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
    /** O link volta só para o controller mandar ao e-mail convidado; nunca à resposta de quem convida. */
    public record ConviteGerado(String link,Instant expiraEm) { }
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
        return new ConviteGerado(appUrl+"/convite-equipe#"+codigo,expira);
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
        if(troca || desativar) { autenticador.encerrarSessoes(u.getId().toString());push.apagarDoUsuario(TenantContext.get(),u.getId()); }
        if(troca) auditoria.registrarEvento("USUARIO_PERFIL_ALTERADO","USUARIO",u.getId(),"Trocou o perfil de um membro.");
        if(desativar) auditoria.registrarEvento("USUARIO_DESATIVADO","USUARIO",u.getId(),"Desativou um membro.");
        usuarios.saveAndFlush(u);return usuarioResponse(u);
    }
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="CONVITE_EQUIPE_ACEITO",entidade="USUARIO",resumo="Aceitou um convite de equipe.")
    public Usuario aceitar(String hash,String senha) {
        travar();var c=convites.travarPorHash(hash).filter(v -> v.getUsadoEm()==null && v.getExpiraEm().isAfter(Instant.now())).orElseThrow(EquipeService::conviteInvalido);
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
    private Usuario usuario(UUID id) { return usuarios.buscarParaAlterar(id).filter(u -> u.getConsultoriaId().equals(TenantContext.get()) && u.getPapel()==Papel.TREINADOR).orElseThrow(EquipeService::naoEncontrado); }
    private void travar() { Exigir.existe(consultorias.travar(TenantContext.get()),EquipeService::naoEncontrado); }
    private PerfilResponse perfilResponse(Perfil p) { return new PerfilResponse(p.getId(),p.getNome(),p.getDescricao(),p.isAcessoTotal(),p.isSistema(),p.isAtivo(),p.isAcessoTotal()?CatalogoPermissoes.CODIGOS:p.getPermissoes(),usuarios.countByConsultoriaIdAndPerfilId(TenantContext.get(),p.getId()),p.getVersao(),p.isSoAlunosProprios()); }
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
