package br.com.treinos.api.inscricoes;

import br.com.treinos.api.anamneses.Anamnese;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.InscricaoDtos.Passo;
import br.com.treinos.api.inscricoes.InscricaoDtos.PassoDoAluno;
import br.com.treinos.api.inscricoes.InscricaoDtos.PrimeirosPassosDoAluno;
import br.com.treinos.api.pagamentos.PagamentosDoAluno;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Os primeiros passos de quem foi aceito, todos calculados do que já existe: entrou no app, anamnese respondida, treino
 * publicado e primeiro treino feito. Passo que não se aplica (sem anamnese pedida, plano sem treino) ou que quem pede não
 * pode ver não aparece; a linha e o filtro "Com passo pendente" usam o mesmo resultado. Chamado dentro da transação de
 * quem lê (o {@code @TenantId} vale), em poucas consultas por lista.
 */
@Component
class PassosDoAluno {

    private final EntityManager em;
    private final PagamentosDoAluno pagamentos;

    PassosDoAluno(EntityManager em, PagamentosDoAluno pagamentos) {
        this.em = em;
        this.pagamentos = pagamentos;
    }

    /** Aluno → passos; das linhas sem aluno, nada. Sem {@code ALUNO_LER}, mapa vazio. */
    Map<UUID, PrimeirosPassosDoAluno> de(List<ProfissaoDaInscricao.Linha> linhas) {
        List<ProfissaoDaInscricao.Linha> aceitas = linhas.stream().filter(l -> l.aceita() && l.alunoId() != null).toList();
        if (aceitas.isEmpty() || !AcessoAtual.pode("ALUNO_LER")) return Map.of();
        List<UUID> ids = aceitas.stream().map(ProfissaoDaInscricao.Linha::alunoId).toList();
        Set<UUID> entrou = alunos("select a.id from Aluno a, Usuario u where a.id in :ids and u.id = a.usuarioId "
                + "and u.consultoriaId = a.consultoriaId and u.ultimoLoginEm is not null", ids);
        boolean veAnamnese = AcessoAtual.pode("ANAMNESE_LER") && AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        boolean veTreino = AcessoAtual.pode("TREINO_LER");
        boolean veRegistro = AcessoAtual.pode("REGISTRO_LER");
        Set<UUID> semTreino = veTreino || veRegistro ? pagamentos.semTreino(ids) : Set.of();
        Set<UUID> publicado = veTreino
                ? alunos("select p.alunoId from PlanoTreino p where p.alunoId in :ids and p.versaoPublicada > 0", ids)
                : Set.of();
        Set<UUID> treinou = veRegistro ? alunos("select s.alunoId from SessaoConcluida s where s.alunoId in :ids and "
                + SessaoConcluidaRepository.TREINO_CONCLUIDO, ids) : Set.of();

        // A anamnese feita das respostas da própria inscrição (aceite sem questionário) não conta: ninguém a pediu.
        Map<UUID, UUID> versaoDaInscricao = new HashMap<>();
        aceitas.forEach(l -> versaoDaInscricao.put(l.alunoId(), l.versaoId()));
        Set<UUID> pediuAnamnese = new HashSet<>();
        Set<UUID> respondeuAnamnese = new HashSet<>();
        if (veAnamnese) {
            for (Object[] a : em.createQuery("select a.alunoId, a.situacao, a.questionarioVersaoId from Anamnese a "
                    + "where a.alunoId in :ids", Object[].class).setParameter("ids", ids).getResultList()) {
                UUID aluno = (UUID) a[0];
                if (a[1] == Anamnese.Situacao.DISPENSADA || a[2].equals(versaoDaInscricao.get(aluno))) continue;
                pediuAnamnese.add(aluno);
                // Primeiros passos: respondida uma vez, um novo pedido depois não a reabre aqui.
                if (a[1] != Anamnese.Situacao.PENDENTE) respondeuAnamnese.add(aluno);
            }
        }

        Map<UUID, PrimeirosPassosDoAluno> resultado = new HashMap<>();
        for (UUID aluno : ids) {
            List<PassoDoAluno> passos = new ArrayList<>();
            passos.add(new PassoDoAluno(Passo.ENTROU_NO_APP, entrou.contains(aluno)));
            if (pediuAnamnese.contains(aluno)) {
                passos.add(new PassoDoAluno(Passo.ANAMNESE_RESPONDIDA, respondeuAnamnese.contains(aluno)));
            }
            if (veTreino && !semTreino.contains(aluno)) {
                passos.add(new PassoDoAluno(Passo.TREINO_PUBLICADO, publicado.contains(aluno)));
            }
            if (veRegistro && !semTreino.contains(aluno)) {
                passos.add(new PassoDoAluno(Passo.PRIMEIRO_TREINO, treinou.contains(aluno)));
            }
            resultado.put(aluno, new PrimeirosPassosDoAluno(passos,
                    passos.stream().filter(p -> !p.feito()).map(PassoDoAluno::passo).findFirst().orElse(null)));
        }
        return resultado;
    }

    private Set<UUID> alunos(String consulta, Collection<UUID> ids) {
        return new HashSet<>(em.createQuery(consulta, UUID.class).setParameter("ids", ids).getResultList());
    }
}
