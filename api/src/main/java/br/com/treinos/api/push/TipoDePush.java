package br.com.treinos.api.push;

/**
 * O tipo de um envio da fila {@code push_envio} (V106; V112 acrescenta {@link #ATUALIZACAO_ATENCAO} e a V199, {@link #NOTA_NO_TREINO},
 * os dois que vão a um membro da equipe, {@link #paraMembro}).
 * O título e o corpo de cada um são fixos aqui, sem dado pessoal, menos o corpo do {@link #ATUALIZACAO_ATENCAO}, que leva só o
 * primeiro nome do aluno ({@link #corpoDaAtencao}). O {@code data} leva só o código para o app saber para onde ir.
 */
public enum TipoDePush {

    COMPROMISSO("Compromisso atualizado", "Abra o app para ver o que mudou.", "compromisso"),
    PLANO_LIBERADO("Plano liberado", "Seu novo plano está disponível. Abra o app para ver.", "plano"),
    /**
     * Ao responsável do aluno (membro da equipe), quando a atualização enviada teve pontos de atenção (V112, R7). O corpo leva só o
     * primeiro nome do aluno (decisão do Gustavo, 27/11), nunca peso, nota, motivo, quantos pontos nem outro dado de saúde, porque
     * o texto passa pelo Expo/APNs/FCM e aparece na tela bloqueada. Sem um aluno só a nomear, o corpo daqui, sem nome.
     */
    ATUALIZACAO_ATENCAO("Atualização com pontos de atenção", "Novo ponto de atenção. Abra o app para ver.", "atencao"),
    /**
     * Ao responsável do aluno (membro da equipe), quando o aluno escreve a primeira nota de uma sessão de treino (D7 de
     * {@code docs/planos/execucao-e-fim-do-treino-30-11.md}). O corpo leva só o primeiro nome do aluno e o nome do exercício
     * ({@link #corpoDaNota}), montados ao enfileirar; nunca o texto da nota nem id. Este corpo é o de quando o guardado faltar.
     */
    NOTA_NO_TREINO("Nota no treino", "Um aluno escreveu uma nota em um exercício", "nota"),
    /**
     * Ao aluno que sumiu (V140, reengajamento automático). Não passa pela fila {@code push_envio}: sai direto por
     * {@link PushDeReengajamento}, com o corpo montado do texto da consultoria (o corpo daqui não é usado).
     */
    REENGAJAMENTO("Hora de voltar ao treino", "Seu treino está esperando. Abra o app.", "treino"),
    /**
     * Ao aluno convidado a avaliar a consultoria (pesquisa de satisfação). Também não passa pela fila: sai direto por
     * {@link PushDeSatisfacao}, uma vez por convite, com este texto fixo.
     */
    SATISFACAO("Como está sendo sua experiência?", "Leva menos de 1 minuto. Abra o app para avaliar.", "satisfacao");

    private final String titulo;
    private final String corpo;
    private final String codigoNoApp;

    TipoDePush(String titulo, String corpo, String codigoNoApp) {
        this.titulo = titulo;
        this.corpo = corpo;
        this.codigoNoApp = codigoNoApp;
    }

    String titulo() {
        return titulo;
    }

    String corpo() {
        return corpo;
    }

    String codigoNoApp() {
        return codigoNoApp;
    }

    /** Vai a um membro da equipe (o job confere o membro, não o aluno): senão o join com {@code aluno} apagaria o token do treinador. */
    boolean paraMembro() {
        return this == ATUALIZACAO_ATENCAO || this == NOTA_NO_TREINO;
    }

    /**
     * O corpo do {@link #ATUALIZACAO_ATENCAO}: "Novo ponto de atenção: Ana. Abra o app para ver." com o primeiro nome (a primeira
     * palavra do nome; minimização). Nome nulo ou em branco: o corpo sem nome.
     */
    static String corpoDaAtencao(String nomeDoAluno) {
        String primeiro = nomeDoAluno == null || nomeDoAluno.isBlank() ? null : nomeDoAluno.strip().split("\\s+", 2)[0];
        return primeiro == null ? ATUALIZACAO_ATENCAO.corpo : "Novo ponto de atenção: " + primeiro + ". Abra o app para ver.";
    }

    /** Tamanho máximo, em caracteres, do nome e do exercício no corpo da {@link #NOTA_NO_TREINO} (a tela bloqueada é curta). */
    static final int MAXIMO_NO_CORPO_DA_NOTA = 40;

    /**
     * O corpo da {@link #NOTA_NO_TREINO}: "Ana escreveu uma nota em Agachamento livre". Só o primeiro nome (a primeira palavra) e o
     * exercício, cada um cortado em {@value #MAXIMO_NO_CORPO_DA_NOTA} caracteres; sem nome, "Um aluno"; sem exercício, "um exercício".
     * Nunca recebe o texto da nota.
     */
    static String corpoDaNota(String nomeDoAluno, String exercicio) {
        String primeiro = nomeDoAluno == null || nomeDoAluno.isBlank() ? null : nomeDoAluno.strip().split("\\s+", 2)[0];
        String ex = exercicio == null ? "" : exercicio.strip().replaceAll("\\s+", " ");
        return (primeiro == null ? "Um aluno" : cortar(primeiro)) + " escreveu uma nota em " + (ex.isEmpty() ? "um exercício" : cortar(ex));
    }

    /** O corpo do push que junta {@code n} (2 ou mais) avisos de alunos diferentes do mesmo responsável: sem nome, sem exercício, sem nota. */
    static String corpoDeVariasNotas(int n) {
        return n + " alunos escreveram notas no treino";
    }

    private static String cortar(String texto) {
        return texto.codePointCount(0, texto.length()) <= MAXIMO_NO_CORPO_DA_NOTA ? texto
                : texto.substring(0, texto.offsetByCodePoints(0, MAXIMO_NO_CORPO_DA_NOTA));
    }
}
