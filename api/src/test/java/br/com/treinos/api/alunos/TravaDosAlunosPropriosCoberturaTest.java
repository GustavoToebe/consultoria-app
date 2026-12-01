package br.com.treinos.api.alunos;

import br.com.treinos.api.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Toda rota da equipe com id no caminho precisa estar classificada para a trava "só os próprios alunos": aluno no caminho (sozinha),
 * recurso de aluno ({@link TravaDosAlunosProprios#RECURSOS}), negada com a trava ({@link TravaDosAlunosProprios#NEGADAS}) ou sem aluno
 * ({@link #SEM_ALUNO}, com o porquê). Rota nova que não cai em nenhuma falha aqui: decida antes de publicar.
 */
class TravaDosAlunosPropriosCoberturaTest extends AbstractIntegrationTest {

    /** Rotas do aluno, públicas e da integração: a trava é só da equipe. */
    private static final List<String> FORA_DA_EQUIPE = List.of("/aluno", "/publico", "/auth", "/integracao", "/actuator", "/monitoramento");

    /**
     * Sem aluno no id do caminho: catálogo e conteúdo da consultoria (biblioteca, modelos, questionários, vitrine, WhatsApp, planos
     * comerciais, lançamentos sem aluno, conta, equipe), agenda pessoal do próprio membro, interessados (ainda não são alunos) e a
     * comunidade (mural e aulões são da consultoria inteira, como para os próprios alunos; ficou registrado no plano).
     */
    private static final List<String> SEM_ALUNO = List.of("/alimentos", "/exercicios", "/ergogenicos", "/receitas", "/pastas-modelos",
            "/questionarios", "/vitrine", "/whatsapp", "/financeiro/planos", "/financeiro/lancamentos", "/financeiro/overtraining-pay",
            "/minha-conta", "/perfis", "/usuarios", "/tags-de-alunos", "/agenda/agendas", "/agenda/eventos", "/contratos/modelos",
            "/inscricoes", "/comunidade");

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mapeamento;

    @Test
    void todaRotaDaEquipeComIdNoCaminhoEstaClassificada() {
        List<String> semClasse = mapeamento.getHandlerMethods().keySet().stream()
                .flatMap(info -> info.getPatternValues().stream())
                .filter(p -> p.contains("{"))
                .filter(p -> FORA_DA_EQUIPE.stream().noneMatch(f -> TravaDosAlunosProprios.casa(p, f)))
                .filter(p -> !p.contains("{alunoId}") && !TravaDosAlunosProprios.casa(p, "/alunos/{id}"))
                .filter(p -> TravaDosAlunosProprios.RECURSOS.stream().noneMatch(r -> TravaDosAlunosProprios.casa(p, r.prefixo())))
                .filter(p -> TravaDosAlunosProprios.NEGADAS.stream().noneMatch(n -> TravaDosAlunosProprios.casa(p, n)))
                .filter(p -> SEM_ALUNO.stream().noneMatch(s -> TravaDosAlunosProprios.casa(p, s)))
                .distinct().sorted().toList();
        assertThat(semClasse).isEmpty();
    }
}
