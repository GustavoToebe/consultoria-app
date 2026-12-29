package br.com.treinos.api.auditoria;
import br.com.treinos.api.auth.*;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.*;
import br.com.plataforma.comum.web.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.data.domain.PageRequest;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

@Service
public class Auditoria {
    private final AuditoriaGravacao gravacao;
    private final AuditoriaRepository eventos;
    private final UsuarioRepository usuarios;
    private final ConsultoriaRepository consultorias;
    private final ObjetoDaAuditoria objetos;
    private final br.com.treinos.api.integracao.SuporteRepositorio suportes;
    public Auditoria(AuditoriaGravacao gravacao,AuditoriaRepository eventos,UsuarioRepository usuarios,ConsultoriaRepository consultorias,ObjetoDaAuditoria objetos,
                     br.com.treinos.api.integracao.SuporteRepositorio suportes) {
        this.gravacao=gravacao;this.eventos=eventos;this.usuarios=usuarios;this.consultorias=consultorias;this.objetos=objetos;this.suportes=suportes;
    }
    /** Não lê texto de argumentos nem DTOs: resumo é literal fixo da anotação. */
    public void registrar(Auditar evento,Object resultado,Object[] argumentos) {
        var auth=SecurityContextHolder.getContext().getAuthentication();
        UUID uid=null;
        if(auth!=null && auth.getPrincipal() instanceof UsuarioAutenticado eu) uid=eu.usuarioId();
        else if(resultado instanceof Usuario u) uid=u.getId();
        else if(resultado instanceof AuthService.Sessao s) uid=s.usuario().id();
        if(uid==null) return; // Seed e tarefas internas não representam uma ação de usuário.
        var usuario=usuarios.findById(uid).orElseThrow(() -> new IllegalStateException("Autor da ação não encontrado."));
        if(TenantContext.get()!=null && !TenantContext.get().equals(usuario.getConsultoriaId()))
            throw new IllegalStateException("Autor da ação fora da consultoria.");
        UUID entidadeId=idDoResultado(resultado);
        if(entidadeId==null && argumentos.length>0 && argumentos[0] instanceof UUID id) entidadeId=id;
        String acao=evento.acao();String entidade=evento.entidade();String resumo=evento.resumo();
        boolean publicou=acao.equals("PLANO_PUBLICADO");
        if((publicou || acao.equals("PLANO_COPIADO")) && resultado instanceof br.com.treinos.api.planos.dto.PlanoDtos.PlanoDetalhe<?> p) {
            String tipo=switch(p.rascunho()) {
                case br.com.treinos.api.treino.ConteudoTreino t -> "TREINO";
                case br.com.treinos.api.dieta.ConteudoDieta d -> "DIETA";
                case br.com.treinos.api.receitas.ConteudoMobilidade m -> "MOBILIDADE";
                default -> throw new IllegalStateException("Tipo de plano sem evento de auditoria.");
            };
            String nome=tipo.toLowerCase(java.util.Locale.ROOT);
            boolean masculino=tipo.equals("TREINO");
            entidade=tipo;
            if(publicou) {
                acao=tipo+(masculino?"_PUBLICADO":"_PUBLICADA");
                resumo="Publicou uma versão de "+nome+" (v"+p.plano().versaoPublicada()+").";
            } else {
                acao=tipo+(masculino?"_COPIADO":"_COPIADA");
                resumo="Copiou um plano de "+nome+" para outro aluno.";
            }
        }
        gravar(usuario,acao,entidade,entidadeId,resumo);
    }
    public void registrarEvento(String acao,String entidade,UUID id,String resumo) { registrarEvento(acao,entidade,id,resumo,null); }
    /** {@code camposAlterados}: só os nomes de exibição dos campos que mudaram (ver {@link #limparCampos}), nunca valores. */
    public void registrarEvento(String acao,String entidade,UUID id,String resumo,List<String> camposAlterados) {
        var auth=SecurityContextHolder.getContext().getAuthentication();
        if(auth!=null && auth.getPrincipal() instanceof UsuarioAutenticado eu) {
            var autor=usuarios.findById(eu.usuarioId()).filter(u -> u.getConsultoriaId().equals(TenantContext.get()))
                    .orElseThrow(() -> new IllegalStateException("Autor da ação não encontrado."));
            gravar(autor,acao,entidade,id,resumo,limparCampos(camposAlterados));
        }
    }
    /**
     * Evento de uma sessão de suporte da Central fora dela (a troca do código, rota pública): autor = usuário técnico, sessão =
     * {@code suporteId} (nome, e-mail e motivo ficam em {@code suporte_codigo}). Dentro da sessão, os demais métodos já gravam o
     * {@code suporte_id} ({@link AuditoriaGravacao}). Na transação de quem chama.
     */
    public void registrarDoSuporte(UUID consultoriaId,UUID usuarioTecnico,UUID suporteId,String acao,String entidade,UUID entidadeId,String resumo) {
        String ip=null;String agente=null;
        if(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            ip=limitar(attrs.getRequest().getRemoteAddr(),45);agente=limitar(attrs.getRequest().getHeader("User-Agent"),200);
        }
        gravacao.gravar(consultoriaId,usuarioTecnico,acao,entidade,entidadeId,resumo,ip,agente,suporteId);
    }
    /** Evento sem usuário (conciliação do provedor, tarefa interna): grava com autor nulo, na transação de quem chama. */
    public void registrarDoSistema(UUID consultoriaId,String acao,String entidade,UUID entidadeId,String resumo) {
        gravacao.gravar(consultoriaId,null,acao,entidade,entidadeId,resumo,null,null);
    }
    @Transactional
    public void bloqueioLogin(String email) {
        usuarios.buscarTodosPorEmail(Emails.normalizar(email)).forEach(u -> gravar(u,"LOGIN_BLOQUEADO","USUARIO",u.getId(),"Login bloqueado por excesso de tentativas."));
    }
    /** Chamada dentro da transação da redefinição por link: se a troca desfaz, o evento também. */
    @Transactional
    public void senhaRedefinida(Usuario u) {
        gravar(u,"SENHA_REDEFINIDA","USUARIO",u.getId(),"Redefiniu a senha pelo link do e-mail.");
    }
    /** Troca da senha provisória no primeiro login (rota global, sem {@code TenantContext}): o autor é o próprio usuário. */
    @Transactional
    public void senhaDoPrimeiroAcesso(Usuario u) {
        gravar(u,"SENHA_ALTERADA","USUARIO",u.getId(),"Trocou a senha provisória no primeiro acesso.");
    }
    /** Aceite dado na confirmação do cadastro (rota global, sem {@code TenantContext}), na transação de quem chama. */
    public void termosAceitosNoCadastro(Usuario u) {
        gravar(u,"TERMOS_ACEITOS","USUARIO",u.getId(),"Aceitou o termo de uso e o aviso de privacidade.");
    }
    private void gravar(Usuario u,String acao,String entidade,UUID id,String resumo) { gravar(u,acao,entidade,id,resumo,null); }
    private void gravar(Usuario u,String acao,String entidade,UUID id,String resumo,List<String> campos) {
        String ip=null;String agente=null;
        if(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            ip=limitar(attrs.getRequest().getRemoteAddr(),45);agente=limitar(attrs.getRequest().getHeader("User-Agent"),200);
        }
        // Sem campos, o ponto único de gravação continua sendo o gravar de 8 argumentos (os testes simulam a falha da auditoria nele).
        if(campos==null||campos.isEmpty()) gravacao.gravar(u.getConsultoriaId(),u.getId(),acao,entidade,id,resumo,ip,agente);
        else gravacao.gravarComCampos(u.getConsultoriaId(),u.getId(),acao,entidade,id,resumo,ip,agente,campos);
    }
    static final int MAXIMO_CAMPOS=50;
    static final int TAMANHO_CAMPO=60;
    /** Sem repetidos nem vazios, na ordem recebida; até {@value #MAXIMO_CAMPOS} nomes de {@value #TAMANHO_CAMPO} caracteres, sem vírgula (o separador gravado). */
    static List<String> limparCampos(List<String> campos) {
        if(campos==null) return null;
        return campos.stream().filter(java.util.Objects::nonNull).map(c -> c.replace(",","").trim()).filter(c -> !c.isEmpty())
                .map(c -> c.substring(0,Math.min(TAMANHO_CAMPO,c.length()))).distinct().limit(MAXIMO_CAMPOS).toList();
    }
    private static String limitar(String texto,int tamanho) {
        if(texto==null) return null;String limpo=texto.replaceAll("[\\p{Cntrl}]","");return limpo.substring(0,Math.min(tamanho,limpo.length()));
    }
    private static UUID idDoResultado(Object resultado) {
        if(resultado instanceof Usuario u) return u.getId();
        if(resultado instanceof br.com.treinos.api.planos.dto.PlanoDtos.PlanoDetalhe<?> p) return p.plano().id();
        if(resultado!=null && resultado.getClass().isRecord()) {
            try { Object valor=resultado.getClass().getMethod("id").invoke(resultado);return valor instanceof UUID id?id:null; }
            catch(ReflectiveOperationException semId) { return null; }
        }
        return null;
    }
    /**
     * {@code usuarioPerfil}: nome do perfil de acesso atual do autor (membro desativado mantém o perfil; a equipe não apaga
     * usuários); nulo para o Sistema, autor sem perfil (aluno) ou não encontrado nesta consultoria.
     */
    /** {@code aPedidoDe}: quando foi o assistente, a pessoa que pediu; {@code nomeUsuario} é então o nome dele. */
    public record Evento(UUID id,UUID usuarioId,String nomeUsuario,String usuarioPerfil,String acao,String entidade,UUID entidadeId,String resumo,Instant criadoEm,String objetoNome,String origem,List<String> camposAlterados,String aPedidoDe) { }
    public record Pagina(List<Evento> itens,long total,int pagina) { }
    public record Pessoa(UUID id,String nome) { }
    @Transactional(readOnly=true)
    public List<Pessoa> pessoas() {
        return usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(TenantContext.get(),Papel.TREINADOR)
                .stream().map(u -> new Pessoa(u.getId(),u.getNome())).toList();
    }
    /** Entrada do operador da Central em suporte; o motivo é lido de {@code suporte_codigo} só na listagem, nunca gravado no resumo. */
    public static final String SUPORTE_INICIADO="SUPORTE_INICIADO";
    public static final String SUPORTE_ENCERRADO="SUPORTE_ENCERRADO";
    /** {@code usuarioId=sistema}: os eventos sem autor (do sistema, como a baixa confirmada pela InfinitePay). */
    public static final String SISTEMA = "sistema";
    private static final java.util.regex.Pattern ACAO = java.util.regex.Pattern.compile("[A-Z][A-Z0-9_]{0,79}");
    /** Teto de {@code acao} neste endpoint (o maior atalho do app, Alunos, passa de 100 códigos); {@code acaoExceto} usa o teto padrão (50). */
    private static final int MAXIMO_ACOES = 150;
    private static final int MAXIMO_BUSCA = 100;
    private static final UUID NINGUEM = new UUID(0L, 0L);

