package br.com.treinos.api.novidades;

import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Estado das novidades do painel de cada usuário da equipe (V150): as vistas e o "Ver amanhã". Sempre o usuário da sessão;
 * o conteúdo das novidades fica no app e nunca passa por aqui.
 */
@Service
public class NovidadesService {

    public record Estado(List<String> vistas, boolean adiadoHoje) { }

    private final NovidadeVistaRepository vistas;
    private final UsuarioRepository usuarios;
    private final EntityManager em;

    public NovidadesService(NovidadeVistaRepository vistas, UsuarioRepository usuarios, EntityManager em) {
        this.vistas = vistas;
        this.usuarios = usuarios;
        this.em = em;
    }

    @Transactional(readOnly = true)
    public Estado estado(UUID usuarioId) {
        return estadoDe(doPainel(usuarios.findById(usuarioId)));
    }

    /** Idempotente: o que já foi visto (ou se repete no pedido) é ignorado. A trava do usuário põe dois aparelhos em série. */
    @Transactional
    public Estado marcarVistas(UUID usuarioId, Collection<String> ids) {
        Usuario usuario = doPainel(usuarios.buscarParaAlterar(usuarioId));
        Set<String> novas = new HashSet<>(ids);
        vistas.idsDoUsuario(usuarioId).forEach(novas::remove);
        Instant agora = Instant.now();
        novas.forEach(id -> em.persist(new NovidadeVista(usuarioId, id, agora)));
        return estadoDe(usuario);
    }

    /** O inverso de {@link #marcarVistas}, com a mesma trava; o que não estava visto é ignorado. */
    @Transactional
    public Estado desmarcarVistas(UUID usuarioId, Collection<String> ids) {
        Usuario usuario = doPainel(usuarios.buscarParaAlterar(usuarioId));
        if (!ids.isEmpty()) {
            vistas.apagar(usuarioId, ids);
        }
        return estadoDe(usuario);
    }

    /** "Ver amanhã": adiado até o dia seguinte ao de hoje em Brasília; volta sozinho na virada, sem rotina. */
    @Transactional
    public Estado adiar(UUID usuarioId) {
        Usuario usuario = doPainel(usuarios.buscarParaAlterar(usuarioId));
        usuario.adiarNovidadesAte(hoje().plusDays(1));
        return estadoDe(usuario);
    }

    static boolean adiadoHoje(LocalDate adiadoAte, LocalDate hoje) {
        return adiadoAte != null && hoje.isBefore(adiadoAte);
    }

    private Estado estadoDe(Usuario usuario) {
        return new Estado(vistas.idsDoUsuario(usuario.getId()), adiadoHoje(usuario.getNovidadesAdiadasAte(), hoje()));
    }

    /** Só a conta da equipe da consultoria da sessão; qualquer outra coisa é 404 (a rota já exige TREINADOR). */
    private static Usuario doPainel(Optional<Usuario> usuario) {
        return usuario.filter(u -> u.getPapel() == Papel.TREINADOR && u.getConsultoriaId().equals(TenantContext.get()))
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
    }

    private static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }
}
