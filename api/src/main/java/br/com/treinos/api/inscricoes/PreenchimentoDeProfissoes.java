package br.com.treinos.api.inscricoes;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.anamneses.Anamnese;
import br.com.treinos.api.anamneses.AnamneseRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.questionarios.PerguntaDeProfissao;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Preenche a profissão de quem já tinha respondido antes de ela existir na ficha: primeiro pela anamnese enviada mais recente que a
 * responde e, na falta, pela inscrição aceita. Só preenche o que está vazio (rodar de novo não muda nada, salvo quem apagou a própria
 * profissão, que volta a receber a resposta), só na consultoria da sessão e, com a trava "só os próprios alunos", só nos de quem pede.
 * Resposta acima do limite fica de fora, sem cortar. Devolve só quantidades.
 */
@Service
public class PreenchimentoDeProfissoes {

    /** {@code acimaDoLimite}: ficaram sem profissão porque o que responderam não cabe no campo. */
    public record ProfissoesPreenchidas(int pelaAnamnese, int pelaInscricao, int acimaDoLimite) {
    }

    private final AlunoRepository alunos;
    private final AnamneseRepository anamneses;
    private final InscricaoRepository inscricoes;
    private final ProfissaoDaInscricao profissoes;
    private final Auditoria auditoria;

    PreenchimentoDeProfissoes(AlunoRepository alunos, AnamneseRepository anamneses, InscricaoRepository inscricoes,
                              ProfissaoDaInscricao profissoes, Auditoria auditoria) {
        this.alunos = alunos;
        this.anamneses = anamneses;
        this.inscricoes = inscricoes;
        this.profissoes = profissoes;
        this.auditoria = auditoria;
    }

    @Transactional
    public ProfissoesPreenchidas preencher() {
        Map<UUID, JsonNode> versoes = new HashMap<>();
        int pelaAnamnese = 0;
        int pelaInscricao = 0;
        int acima = 0;
        // shortcut: uma ou duas consultas por aluno sem profissão; é rotina de uma vez. Buscar em lote se passar de alguns milhares.
        for (List<UUID> lote : AlunoService.lotesDeIds(alunos.idsSemProfissao(AlunosDoEscopo.responsavelTravado()))) {
            for (Aluno aluno : alunos.buscarParaAlterarVarios(lote)) {
                if (aluno.getProfissao() != null || aluno.isAnonimizado()) continue; // mudou entre a lista e a trava
                String daAnamnese = anamneses.findByAlunoIdOrderByAtribuidaEmDesc(aluno.getId()).stream()
                        .filter(a -> a.getEnviadaEm() != null)
                        .sorted(Comparator.comparing(Anamnese::getEnviadaEm).reversed())
                        .map(a -> profissoes.escrita(a.getQuestionarioVersaoId(), a.getRespostas(), versoes))
                        .filter(Objects::nonNull).findFirst().orElse(null);
                if (PerguntaDeProfissao.cabeNaFicha(daAnamnese)) {
                    aluno.alterarProfissao(daAnamnese);
                    pelaAnamnese++;
                    continue;
                }
                String daInscricao = inscricoes.findByAlunoId(aluno.getId())
                        .map(i -> profissoes.escrita(i.getQuestionarioVersaoId(), i.getRespostas(), versoes)).orElse(null);
                if (PerguntaDeProfissao.cabeNaFicha(daInscricao)) {
                    aluno.alterarProfissao(daInscricao);
                    pelaInscricao++;
                } else if (daAnamnese != null || daInscricao != null) {
                    acima++;
                }
            }
        }
        if (pelaAnamnese + pelaInscricao > 0) {
            auditoria.registrarEvento("ALUNO_PROFISSOES_PREENCHIDAS", "ALUNO", null,
                    "Preencheu a profissão de alunos pelas respostas: " + (pelaAnamnese + pelaInscricao) + ".");
        }
        return new ProfissoesPreenchidas(pelaAnamnese, pelaInscricao, acima);
    }
}
