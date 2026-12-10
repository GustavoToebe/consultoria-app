package br.com.treinos.api.equipe;
import br.com.treinos.api.consultoria.MarcaPublica;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
public final class EquipeDtos {
    private EquipeDtos() { }
    /** {@code soAlunosProprios}: trava "só os próprios alunos"; ausente = falso ao criar e mantém o gravado ao editar. */
    public record PerfilRequest(@NotBlank @Size(max=120) String nome,@Size(max=500) String descricao,
                                @NotNull Set<@NotNull String> permissoes,Boolean ativo,Long versao,Boolean soAlunosProprios) { }
    public record PerfilResponse(UUID id,String nome,String descricao,boolean acessoTotal,boolean sistema,boolean ativo,
                                 Set<String> permissoes,long usuarios,Long versao,boolean soAlunosProprios) { }
    public record UsuarioResponse(UUID id,String nome,String email,UUID perfilId,String perfilNome,boolean ativo,
                                  boolean convitePendente,Instant conviteExpiraEm,Instant ultimoAcesso,Integer limiteDeAlunos) { }
    public record ConviteRequest(@NotBlank @Size(max=120) String nome,@NotBlank @Email @Size(max=254) String email,
                                @NotNull UUID perfilId) { }
    /**
     * Sem código nem link: o link só vai ao e-mail convidado, e aceitar por ele é a prova de que o e-mail é de quem aceita.
     * {@code emailEnviado} falso = o convite ficou sem link utilizável; convidar de novo gera outro e apaga este.
     */
    public record ConviteResponse(Instant expiraEm,boolean emailEnviado) { }
    public record UsuarioRequest(@NotBlank @Size(max=120) String nome,@NotNull UUID perfilId,@NotNull Boolean ativo) { }
    /** Código e senha só no corpo, nunca o código no caminho (log de acesso, histórico, prévia de link). */
    public record AceitarRequest(@NotBlank @Size(max=64) String codigo,@NotBlank @Size(max=200) String senha) { }
    /** Código só no corpo, nunca no caminho (log de acesso, histórico, prévia de link). */
    public record ConsultarConviteRequest(@NotBlank @Size(max=64) String codigo) { }
    /** Só a marca da consultoria: nenhum dado de quem foi convidado. */
    public record ConviteEquipePublico(MarcaPublica consultoria) { }
    public record MeuPerfilRequest(@NotBlank @Size(max=120) String nome,@Size(max=30) String telefone) { }
}
