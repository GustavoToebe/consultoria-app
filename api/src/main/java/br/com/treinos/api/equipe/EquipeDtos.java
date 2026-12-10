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
     * Código e link para quem convida copiar ou compartilhar; {@code emailEnviado}: o link também foi ao e-mail convidado. Só o link
     * não aceita: o aceite pede o código de 6 dígitos que vai a esse e-mail na hora (prova de posse).
     */
    public record ConviteResponse(String codigo,String link,Instant expiraEm,boolean emailEnviado) {
        @Override public String toString() { return "ConviteResponse[***]"; }
    }
    public record UsuarioRequest(@NotBlank @Size(max=120) String nome,@NotNull UUID perfilId,@NotNull Boolean ativo) { }
    /**
     * Código, senha e o código de 6 dígitos do e-mail ({@code codigoEmail}) só no corpo, nunca no caminho (log de acesso, histórico,
     * prévia de link). {@code codigoEmail} sem {@code @NotBlank}: o convite inválido responde o 404 antes, e o do sistema não o usa.
     */
    public record AceitarRequest(@NotBlank @Size(max=64) String codigo,@NotBlank @Size(max=200) String senha,@Size(max=20) String codigoEmail) {
        @Override public String toString() { return "AceitarRequest[***]"; }
    }
    /** Código só no corpo, nunca no caminho (log de acesso, histórico, prévia de link). */
    public record ConsultarConviteRequest(@NotBlank @Size(max=64) String codigo) { }
    /**
     * Para a tela de aceite: a marca da consultoria, o papel (nome do perfil), o e-mail convidado mascarado e se o aceite pede o
     * código do e-mail (o convite do sistema, da Central, não pede).
     */
    public record ConviteEquipePublico(MarcaPublica consultoria,String papel,String emailMascarado,boolean exigeCodigo) { }
    public record MeuPerfilRequest(@NotBlank @Size(max=120) String nome,@Size(max=30) String telefone) { }
}
