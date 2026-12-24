package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agente.ferramentas.ErroDaFerramenta;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.planos.PlanoServiceBase;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoDetalhe;
import br.com.treinos.api.planos.dto.PlanoDtos.SalvarRascunhoRequest;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoService;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.UUID;

/**
 * Plano visto pelo assistente: lê o rascunho e desfaz o que ele alterou quando ainda alterava. O assistente não grava mais; o único
 * caminho que grava aqui é o Desfazer, no RASCUNHO e pelo mesmo serviço da rota do treinador (lock otimista, pasta e ergogênicos).
 */
@Component
public class RascunhosDoAgente {

    private final PlanoTreinoService treinos;
    private final PlanoDietaService dietas;
    private final PlanoTreinoRepository planosDeTreino;
    private final PlanoDietaRepository planosDeDieta;
    private final AgenteAlteracaoRepository alteracoes;
    private final Auditoria auditoria;
    private final JsonMapper json;

    public RascunhosDoAgente(PlanoTreinoService treinos, PlanoDietaService dietas, PlanoTreinoRepository planosDeTreino,
                             PlanoDietaRepository planosDeDieta, AgenteAlteracaoRepository alteracoes, Auditoria auditoria,
                             JsonMapper json) {
        this.treinos = treinos;
        this.dietas = dietas;
        this.planosDeTreino = planosDeTreino;
        this.planosDeDieta = planosDeDieta;
        this.alteracoes = alteracoes;
        this.auditoria = auditoria;
        this.json = json;
    }

    /** O rascunho do plano de treino do aluno, como o treinador o lê (sem o que o perfil dele não vê). */
    @Transactional(readOnly = true)
    public PlanoDetalhe<ConteudoTreino> lerTreino(UUID alunoId, UUID planoId) {
        AcessoAtual.exigir("TREINO_LER");
        exigirDoAluno(treinos, alunoId, planoId);
        return treinos.detalhe(planoId);
    }

    @Transactional(readOnly = true)
    public PlanoDetalhe<ConteudoDieta> lerDieta(UUID alunoId, UUID planoId) {
        AcessoAtual.exigir("DIETA_LER");
        exigirDoAluno(dietas, alunoId, planoId);
        return dietas.detalhe(planoId);
    }

    /** Nunca publicado, ou com o rascunho mudado depois da última publicação (plano removido = não). */
    @Transactional(readOnly = true)
    public boolean aPublicar(String tipo, UUID planoId) {
        var plano = AgenteAlteracao.TREINO.equals(tipo) ? planosDeTreino.findById(planoId) : planosDeDieta.findById(planoId);
        return plano.filter(p -> !p.isArquivado() && (p.getVersaoPublicada() == 0 || p.rascunhoAlteradoDepoisDePublicar())).isPresent();
    }

    /**
     * Desfaz a alteração de uma mensagem: devolve o rascunho de antes, mas só se ninguém mexeu no plano depois (a versão do plano é a
     * que o assistente deixou); senão 409 {@code CONFLITO_EDICAO}. Quem chama confere que a conversa é do usuário.
     */
    @Transactional
    public AgenteAlteracao desfazer(UUID alteracaoId) {
        AgenteAlteracao a = alteracoes.findById(alteracaoId).orElseThrow(() -> new NaoEncontradoException("Alteração não encontrada."));
        if (a.getDesfeitoEm() != null) throw new ConflictException("Esta alteração já foi desfeita.", "ALTERACAO_JA_DESFEITA");
        if (AgenteAlteracao.TREINO.equals(a.getTipo())) {
            AcessoAtual.exigir("TREINO_ALTERAR");
            restaurar(treinos, ConteudoTreino.class, a);
        } else {
            AcessoAtual.exigir("DIETA_ALTERAR");
            restaurar(dietas, ConteudoDieta.class, a);
        }
        a.desfazer(Instant.now());
        auditoria.registrarEvento("AGENTE_RASCUNHO_DESFEITO", AgenteAlteracao.TREINO.equals(a.getTipo()) ? "PLANO_TREINO" : "PLANO_DIETA",
                a.getPlanoId(), "Desfez uma alteração do assistente no rascunho de um plano.");
        return a;
    }

    private <C> void restaurar(PlanoServiceBase<?, ?, C> servico, Class<C> classe, AgenteAlteracao a) {
        exigirDoAluno(servico, a.getAlunoId(), a.getPlanoId());
        var atual = servico.detalhe(a.getPlanoId()).plano();
        if (atual.versao() == null || atual.versao() != a.getVersaoDepois()) {
            throw new ConflictException("O plano foi editado depois da alteração do assistente.", "CONFLITO_EDICAO");
        }
        C antes = json.readValue(a.getSnapshotAntes(), classe);
        servico.salvarRascunho(a.getPlanoId(), new SalvarRascunhoRequest<>(a.getTituloAntes(), a.getInicioAntes(), a.getFimAntes(),
                antes, atual.versao()));
    }

    /** O plano tem de ser um plano não arquivado do aluno (a listagem já confere o aluno e o alcance do usuário). */
    private static void exigirDoAluno(PlanoServiceBase<?, ?, ?> servico, UUID alunoId, UUID planoId) {
        if (servico.listar(alunoId).stream().noneMatch(p -> p.id().equals(planoId))) {
            throw new ErroDaFerramenta("Plano não encontrado para este aluno.");
        }
    }
}
