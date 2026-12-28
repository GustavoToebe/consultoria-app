package br.com.treinos.api.auditoria;
import br.com.treinos.api.web.Buscas;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.time.Instant;
import java.util.Collection;
import java.util.UUID;
public interface AuditoriaRepository extends JpaRepository<RegistroAuditoria,UUID> {
    /** Texto sem acento e em minúsculas, como {@code Buscas.semAcento} (mesmas letras de {@link Buscas}), para colunas sem {@code *_busca}. */
    String DE = "'" + Buscas.DE + "','" + Buscas.PARA + "'";
    /**
     * Busca livre: o termo já sem acento ({@code padrao}, com {@code escape '\'}) e o que a lista mostra de cada evento. O objeto só
     * entra para o tipo que o leitor pode ver (as mesmas permissões de {@link ObjetoDaAuditoria#nomes}); a cobrança, cujo rótulo
     * é calculado, não entra. Origem: as três da {@link OrigemDoAcesso}, vistas pelo {@code user_agent}.
     */
    record Busca(boolean ativa,String padrao,UUID consultoria,boolean sistema,boolean web,boolean android,boolean ios,
                 boolean aluno,boolean pasta,boolean questionario,boolean perfil,boolean treino,boolean dieta,boolean mobilidade) {
        static final Busca NENHUMA=new Busca(false,"%",new UUID(0L,0L),false,false,false,false,false,false,false,false,false,false,false);
    }
    /** {@code filtraUsuarios}: só os autores de {@code usuarios} e, com {@code sistema}, os eventos sem autor; {@code filtraAcoes}: só as {@code acoes}; {@code filtraExceto}: nenhuma das {@code exceto}; {@code b}: busca livre.
     * Ligar, desligar e apagar o acompanhamento do ciclo é gravado, mas a equipe não lê (escolha da aluna): fica fora na consulta, para o total bater. */
    @Query("select a from RegistroAuditoria a where a.criadoEm>=:de and a.criadoEm<:ate "
            + "and a.acao not in ('CICLO_ACOMPANHAMENTO_ATIVADO','CICLO_ACOMPANHAMENTO_DESATIVADO','CICLO_REGISTROS_APAGADOS') "
            + "and (:filtraUsuarios=false or a.usuarioId in :usuarios or (:sistema=true and a.usuarioId is null and a.suporteId is null)) "
            + "and (:filtraAcoes=false or a.acao in :acoes) and (:filtraExceto=false or a.acao not in :exceto) "
            + "and (:#{#b.ativa}=false "
            + "or lower(function('translate',a.resumo," + DE + ")) like :#{#b.padrao} escape '\\' "
            + "or (a.suporteId is null and a.usuarioId in (select u.id from Usuario u where u.consultoriaId=:#{#b.consultoria} "
            + "and lower(function('translate',u.nome," + DE + ")) like :#{#b.padrao} escape '\\')) "
            + "or (:#{#b.sistema}=true and a.usuarioId is null and a.suporteId is null) "
            + "or (:#{#b.web}=true and a.agenteNome is null and a.userAgent like '%Mozilla/%') "
            + "or (:#{#b.android}=true and a.agenteNome is null and a.userAgent not like '%Mozilla/%' and (a.userAgent like 'okhttp/%' or a.userAgent like 'Dalvik/%')) "
            + "or (:#{#b.ios}=true and a.agenteNome is null and a.userAgent not like '%Mozilla/%' and (a.userAgent like '%CFNetwork%' or a.userAgent like '%Darwin/%')) "
            + "or lower(function('translate',a.agenteNome," + DE + ")) like :#{#b.padrao} escape '\\' "
            + "or (:#{#b.aluno}=true and a.entidade='ALUNO' and a.entidadeId in (select x.id from Aluno x where x.anonimizadoEm is null and " + Buscas.SQL_SEM_ACENTO_ANTES + "x.nome" + Buscas.SQL_SEM_ACENTO_DEPOIS + " like :#{#b.padrao} escape '\\')) "
            + "or (:#{#b.questionario}=true and a.entidade='QUESTIONARIO' and a.entidadeId in (select x.id from Questionario x where lower(function('translate',x.nome," + DE + ")) like :#{#b.padrao} escape '\\')) "
            + "or (:#{#b.pasta}=true and a.entidade='PASTA' and a.entidadeId in (select x.id from PastaPlano x where lower(function('translate',x.titulo," + DE + ")) like :#{#b.padrao} escape '\\')) "
            + "or (:#{#b.perfil}=true and a.entidade='PERFIL' and a.entidadeId in (select x.id from Perfil x where lower(function('translate',x.nome," + DE + ")) like :#{#b.padrao} escape '\\')) "
            + "or (a.entidade='USUARIO' and (a.usuarioId is null or a.entidadeId<>a.usuarioId) and a.entidadeId in (select m.id from Usuario m where m.consultoriaId=:#{#b.consultoria} and m.alunoId is null "
            + "and lower(function('translate',m.nome," + DE + ")) like :#{#b.padrao} escape '\\')) "
            + "or (a.entidade in ('PLANO','TREINO','DIETA','MOBILIDADE') and ("
            + "(:#{#b.treino}=true and a.entidadeId in (select x.id from PlanoTreino x where lower(function('translate',x.titulo," + DE + ")) like :#{#b.padrao} escape '\\')) "
            + "or (:#{#b.dieta}=true and a.entidadeId in (select x.id from PlanoDieta x where lower(function('translate',x.titulo," + DE + ")) like :#{#b.padrao} escape '\\')) "
            + "or (:#{#b.mobilidade}=true and a.entidadeId in (select x.id from PlanoMobilidade x where lower(function('translate',x.titulo," + DE + ")) like :#{#b.padrao} escape '\\'))))) "
            + "order by a.criadoEm desc,a.id desc")
    Page<RegistroAuditoria> buscar(Instant de,Instant ate,boolean filtraUsuarios,Collection<UUID> usuarios,boolean sistema,
                                   boolean filtraAcoes,Collection<String> acoes,boolean filtraExceto,Collection<String> exceto,Busca b,Pageable pagina);
    /** Eventos de um objeto (só ação, id, instante e o resumo, que é literal fixo), do mais antigo ao mais novo; a consultoria sai do {@code @TenantId}. */
    record Marco(String acao,UUID entidadeId,Instant quando,String resumo) { }
    @Query("select new br.com.treinos.api.auditoria.AuditoriaRepository$Marco(a.acao,a.entidadeId,a.criadoEm,a.resumo) from RegistroAuditoria a "
            + "where a.entidade=:entidade and a.entidadeId in :ids and a.acao in :acoes order by a.criadoEm,a.id")
    java.util.List<Marco> marcos(String entidade,Collection<UUID> ids,Collection<String> acoes);
    /** Nome do perfil de acesso do autor, com a consultoria explícita (só o nome; nunca as permissões). */
    @Query("select p.nome from Perfil p where p.id=:perfilId and p.consultoriaId=:consultoriaId")
    java.util.Optional<String> nomeDoPerfil(UUID perfilId,UUID consultoriaId);
}
