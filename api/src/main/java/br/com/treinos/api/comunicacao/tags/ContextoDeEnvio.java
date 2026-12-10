package br.com.treinos.api.comunicacao.tags;

/**
 * Contexto não sensível (LGPD) usado para preencher as {@code #TAGS#} de um layout de comunicação.
 * Nunca transporta peso, dieta, CPF, endereço, objetivo clínico ou idade/ano de nascimento.
 */
public record ContextoDeEnvio(
        String consultoriaNome,
        String consultoriaTelefone,
        String consultoriaEmail,
        String pessoaNome,
        String pessoaEmail,
        String aniversarioDiaMes,
        String propostaPlano,
        String propostaValor,
        String linkVitrine,
        String linkApp,
        String linkAnamnese,
        String questionarioNome,
        String contratoTitulo,
        String contratoPrazo,
        String linkContrato,
        String cobrancaDescricao,
        String cobrancaValor,
        String cobrancaVencimento,
        String cobrancaEmAberto,
        String cobrancaDiasAtraso,
        String linkContaAluno,
        String compromissoData,
        String diasSemTreino,
        String planoNome
) {

    /** Primeiro nome extraído de {@link #pessoaNome()}, ou vazio se ausente. */
    public String primeiroNome() {
        if (pessoaNome == null || pessoaNome.isBlank()) {
            return "";
        }
        String limpo = pessoaNome.strip();
        int espaco = limpo.indexOf(' ');
        return espaco < 0 ? limpo : limpo.substring(0, espaco);
    }

    /** Contexto fictício realista para pré-visualização de layouts na interface. */
    public static ContextoDeEnvio exemplo(String consultoriaNome, String consultoriaTelefone, String consultoriaEmail) {
        String nomeCons = (consultoriaNome == null || consultoriaNome.isBlank()) ? "Consultoria Exemplo" : consultoriaNome.strip();
        String telCons = (consultoriaTelefone == null || consultoriaTelefone.isBlank()) ? "(11) 99999-0000" : consultoriaTelefone.strip();
        String emailCons = (consultoriaEmail == null || consultoriaEmail.isBlank()) ? "contato@exemplo.app" : consultoriaEmail.strip();
        return new ContextoDeEnvio(
                nomeCons,
                telCons,
                emailCons,
                "Marina Costa",
                "marina.exemplo@overtraining.app",
                "15/08",
                "Plano Trimestral",
                "R$ 290,00",
                "https://overtraining.app/v/exemplo",
                "https://overtraining.app",
                "https://overtraining.app/anamnese/exemplo",
                "Anamnese inicial",
                "Contrato de consultoria",
                "20/08/2026",
                "https://overtraining.app/contrato/exemplo",
                "Mensalidade agosto",
                "R$ 290,00",
                "10/08/2026",
                "R$ 290,00",
                "5",
                "https://overtraining.app/aluno/conta",
                "18/08/2026 às 09:00",
                "7",
                "Plano Trimestral"
        );
    }
}
