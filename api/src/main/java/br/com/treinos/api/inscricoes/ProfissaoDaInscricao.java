package br.com.treinos.api.inscricoes;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.questionarios.PerguntaDeProfissao;
import br.com.treinos.api.questionarios.QuestionarioResolver;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * A profissão de quem se inscreveu (lista, detalhe, filtro e contagens dão a mesma): a resposta da inscrição; na aceita, a da ficha e,
 * na falta, a resposta. A da aceita é dado do aluno: sem {@code ALUNO_LER} sai como não informada. Nada é gravado na inscrição.
 * Chamado dentro da transação de quem lê (o {@code @TenantId} vale). Dado pessoal: nunca em log.
 */
@Component
class ProfissaoDaInscricao {

    /** O que basta de cada inscrição. */
    record Linha(UUID id, UUID alunoId, boolean aceita, UUID versaoId, String respostas) {

        static Linha de(Inscricao i) {
            return new Linha(i.getId(), i.getAlunoId(), i.getSituacao() == SituacaoInscricao.ACEITA,
                    i.getQuestionarioVersaoId(), i.getRespostas());
        }
    }

    private final QuestionarioResolver questionarios;
    private final AlunoRepository alunos;
    private final JsonMapper json;

    ProfissaoDaInscricao(QuestionarioResolver questionarios, AlunoRepository alunos, JsonMapper json) {
        this.questionarios = questionarios;
        this.alunos = alunos;
        this.json = json;
    }

    /** Inscrição → profissão; quem não tem fica fora do mapa. */
    Map<UUID, String> de(List<Linha> linhas) {
        boolean veAluno = AcessoAtual.pode("ALUNO_LER");
        List<UUID> aceitos = linhas.stream().map(Linha::alunoId).filter(Objects::nonNull).toList();
        Map<UUID, String> daFicha = !veAluno || aceitos.isEmpty() ? Map.of() : alunos.findAllById(aceitos).stream()
                .filter(a -> a.getProfissao() != null).collect(Collectors.toMap(Aluno::getId, Aluno::getProfissao));
        Map<UUID, JsonNode> versoes = new HashMap<>();
        Map<UUID, String> resultado = new HashMap<>();
        for (Linha l : linhas) {
            if (l.alunoId() != null && !veAluno) continue;
            String profissao = l.alunoId() == null ? null : daFicha.get(l.alunoId());
            if (profissao == null) {
                String escrita = escrita(l.versaoId(), l.respostas(), versoes);
                if (PerguntaDeProfissao.cabeNaFicha(escrita)) profissao = escrita;
            }
            if (profissao != null) resultado.put(l.id(), profissao);
        }
        return resultado;
    }

    /**
     * A resposta de profissão como foi escrita (pode passar do limite da ficha); nula sem respostas, sem a pergunta ou em branco.
     * {@code versoes} é o cache das versões já lidas nesta chamada.
     */
    String escrita(UUID versaoId, String respostas, Map<UUID, JsonNode> versoes) {
        if (versaoId == null || respostas == null) return null;
        JsonNode conteudo = versoes.computeIfAbsent(versaoId, v -> json.readTree(questionarios.fixa(v).conteudo()));
        return PerguntaDeProfissao.resposta(conteudo, json.readTree(respostas));
    }
}
