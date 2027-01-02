package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.equipe.AcessoAtual;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/**
 * As telas a que o assistente pode mandar a pessoa quando não faz o que ela pediu. Lista fechada: o modelo escolhe um código, nunca
 * escreve endereço, e o app traduz o código em rota ({@code dominio/destinoDoOver.ts}, espelho desta lista). {@code umaDe} vazia =
 * basta ter todas.
 */
enum DestinoNoApp {

    PLANOS_DO_ALUNO("criar, publicar, excluir ou duplicar plano, e as pastas do aluno", true, List.of("ALUNO_LER"),
            List.of("TREINO_ALTERAR", "TREINO_PUBLICAR", "DIETA_ALTERAR", "DIETA_PUBLICAR", "PASTA_ALTERAR")),
    CADASTRO_DO_ALUNO("dados, tags e observações do aluno", true, List.of("ALUNO_LER", "ALUNO_ALTERAR"), List.of()),
    ACESSO_DO_ALUNO("convite, senha e acesso do aluno ao app", true, List.of("ALUNO_LER", "ALUNO_CONVITE"), List.of()),
    COBRANCAS("cobrar, dar baixa, mudar vencimento, estornar ou renegociar", false, List.of("FINANCEIRO_LER", "FINANCEIRO_ALTERAR"), List.of()),
    COMO_EU_TRABALHO("criar, mudar ou apagar combinado de trabalho", false, List.of("MARCA_ALTERAR"), List.of()),
    NOVO_ALUNO("cadastrar aluno", false, List.of("ALUNO_ALTERAR"), List.of()),
    AGENDA("marcar ou mudar compromisso", false, List.of("AGENDA_LER", "AGENDA_ALTERAR"), List.of()),
    BIBLIOTECA("cadastrar ou mudar exercício, alimento ou suplemento", false, List.of("BIBLIOTECA_LER", "BIBLIOTECA_ALTERAR"), List.of()),
    PLANEJAMENTO("criar ou mudar modelo", false, List.of("MODELO_LER", "MODELO_ALTERAR"), List.of()),
    POSTS("criar ou mudar post", false, List.of("POST_ALTERAR"), List.of()),
    EQUIPE("convidar ou mudar alguém da equipe", false, List.of("EQUIPE_LER", "USUARIO_ALTERAR"), List.of());

    private final String paraQue;
    private final boolean deAluno;
    private final List<String> todas;
    private final List<String> umaDe;

    DestinoNoApp(String paraQue, boolean deAluno, List<String> todas, List<String> umaDe) {
        this.paraQue = paraQue;
        this.deAluno = deAluno;
        this.todas = todas;
        this.umaDe = umaDe;
    }

    boolean deAluno() {
        return deAluno;
    }

    /** Quem está logado abre a tela e faz nela o que pediu. */
    boolean permitido() {
        return todas.stream().allMatch(AcessoAtual::pode) && (umaDe.isEmpty() || umaDe.stream().anyMatch(AcessoAtual::pode));
    }

    static String codigos() {
        return Arrays.stream(values()).map(d -> "\"" + d.name() + "\"").collect(Collectors.joining(","));
    }

    static String explicados() {
        return Arrays.stream(values()).map(d -> d.name() + " = " + d.paraQue).collect(Collectors.joining("; "));
    }
}
