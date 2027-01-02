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
     * Sem aluno no id do caminho, por prefixo: catálogo e conteúdo da consultoria (biblioteca, modelos, questionários, vitrine,
     * WhatsApp, planos comerciais, lançamentos sem aluno, conta, equipe e tags).
     */
    private static final List<String> SEM_ALUNO = List.of("/alimentos", "/exercicios", "/ergogenicos", "/receitas", "/pastas-modelos",
            "/questionarios", "/vitrine", "/whatsapp", "/financeiro/planos", "/financeiro/lancamentos", "/financeiro/contas", "/financeiro/categorias",
            "/financeiro/transferencias", "/financeiro/overtraining-pay",
            // Repasse: o id é de membro da equipe (a rota é fechada para os travados pelo ESCOPO do PreAuthorize).
            "/financeiro/repasse",
            "/minha-conta", "/perfis", "/perfis-profissionais", "/usuarios", "/tags-de-alunos", "/contratos/modelos", "/layouts", "/notificacoes", "/agente",
            // Posts editoriais (E7): texto e imagens da consultoria, sem dado de aluno (V249).
            "/posts");

    /**
     * Sem aluno no id do caminho, padrão exato (rota nova por id sob estes prefixos falha aqui e pede decisão): agenda pessoal do
     * próprio membro, medidas de alimentos da TACO, modelos de mensagem dos interessados e a comunidade (mural, aulões, grupos e perfis são da consultoria inteira,
     * como para os próprios alunos; a decisão de travar ou não fica com o Gustavo, registrada no plano). Desafios: o cadastro é da
     * consultoria inteira, como o mural; o placar mostra ao membro travado o nome completo só dos próprios ({@code DesafiosService}).
     */
    private static final List<String> SEM_ALUNO_EXATAS = List.of("/agenda/agendas/{id}", "/agenda/agendas/{id}/contagem",
            // Tarefa do próprio membro; o aluno ligado é conferido no TarefaService.
            "/tarefas/{id}", "/tarefas/{id}/concluir", "/tarefas/{id}/reabrir",
            "/agenda/eventos/{id}",
            // Google Agenda: só age sobre divergência da conexão de quem está logado; o compromisso ou retorno é lido pelo responsável.
            "/agenda/google/mudancas/{itemId}/manter",
            // Reserva online: o link é de quem está logado; não há aluno.
            "/agenda/reservas/links/{id}", "/agenda/reservas/links/{id}/revogar",
            // Posts: o rascunho é da consultoria inteira, como o mural; o id é do post, não de aluno.
            "/posts/{id}", "/posts/{id}/exportar", "/posts/{id}/gerar", "/posts/{id}/imagens", "/posts/{id}/imagens/{imagemId}",
            "/posts/{id}/paginas/{pagina}/refazer", "/posts/{id}/revisao",
            // Regras das Automações: só o Administrador (acesso total), a quem a trava nunca se aplica.
            "/automacoes/regras/{id}", "/automacoes/regras/{id}/ativar", "/automacoes/regras/{id}/pausar",
            "/automacoes/regras/{id}/proximos",
            // Leitura única dos editores: só de quem pediu (outra pessoa = 404; o aluno é conferido ao criar); a do exame vive sob /alunos/{alunoId}.
            "/leituras/{id}",
            "/catalogo/alimentos/{id}/medidas",
            "/comunidade/aulas/{id}", "/comunidade/aulas/{id}/comentarios", "/comunidade/aulas/comentarios/{id}",
            "/comunidade/capas/{id}",
            "/comunidade/desafios/{id}", "/comunidade/desafios/{id}/cancelar", "/comunidade/desafios/{id}/premio-entregue",
            "/comunidade/desafios/{id}/publicar", "/comunidade/desafios/{id}/revisao", "/comunidade/desafios/{id}/encerrar",
            "/comunidade/mural/{id}", "/comunidade/mural/{id}/comentarios",
            "/comunidade/mural/comentarios/{id}", "/comunidade/mural/fotos/{id}", "/comunidade/mural/{id}/denuncias/dispensar",
            "/comunidade/mural/{id}/fixar", "/comunidade/mural/{id}/reacoes/{codigo}", "/comunidade/mural/{id}/votos",
            "/comunidade/perfis/{autorId}/apelido", "/comunidade/perfis/{autorId}/foto", "/comunidade/playlists/{id}",
            "/comunidade/playlists/{id}/aulas/ordem", "/comunidade/pods/{id}",
            // {marca} é um nome fixo (enum), sempre da conta de quem pede.
            "/primeiros-passos/marcas/{marca}");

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
                .filter(p -> !SEM_ALUNO_EXATAS.contains(p))
                .distinct().sorted().toList();
        assertThat(semClasse).isEmpty();
    }
}
