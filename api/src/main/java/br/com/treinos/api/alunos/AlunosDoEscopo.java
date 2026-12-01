package br.com.treinos.api.alunos;

import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.FiltrosDeLista;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * O único lugar da trava "vê e edita só os próprios alunos" (V126, R1128-C38). Com a trava no perfil (autoridade
 * {@link PermissoesDoUsuario#ESCOPO_SO_ALUNOS_PROPRIOS}, montada do banco a cada requisição), o membro só alcança aluno cujo
 * {@code responsavel_id} é ele: o de outro responsável, ou sem responsável, responde o mesmo 404 do aluno de outra consultoria. Sem a
 * trava (inclusive o Administrador, aluno e rotinas sem sessão) nada muda. Quem usa: {@link TravaDosAlunosProprios} (aluno ou recurso
 * no caminho), as listas ({@link #responsavel}) e os serviços que recebem ids de aluno no corpo ({@link #exigir}, {@link #alcanca}).
 */
@Component
public class AlunosDoEscopo {

    private final AlunoRepository alunos;

    public AlunosDoEscopo(AlunoRepository alunos) {
        this.alunos = alunos;
    }

    /** O id de quem pede quando a trava vale; nulo sem ela. */
    public static UUID responsavelTravado() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof UsuarioAutenticado eu)) return null;
        boolean travado = auth.getAuthorities().stream()
                .anyMatch(a -> PermissoesDoUsuario.ESCOPO_SO_ALUNOS_PROPRIOS.equals(a.getAuthority()));
        return travado ? eu.usuarioId() : null;
    }

    public static boolean ativo() {
        return responsavelTravado() != null;
    }

    /** O responsável das listas e contagens: com a trava, sempre quem pede (o "Meus" é forçado); sem ela, o pedido. */
    public static UUID responsavel(boolean meus, UUID eu) {
        UUID travado = responsavelTravado();
        return travado != null ? travado : meus ? eu : null;
    }

    /**
     * O filtro de responsáveis das listas que já o têm ({@code GET /atualizacoes}): com a trava, só quem pede; pedir outro membro ou
     * "sem responsável" vira um filtro que não aceita ninguém (o id zero não é de membro algum).
     */
    public static FiltrosDeLista.Responsaveis recortar(FiltrosDeLista.Responsaveis pedido) {
        UUID travado = responsavelTravado();
        if (travado == null) return pedido;
        boolean outro = pedido.filtra() && !pedido.ids().contains(travado);
        return FiltrosDeLista.Responsaveis.so(outro ? new UUID(0, 0) : travado);
    }

    /** Filtro de um responsável só (agenda): com a trava, quem pede; pedir outro membro não acha ninguém (id zero). */
    public static UUID responsavelDoFiltro(UUID pedido) {
        UUID travado = responsavelTravado();
        if (travado == null) return pedido;
        return pedido == null || pedido.equals(travado) ? travado : new UUID(0, 0);
    }

    /** 404 se a trava vale e o aluno não é de quem pede. Aluno nulo passa (quem chama valida o campo). */
    @Transactional(readOnly = true)
    public void exigir(UUID alunoId) {
        if (alunoId != null) exigirTodos(List.of(alunoId));
    }

    /** 404 se algum dos alunos não é de quem pede (com a trava). */
    @Transactional(readOnly = true)
    public void exigirTodos(Collection<UUID> alunoIds) {
        if (!alcancaTodos(alunoIds)) throw new NaoEncontradoException("Aluno não encontrado.");
    }

    /** Sem a trava, sempre; com ela, todos os alunos (nulos ignorados) são de quem pede. */
    @Transactional(readOnly = true)
    public boolean alcancaTodos(Collection<UUID> alunoIds) {
        UUID travado = responsavelTravado();
        if (travado == null || alunoIds == null) return true;
        Set<UUID> pedidos = new HashSet<>(alunoIds);
        pedidos.remove(null);
        return pedidos.isEmpty() || new HashSet<>(alunos.idsDoResponsavel(pedidos, travado)).containsAll(pedidos);
    }

    /** Quais destes alunos quem pede alcança (sem a trava, todos). */
    @Transactional(readOnly = true)
    public Set<UUID> alcancaveis(Collection<UUID> alunoIds) {
        Set<UUID> pedidos = new HashSet<>(alunoIds);
        pedidos.remove(null);
        UUID travado = responsavelTravado();
        if (travado == null || pedidos.isEmpty()) return pedidos;
        return new HashSet<>(alunos.idsDoResponsavel(pedidos, travado));
    }

    /** Para quem já tem o aluno carregado (lotes que respondem item a item): falso = tratar como não encontrado. */
    public static boolean alcanca(Aluno aluno) {
        UUID travado = responsavelTravado();
        return travado == null || travado.equals(aluno.getResponsavelId());
    }
}
