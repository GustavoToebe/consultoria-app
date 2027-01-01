package br.com.treinos.api.googleagenda;

/** O que pode dar errado sincronizando, em português: o que houve e o que fazer. Vai com o código curto do registro. */
enum FalhaDoGoogle {

    GOOGLE_FORA("O Google não respondeu.", "Nada foi apagado. Tentamos de novo sozinhos em alguns minutos."),
    LEITURA("Não conseguimos ler a agenda \"Overtraining\" no Google.",
            "Nada foi apagado. Toque em Sincronizar agora; se continuar, copie o código e envie para o suporte."),
    CONTA_RECUSADA("O Google não deixa esta conta usar a agenda.",
            "Contas de empresa ou escola podem bloquear. Desconecte e conecte uma conta pessoal do Google."),
    ITEM_IGNORADO("Um evento ou uma mudança feita no Google não entrou no app.",
            "No app ele continua como estava. Confira a data e a repetição no Google: o app só repete sem intervalo."),
    LIMITE_DE_EVENTOS("Sua agenda chegou ao limite de eventos, então um evento do Google não entrou.",
            "Apague eventos antigos aqui e mude o evento no Google para ele vir de novo."),
    FALHA_NO_ENVIO("Um item da sua agenda não chegou ao Google depois de várias tentativas.",
            "Desconecte e conecte de novo para reenviar."),
    REVOGADO("O acesso foi retirado no Google.", "Conecte de novo para voltar a sincronizar."),
    AGENDA_APAGADA("A agenda \"Overtraining\" foi apagada no Google.",
            "Seus eventos continuam aqui. Toque em Criar de novo.");

    final String mensagem;
    final String oQueFazer;

    FalhaDoGoogle(String mensagem, String oQueFazer) {
        this.mensagem = mensagem;
        this.oQueFazer = oQueFazer;
    }
}
