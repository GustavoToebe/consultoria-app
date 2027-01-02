package br.com.treinos.api.push;

/**
 * O tipo de um envio da fila {@code push_envio} (V106; V112 acrescenta {@link #ATUALIZACAO_ATENCAO}, a V122 {@link #NOTA_NO_TREINO} e a
 * V141 {@link #COBRANCA_ATRASADA} e {@link #ACESSO_PAUSADO}, os que vão a um membro da equipe, {@link #paraMembro}).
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
     * A quem vê o financeiro do aluno ({@link PushService#enfileirarCobrancaAtrasada}), pela regra de atenção "Pagamento atrasado"
     * (V141): uma vez por cobrança por marco (o atraso chegou aos N dias da regra, ou o último lembrete por e-mail saiu e a cobrança
     * segue aberta). O corpo leva só o primeiro nome e, no marco dos dias, quantos dias ({@link #corpoDaCobrancaAtrasada}); nunca o
     * valor. Este corpo é o de quando o guardado faltar.
     */
    COBRANCA_ATRASADA("Pagamento atrasado", "Um aluno está com o pagamento atrasado. Abra o app para ver.", "cobranca"),
    /**
     * A quem vê o financeiro do aluno, quando a pausa automática por atraso pausou o acesso dele (V141). Corpo com o primeiro nome
     * ({@link #corpoDoAcessoPausado}); nunca o valor. Este corpo é o de quando o guardado faltar.
     */
    ACESSO_PAUSADO("Acesso pausado por atraso", "O acesso de um aluno foi pausado por atraso no pagamento.", "pausa"),
    /**
     * Ao aluno que sumiu (V140, reengajamento automático). Não passa pela fila {@code push_envio}: sai direto por
     * {@link PushDeReengajamento}, com o corpo montado do texto da consultoria (o corpo daqui não é usado).
     */
    REENGAJAMENTO("Hora de voltar ao treino", "Seu treino está esperando. Abra o app.", "treino"),
    /**
     * Ao aluno convidado a avaliar a consultoria (pesquisa de satisfação). Também não passa pela fila: sai direto por
     * {@link PushDeSatisfacao}, uma vez por convite, com este texto fixo.
     */
    SATISFACAO("Como está sendo sua experiência?", "Leva menos de 1 minuto. Abra o app para avaliar.", "satisfacao"),
    /**
     * À aluna que ligou o lembrete e ainda não registrou o dia (V214, {@link LembreteDiario}). Texto fixo e genérico: aparece na
     * tela bloqueada, então nada aqui (nem o nome do tipo nem o código) diz do que é o registro. Não entra no sino.
     */
    LEMBRETE_DIARIO("Lembrete diário", "Lembrete: registre seu dia no app", "registro"),
    /**
     * Ao aluno que recebeu mensagem ou resposta pelas Automações (V222). Sai direto ({@link PushDeReengajamento#avisarMensagem}), fora
     * da fila; texto fixo: o conteúdo só se lê dentro do app, autenticado.
     */
    MENSAGEM("Nova mensagem", "Abra o app para ler.", "mensagem"),
    /**
     * À equipe, quando chega mensagem numa conversa do WhatsApp que estava em dia. Sai direto
     * ({@link PushDeReengajamento#avisarConversa}); sem nome nem conteúdo.
     */
    CONVERSA("Nova mensagem", "Abra o app para ler.", "conversa"),
    /**
     * Ao aluno que ganhou emblema (gamificação, V230): um aviso por sincronização, com quantos estão por ver. Nunca o nome do
     * emblema (a família Diário diria que ele registra dieta ou água).
     */
    EMBLEMAS("Conquista nova", "Você ganhou um emblema.", "conquistas"),
    /**
     * A quem usa um APK antigo ({@link AvisoDeAndroidAntigo}): sai direto, fora da fila, com o texto de {@code BloqueioDoAndroid}
     * (o daqui não é usado). O app antigo não conhece o código e só abre.
     */
    ATUALIZE_O_APP("Atualize o app", "Abra o app para ver como atualizar.", "versao"),
    /**
     * À equipe quando chega um interessado (V411). Texto fixo, sem nome, telefone nem resposta; o {@code data} leva só o id da
     * inscrição, para o toque abri-la. Vários do mesmo membro saem num push só, com a quantidade.
     */
    INSCRICAO_NOVA("Novo interessado", "Alguém acabou de se inscrever.", "interessado"),
    /** À equipe quando o pagamento online é confirmado antes do aceite (V411); o toque leva ao mesmo lugar do de cima. */
    INSCRICAO_PAGA("Pagamento recebido, falta aprovar", "Abra o app para aprovar a inscrição.", "interessado"),
    /**
     * Resumo diário das 8h a quem tem retorno de interessado para hoje ou atrasado (V411, {@link ResumoDeRetornos}). Só a
     * contagem ({@link #corpoDosRetornos}), refeita no envio; este corpo é o de quando ela faltar.
     */
    RETORNOS_DO_DIA("Retornos de hoje", "Você tem retornos para hoje.", "retornos"),
    /**
     * Ao membro que passou a ser o responsável por interessados (V411): um por troca, sem nome nem quantidade. O push abre a lista.
     */
    INSCRICAO_RECEBIDA("Você agora é o responsável", "Abra o app para ver os interessados.", "interessado"),
    /** O mesmo, por alunos (V411). */
    ALUNO_RECEBIDO("Você agora é o responsável", "Abra o app para ver os alunos.", "responsavel"),
    /**
     * Fim do teste grátis, só ao administrador: saem direto ({@link PushDoTeste}), fora da fila, uma vez por pessoa. Texto fixo,
     * sem nome nem valor.
     */
    TESTE_FALTAM_2_DIAS("Faltam 2 dias do teste", "Escolha um plano para não parar.", "teste"),
    TESTE_ULTIMO_DIA("Último dia do teste", "Escolha um plano para não parar.", "teste"),
    TESTE_ACABOU("Seu teste acabou", "Escolha um plano para voltar.", "teste");

    private final String titulo;
    private final String corpo;
    private final String codigoNoApp;

    TipoDePush(String titulo, String corpo, String codigoNoApp) {
        this.titulo = titulo;
        this.corpo = corpo;
        this.codigoNoApp = codigoNoApp;
    }

    public String titulo() {
        return titulo;
    }

    public String corpo() {
        return corpo;
    }

    String codigoNoApp() {
        return codigoNoApp;
    }

    /**
     * A rota interna do app a que o item do sino do ALUNO leva (nunca URL externa). Nula = só avisa. Segue o formato de
     * {@code ck_notificacao_destino}. Os avisos da equipe vão direto ao aluno, à atualização ou à cobrança: o destino deles nasce no
     * gancho ({@link PushService}).
     */
    String destinoNoApp() {
        return switch (this) {
            case COMPROMISSO -> "/aluno";
            case PLANO_LIBERADO -> "/aluno/treino";
            case SATISFACAO -> "/aluno/satisfacao";
            case MENSAGEM -> "/aluno/mensagens";
            case EMBLEMAS -> "/aluno/conquistas";
            case REENGAJAMENTO, CONVERSA, ATUALIZACAO_ATENCAO, NOTA_NO_TREINO, COBRANCA_ATRASADA, ACESSO_PAUSADO, LEMBRETE_DIARIO,
                 ATUALIZE_O_APP, INSCRICAO_NOVA, INSCRICAO_PAGA, RETORNOS_DO_DIA, INSCRICAO_RECEBIDA, ALUNO_RECEBIDO,
                 TESTE_FALTAM_2_DIAS, TESTE_ULTIMO_DIA, TESTE_ACABOU -> null;
        };
    }

    /** Vai a um membro da equipe (o job confere o membro, não o aluno): senão o join com {@code aluno} apagaria o token do treinador. */
    boolean paraMembro() {
        return this == ATUALIZACAO_ATENCAO || this == NOTA_NO_TREINO || this == COBRANCA_ATRASADA || this == ACESSO_PAUSADO
                || this == ALUNO_RECEBIDO || deInteressados();
    }

    /** De interessados: o job confere {@code INSCRICAO_LER} e a preferência do tipo. */
    boolean deInteressados() {
        return daInscricao() || this == RETORNOS_DO_DIA || this == INSCRICAO_RECEBIDA;
    }

    /** De uma inscrição: a {@code referencia} é ela. */
    boolean daInscricao() {
        return this == INSCRICAO_NOVA || this == INSCRICAO_PAGA;
    }

    /** Do financeiro do aluno: o job confere {@code FINANCEIRO_LER} do membro, e não as permissões da atenção. */
    boolean doFinanceiro() {
        return this == COBRANCA_ATRASADA || this == ACESSO_PAUSADO;
    }

    /**
     * Tem uma linha por referência (aluno, cobrança e marco, ou inscrição); as do mesmo membro reservadas juntas saem num push
     * só, com {@link #corpoDeVarios}.
     */
    boolean juntaPorDestino() {
        return this == NOTA_NO_TREINO || this == COBRANCA_ATRASADA || this == ACESSO_PAUSADO || daInscricao();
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

    /** "Você ganhou um emblema." ou "Você ganhou 2 emblemas.": só a contagem. */
    static String corpoDosEmblemas(int n) {
        return n <= 1 ? EMBLEMAS.corpo : "Você ganhou " + n + " emblemas.";
    }

    /** "Você tem 1 retorno hoje" ou "Você tem 3 retornos hoje" (os atrasados entram na conta): sem nome nem descrição. */
    static String corpoDosRetornos(int n) {
        return n <= 0 ? RETORNOS_DO_DIA.corpo : "Você tem " + n + (n == 1 ? " retorno hoje" : " retornos hoje");
    }

    /** O corpo que junta {@code n} (2 ou mais) linhas do mesmo membro reservadas juntas ({@link #juntaPorDestino}); sem nome nem valor. */
    String corpoDeVarios(int n) {
        return switch (this) {
            case COBRANCA_ATRASADA -> n + " avisos de pagamento atrasado. Abra o app para ver.";
            case ACESSO_PAUSADO -> n + " alunos tiveram o acesso pausado por atraso.";
            case INSCRICAO_NOVA -> n + " pessoas se inscreveram.";
            case INSCRICAO_PAGA -> n + " pagamentos recebidos, falta aprovar.";
            default -> corpoDeVariasNotas(n);
        };
    }

    /**
     * O corpo da {@link #COBRANCA_ATRASADA}: "Ana está com o pagamento atrasado há 5 dias." no marco dos dias ({@code dias} não nulo) e
     * "Ana não pagou depois do último lembrete." no do último lembrete. Só o primeiro nome (sem nome, "Um aluno"); nunca o valor.
     */
    static String corpoDaCobrancaAtrasada(String nomeDoAluno, Integer dias) {
        String quem = primeiroNome(nomeDoAluno, "Um aluno");
        return dias == null ? quem + " não pagou depois do último lembrete."
                : quem + " está com o pagamento atrasado há " + dias + (dias == 1 ? " dia." : " dias.");
    }

    /** O corpo do {@link #ACESSO_PAUSADO}: "O acesso de Ana foi pausado por atraso no pagamento." (sem nome, o corpo fixo). */
    static String corpoDoAcessoPausado(String nomeDoAluno) {
        String primeiro = primeiroNome(nomeDoAluno, null);
        return primeiro == null ? ACESSO_PAUSADO.corpo : "O acesso de " + primeiro + " foi pausado por atraso no pagamento.";
    }

    private static String primeiroNome(String nome, String semNome) {
        return nome == null || nome.isBlank() ? semNome : cortar(nome.strip().split("\\s+", 2)[0]);
    }

    private static String cortar(String texto) {
        return texto.codePointCount(0, texto.length()) <= MAXIMO_NO_CORPO_DA_NOTA ? texto
                : texto.substring(0, texto.offsetByCodePoints(0, MAXIMO_NO_CORPO_DA_NOTA));
    }
}
