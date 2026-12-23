package br.com.treinos.api.agente;

import java.util.List;
import java.util.UUID;

/**
 * As ações sensíveis que o assistente pode PROPOR (nunca executa): a rota comum que as faz, a permissão de quem confirma e o título
 * fixo do cartão. {@code permissoes}: as da rota e as de ler o que o cartão mostra.
 */
public enum AcaoSensivel {

    COBRANCA_VENCIMENTO(Area.DINHEIRO, "COBRANCA", "Mudar o vencimento de uma cobrança", "POST", "/cobrancas/%s/vencimento",
            List.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR")),
    COBRANCA_PAGAMENTO(Area.DINHEIRO, "COBRANCA", "Registrar pagamento recebido", "POST", "/cobrancas/%s/baixa-manual",
            List.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR")),
    TREINO_EXCLUIR(Area.EXCLUSAO, "TREINO", "Excluir um treino nunca publicado", "DELETE", "/planos-treino/%s",
            List.of("TREINO_LER", "TREINO_ALTERAR", "ALUNO_LER")),
    DIETA_EXCLUIR(Area.EXCLUSAO, "DIETA", "Excluir uma dieta nunca publicada", "DELETE", "/planos-dieta/%s",
            List.of("DIETA_LER", "DIETA_ALTERAR", "ALUNO_LER")),
    ACESSO_DESATIVAR(Area.PERMISSOES, "ALUNO", "Desativar o acesso do aluno ao app", "POST", "/alunos/%s/acesso/desativar",
            List.of("ALUNO_LER", "ALUNO_CONVITE")),
    ACESSO_REATIVAR(Area.PERMISSOES, "ALUNO", "Reativar o acesso do aluno ao app", "POST", "/alunos/%s/acesso/reativar",
            List.of("ALUNO_LER", "ALUNO_CONVITE"));

    public enum Area { DINHEIRO, EXCLUSAO, PERMISSOES }

    private final Area area;
    private final String entidade;
    private final String titulo;
    private final String metodo;
    private final String caminho;
    private final List<String> permissoes;

    AcaoSensivel(Area area, String entidade, String titulo, String metodo, String caminho, List<String> permissoes) {
        this.area = area;
        this.entidade = entidade;
        this.titulo = titulo;
        this.metodo = metodo;
        this.caminho = caminho;
        this.permissoes = permissoes;
    }

    public Area area() {
        return area;
    }

    /** A entidade do alvo na auditoria. */
    String entidade() {
        return entidade;
    }

    String titulo() {
        return titulo;
    }

    String metodo() {
        return metodo;
    }

    String caminho(UUID alvoId) {
        return caminho.formatted(alvoId);
    }

    List<String> permissoes() {
        return permissoes;
    }

    /** Exclusão não tem desfazer na tela: a pessoa digita o nome do aluno. */
    boolean exigeNome() {
        return area == Area.EXCLUSAO;
    }
}
