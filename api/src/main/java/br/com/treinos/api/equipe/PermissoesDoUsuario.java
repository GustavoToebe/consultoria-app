package br.com.treinos.api.equipe;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.Papel;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/** Sem cache: editar permissões do perfil vale na próxima requisição, mesmo com o mesmo JWT. */
@Service
public class PermissoesDoUsuario {
    private final PerfilRepository perfis;
    public PermissoesDoUsuario(PerfilRepository perfis) { this.perfis=perfis; }
    /**
     * Autoridade (sem o prefixo {@code PERM_}, fora do catálogo) do perfil com a trava "só os próprios alunos" (V126). Vem do banco a
     * cada requisição como as permissões, nunca do token; quem a lê é {@code alunos/AlunosDoEscopo}.
     */
    public static final String ESCOPO_SO_ALUNOS_PROPRIOS="ESCOPO_SO_ALUNOS_PROPRIOS";
    @Transactional(readOnly=true)
    public Set<String> codigos(Usuario u) {
        return perfil(u).map(p -> p.isAcessoTotal()?CatalogoPermissoes.CODIGOS:p.getPermissoes()).orElse(Set.of());
    }
    @Transactional(readOnly=true)
    public List<GrantedAuthority> autoridades(Usuario u) {
        List<GrantedAuthority> resultado=new ArrayList<>();
        resultado.add(new SimpleGrantedAuthority(u.getPapel().autoridade()));
        var perfil=perfil(u);
        perfil.map(p -> p.isAcessoTotal()?CatalogoPermissoes.CODIGOS:p.getPermissoes()).orElse(Set.of())
                .stream().sorted().forEach(c -> resultado.add(new SimpleGrantedAuthority("PERM_"+c)));
        if(perfil.filter(p -> p.isSoAlunosProprios() && !p.isAcessoTotal()).isPresent())
            resultado.add(new SimpleGrantedAuthority(ESCOPO_SO_ALUNOS_PROPRIOS));
        return List.copyOf(resultado);
    }
    /** Usa o perfil de acesso total (o Administrador), ativo. */
    @Transactional(readOnly=true)
    public boolean administrador(Usuario u) {
        return perfil(u).map(Perfil::isAcessoTotal).orElse(false);
    }
    private Optional<Perfil> perfil(Usuario u) {
        if(u.getPapel()!=Papel.TREINADOR || u.getPerfilId()==null) return Optional.empty();
        return perfis.buscar(u.getPerfilId(),u.getConsultoriaId()).filter(Perfil::isAtivo);
    }
}
