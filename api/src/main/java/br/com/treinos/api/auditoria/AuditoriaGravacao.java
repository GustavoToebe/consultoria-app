package br.com.treinos.api.auditoria;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
/** SQL mínimo com tenant explícito: login abre transação global antes de conhecer a consultoria.
 * Usa a MESMA conexão transacional do service; falha da ação também desfaz a auditoria.
 */
@Component
public class AuditoriaGravacao {
    private final JdbcTemplate jdbc;
    public AuditoriaGravacao(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    /**
     * Evento feito numa sessão de suporte da Central (V149) sai com o {@code suporte_id} dela, lido do contexto de segurança: toda
     * ação, evento ou registro do sistema disparado na requisição do suporte fica com o operador na auditoria da consultoria.
     */
    public void gravar(UUID cid,UUID usuarioId,String acao,String entidade,UUID entidadeId,String resumo,String ip,String userAgent) {
        gravarComCampos(cid,usuarioId,acao,entidade,entidadeId,resumo,ip,userAgent,null);
    }
    /** {@code camposAlterados}: só os NOMES de exibição dos campos que mudaram, nunca valores (já limpos por {@link Auditoria}); nulo ou vazio = nenhum. */
    public void gravarComCampos(UUID cid,UUID usuarioId,String acao,String entidade,UUID entidadeId,String resumo,String ip,String userAgent,java.util.List<String> camposAlterados) {
        UUID suporteId=null;
        if(SecurityContextHolder.getContext().getAuthentication() instanceof Authentication a && a.getPrincipal() instanceof UsuarioAutenticado eu
                && eu.suporte() && eu.consultoriaId().equals(cid)) suporteId=eu.suporteId();
        gravar(cid,usuarioId,acao,entidade,entidadeId,resumo,ip,userAgent,suporteId,camposAlterados);
    }
    /** {@code suporteId}: a sessão de suporte da Central em que o evento aconteceu (V149); {@code usuarioId} é o usuário técnico. */
    public void gravar(UUID cid,UUID usuarioId,String acao,String entidade,UUID entidadeId,String resumo,String ip,String userAgent,UUID suporteId) {
        gravar(cid,usuarioId,acao,entidade,entidadeId,resumo,ip,userAgent,suporteId,null);
    }
    private void gravar(UUID cid,UUID usuarioId,String acao,String entidade,UUID entidadeId,String resumo,String ip,String userAgent,UUID suporteId,java.util.List<String> campos) {
        if(!TransactionSynchronizationManager.isActualTransactionActive()) throw new IllegalStateException("Auditoria exige a transação da ação.");
        jdbc.update("insert into auditoria(id,consultoria_id,usuario_id,acao,entidade,entidade_id,resumo,ip,user_agent,criado_em,suporte_id,campos_alterados,agente_nome) values (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                UUID.randomUUID(),cid,usuarioId,acao,entidade,entidadeId,resumo,ip,userAgent,Timestamp.from(Instant.now()),suporteId,
                campos==null||campos.isEmpty()?null:String.join(",",campos),usuarioId==null?null:ViaAssistente.nomePara(entidadeId));
    }
    public int limpar(UUID cid,Instant antes) {
        return jdbc.update("delete from auditoria where consultoria_id=? and criado_em<?",cid,Timestamp.from(antes));
    }
}