    /**
     * Lista paginada, mais recentes primeiro. Filtros opcionais e combinados com E: período (dias de Brasília),
     * {@code usuarioId} repetível (ids de usuários desta consultoria, senão 404, e/ou {@value #SISTEMA}) e {@code acao}
     * repetível (códigos em maiúsculas; outro formato = 400 {@code FILTRO_INVALIDO}, sem repetir o valor; até 150) e
     * {@code acaoExceto} repetível (mesmo formato, até 50): exclui essas ações, combinada com os demais filtros, e {@code busca}: texto
     * livre que contém-se, sem caixa nem acento, no resumo, no nome do autor, no nome do objeto (o que o leitor pode ver) e na origem;
     * em branco é ignorada, mais de {@value #MAXIMO_BUSCA} caracteres = 400 {@code FILTRO_INVALIDO}.
     */
    @Transactional(readOnly=true)
    public Pagina listar(LocalDate de,LocalDate ate,List<String> usuarioId,List<String> acao,List<String> acaoExceto,String busca,int pagina) {
        FiltrosDeLista.exigirPeriodoNaFaixa(de,ate,0,"PERIODO_INVALIDO");
        java.util.Set<UUID> ids=new java.util.LinkedHashSet<>();
        boolean sistema=false;
        for(String v:FiltrosDeLista.valores(usuarioId,"usuarioId")) {
            if(SISTEMA.equalsIgnoreCase(v)) sistema=true; else ids.add(FiltrosDeLista.uuid(v,"usuarioId"));
        }
        java.util.Set<String> acoes=new java.util.LinkedHashSet<>();
        for(String v:FiltrosDeLista.valores(acao,"acao",MAXIMO_ACOES)) {
            if(!ACAO.matcher(v).matches()) throw FiltrosDeLista.invalido("acao");
            acoes.add(v);
        }
        java.util.Set<String> exceto=new java.util.LinkedHashSet<>();
        for(String v:FiltrosDeLista.valores(acaoExceto,"acaoExceto")) {
            if(!ACAO.matcher(v).matches()) throw FiltrosDeLista.invalido("acaoExceto");
            exceto.add(v);
        }
        if(!ids.isEmpty()) {
            long daConsultoria=usuarios.findAllById(ids).stream().filter(u -> TenantContext.get().equals(u.getConsultoriaId())).count();
            if(daConsultoria!=ids.size()) throw new NaoEncontradoException("Usuário não encontrado.");
        }
        String termo=busca==null?"":busca.trim();
        if(termo.length()>MAXIMO_BUSCA) throw FiltrosDeLista.invalido("busca");
        var textual=termo.isEmpty()?AuditoriaRepository.Busca.NENHUMA:objetos.busca(Buscas.semAcento(termo),Buscas.padraoSemAcento(termo));
        Instant inicio=de==null?Instant.EPOCH:de.atStartOfDay(Fuso.BRASILIA).toInstant();
        Instant fim=ate==null?Instant.now().plus(1,ChronoUnit.DAYS):ate.plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant();
        boolean filtraUsuarios=!ids.isEmpty()||sistema;
        // As coleções nunca vão vazias à consulta: sem filtro a flag desliga o trecho.
        var lista=eventos.buscar(inicio,fim,filtraUsuarios,ids.isEmpty()?java.util.Set.of(NINGUEM):ids,sistema,
                !acoes.isEmpty(),acoes.isEmpty()?java.util.Set.of(""):acoes,
                !exceto.isEmpty(),exceto.isEmpty()?java.util.Set.of(""):exceto,textual,PageRequest.of(Math.max(0,pagina),50));
        var registros=lista.getContent();
        var nomes=objetos.nomes(registros);
        var itens=new java.util.ArrayList<Evento>(registros.size());
        var autores=new java.util.HashMap<UUID,Autor>();
        // Sessões de suporte citadas na página: o autor é o operador da Central; a entrada mostra também o motivo.
        var suportesDaPagina=suportes.daConsultoria(TenantContext.get(),registros.stream().map(RegistroAuditoria::getSuporteId)
                .filter(java.util.Objects::nonNull).collect(java.util.stream.Collectors.toSet()));
        for(int i=0;i<registros.size();i++) {
            var a=registros.get(i);
            var suporte=a.getSuporteId()==null?null:suportesDaPagina.get(a.getSuporteId());
            Autor autor=suporte!=null?new Autor("Suporte — "+suporte.operadorNome()+" ("+suporte.operadorEmail()+")",null)
                    :a.getUsuarioId()==null?Autor.SISTEMA:autores.computeIfAbsent(a.getUsuarioId(),this::autor);
            String resumo=suporte!=null && SUPORTE_INICIADO.equals(a.getAcao())?a.getResumo()+" Motivo: "+suporte.motivo():a.getResumo();
            String agente=a.getAgenteNome();
            itens.add(new Evento(a.getId(),a.getUsuarioId(),agente==null?autor.nome():agente,agente==null?autor.perfil():null,a.getAcao(),
                    a.getEntidade(),a.getEntidadeId(),resumo,a.getCriadoEm(),nomes.get(i),
                    agente==null?OrigemDoAcesso.de(a.getUserAgent()):agente+", a pedido de "+autor.nome(),campos(a.getCamposAlterados()),
                    agente==null?null:autor.nome()));
        }
        return new Pagina(itens,lista.getTotalElements(),Math.max(0,pagina));
    }
    private static List<String> campos(String gravado) {
        return gravado==null||gravado.isBlank()?null:List.of(gravado.split(","));
    }
    /** Sem usuário é evento do sistema (ver {@link #registrarDoSistema}). */
    private record Autor(String nome,String perfil) { static final Autor SISTEMA=new Autor("Sistema",null); }
    private Autor autor(UUID usuarioId) {
        UUID consultoria=TenantContext.get();
        return usuarios.findById(usuarioId).filter(u -> u.getConsultoriaId().equals(consultoria))
                .map(u -> new Autor(u.getNome(),u.getPerfilId()==null?null:eventos.nomeDoPerfil(u.getPerfilId(),consultoria).orElse(null)))
                .orElse(new Autor("—",null));
    }
    @Scheduled(cron="0 20 3 * * *",zone="America/Sao_Paulo") @Transactional
    public void limparAntigos() {
        Instant limite=LocalDate.now(Fuso.BRASILIA).minusYears(1).atStartOfDay(Fuso.BRASILIA).toInstant();
        consultorias.findAll().forEach(c -> gravacao.limpar(c.getId(),limite));
        suportes.limpar(limite);
    }
}
