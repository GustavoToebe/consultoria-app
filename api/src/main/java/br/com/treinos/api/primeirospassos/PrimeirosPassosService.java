package br.com.treinos.api.primeirospassos;

import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.primeirospassos.PrimeirosPassosMarca.Marca;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;

/**
 * Primeiros passos do Início (V225): o que a consultoria já fez (dado real ou "já conferi" de alguém da equipe) e se a pessoa
 * dispensou. Os passos (texto, ordem, destino e permissão) moram no app; aqui só os fatos, e só os que o perfil pode saber.
 */
@Service
public class PrimeirosPassosService {

    public record Plano(String tipo, UUID id) { }

    /** {@code alunoId} e {@code plano}: para onde levam "montar o plano", "mandar o acesso" e "ver como aluno"; nulos sem nenhum. */
    public record Estado(Set<String> feitos, boolean dispensado, UUID alunoId, Plano plano) { }

    /** A cor com que toda consultoria nasce ({@code Consultoria.corPrimaria}): outra cor é a marca já mexida. */
    static final String COR_DE_FABRICA = "#C62828";

    private final PrimeirosPassosRepository passos;
    private final UsuarioRepository usuarios;
    private final EntityManager em;

    public PrimeirosPassosService(PrimeirosPassosRepository passos, UsuarioRepository usuarios, EntityManager em) {
        this.passos = passos;
        this.usuarios = usuarios;
        this.em = em;
    }

    @Transactional(readOnly = true)
    public Estado estado(UUID usuarioId) {
        var f = passos.fatos(TenantContext.get(), COR_DE_FABRICA);
        List<Marca> marcas = passos.marcas(usuarioId);
        Set<String> feitos = new TreeSet<>();
        for (Marca m : marcas) if (m != Marca.DISPENSADO) feitos.add(m.name());
        juntar(feitos, "MARCA", f.isMarca());
        juntar(feitos, "ALUNO", f.isAluno());
        juntar(feitos, "PLANO", f.isPlano());
        // Montado, mesmo em rascunho ou como modelo: os passos do cartão do teste (o "PLANO" é o publicado).
        juntar(feitos, "TREINO", f.isTreino());
        juntar(feitos, "DIETA", f.isDieta());
        juntar(feitos, "ANAMNESE", f.isAnamnese());
        juntar(feitos, "FREQUENCIA", f.isFrequencia());
        juntar(feitos, "ACESSO", f.isAcesso());
        juntar(feitos, "LEMBRETES", f.isLembretes());
        juntar(feitos, "REENGAJAMENTO", f.isReengajamento());
        juntar(feitos, "AGENDA", f.isAgenda());
        juntar(feitos, "EQUIPE", f.isEquipe());
        juntar(feitos, "ALIMENTOS", f.isAlimentos());
        juntar(feitos, "COMUNIDADE", f.isComunidade());
        juntar(feitos, "LINK", f.isLink());
        juntar(feitos, "RECEBER", f.isReceber() && AcessoAtual.pode("FINANCEIRO_LER"));
        juntar(feitos, "PLANO_COMERCIAL", f.isPlanoComercial() && AcessoAtual.pode("FINANCEIRO_LER"));
        juntar(feitos, "CONTRATO", f.isContrato() && AcessoAtual.pode("CONTRATO_LER"));
        UUID responsavel = AlunosDoEscopo.responsavelTravado();
        UUID alunoId = AcessoAtual.pode("ALUNO_LER") ? passos.alunoAtivo(responsavel).orElse(null) : null;
        return new Estado(feitos, marcas.contains(Marca.DISPENSADO), alunoId, plano(responsavel));
    }

    /** Idempotente. A trava do usuário põe dois aparelhos em série. */
    @Transactional
    public void marcar(UUID usuarioId, Marca marca) {
        doPainel(usuarioId);
        if (!passos.existsById(new PrimeirosPassosMarca.Chave(usuarioId, marca)))
            em.persist(new PrimeirosPassosMarca(usuarioId, marca, Instant.now()));
    }

    /** "Mostrar no Início de novo": só o dispensado da própria pessoa; o que já foi conferido fica. */
    @Transactional
    public void mostrarDeNovo(UUID usuarioId) {
        doPainel(usuarioId);
        passos.findById(new PrimeirosPassosMarca.Chave(usuarioId, Marca.DISPENSADO)).ifPresent(passos::delete);
    }

    private Plano plano(UUID responsavel) {
        Optional<Plano> achado = Optional.empty();
        if (AcessoAtual.pode("TREINO_LER")) achado = passos.treinoPublicado(responsavel).map(id -> new Plano("treino", id));
        if (achado.isEmpty() && AcessoAtual.pode("DIETA_LER")) achado = passos.dietaPublicada(responsavel).map(id -> new Plano("dieta", id));
        if (achado.isEmpty() && AcessoAtual.pode("TREINO_LER")) achado = passos.mobilidadePublicada(responsavel).map(id -> new Plano("mobilidade", id));
        return achado.orElse(null);
    }

    private static void juntar(Set<String> feitos, String fato, boolean feito) {
        if (feito) feitos.add(fato);
    }

    /** Só a conta da equipe da consultoria da sessão; qualquer outra coisa é 404 (a rota já exige TREINADOR). */
    private void doPainel(UUID usuarioId) {
        if (usuarios.buscarParaAlterar(usuarioId)
                .filter(u -> u.getPapel() == Papel.TREINADOR && u.getConsultoriaId().equals(TenantContext.get()))
                .isEmpty()) {
            throw new NaoEncontradoException("Usuário não encontrado.");
        }
    }
}
