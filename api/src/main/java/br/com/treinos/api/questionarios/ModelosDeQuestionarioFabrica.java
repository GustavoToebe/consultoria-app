package br.com.treinos.api.questionarios;

import br.com.treinos.api.questionarios.ConteudoQuestionario.Condicao;
import br.com.treinos.api.questionarios.ConteudoQuestionario.Opcao;
import br.com.treinos.api.questionarios.ConteudoQuestionario.Pergunta;
import br.com.treinos.api.questionarios.ConteudoQuestionario.Secao;
import br.com.treinos.api.questionarios.dto.QuestionarioDtos.ModeloFabrica;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/**
 * Modelos prontos da plataforma para anamnese e inscrição (D11, 04/12): o rascunho nasce preenchido e o treinador edita e publica. Só
 * perguntas; nenhuma resposta, cálculo nem orientação de saúde. O de atualização ({@code PADRAO}) segue sendo o de
 * {@code atualizacao_modelo}. Ids de seção, pergunta e opção são fixos e legíveis (versão publicada guarda o tipo de cada id, que não
 * muda). Todo modelo passa no {@link ValidadorQuestionario} da sua finalidade, sem aviso (teste {@code QuestionarioFabricaIntegrationTest}).
 *
 * <p>Anamnese: os destinos no cadastro (nascimento, sexo, peso, objetivo e, na completa, profissão) já vêm ligados, um por campo.
 * Inscrição: a página pública não aceita outro destino além da profissão, nem foto, peso nem endereço ({@link ValidadorQuestionario#FORA_DA_INSCRICAO}); o modelo da ficha rápida repete a única
 * pergunta que {@code ConfiguracaoInscricaoService.criarFichaRapida} cria ({@code plano_combinado}, que o link sem plano esconde).
 */
public final class ModelosDeQuestionarioFabrica {

    private static final int FORMATO = 2;
    private static final String SIM = "sim";

    private ModelosDeQuestionarioFabrica() {
    }

    /** A finalidade do modelo: o {@code POST /questionarios} só aceita o modelo da finalidade escolhida. */
    public static Finalidade finalidade(ModeloFabrica modelo) {
        return switch (modelo) {
            case PADRAO -> Finalidade.ATUALIZACAO;
            case ANAMNESE_COMPLETA, ANAMNESE_ESSENCIAL -> Finalidade.ANAMNESE;
            case INSCRICAO_CAPTACAO, INSCRICAO_FICHA_RAPIDA -> Finalidade.INSCRICAO;
        };
    }

    /** O conteúdo do modelo da plataforma (não existe para {@code PADRAO}: o de atualização vem do banco). */
    public static ConteudoQuestionario de(ModeloFabrica modelo) {
        return switch (modelo) {
            case ANAMNESE_COMPLETA -> anamneseCompleta();
            case ANAMNESE_ESSENCIAL -> anamneseEssencial();
            case INSCRICAO_CAPTACAO -> inscricaoCaptacao();
            case INSCRICAO_FICHA_RAPIDA -> inscricaoFichaRapida();
            case PADRAO -> throw new IllegalArgumentException("O modelo de atualização vem do banco.");
        };
    }

    // ---------------------------------------------------------------- anamnese

    private static ConteudoQuestionario anamneseCompleta() {
        return conteudo(
                secao("dados-rotina", "Dados e rotina", mais(dadosBasicos(), List.of(
                        montar("profissao", TipoPergunta.TEXTO, "Qual é a sua profissão?", false, null, null, null, null,
                                DestinoNoPerfil.PROFISSAO, null, null, null),
                        escolha("rotina", "Como é a sua rotina durante o dia?", false, null,
                                "Maior parte do tempo sentado", "Maior parte do tempo em pé ou me movimentando", "Um pouco de cada"),
                        escolha("sono", "Quantas horas você dorme por noite?", false, null,
                                "Menos de 5 horas", "De 5 a 6 horas", "De 7 a 8 horas", "Mais de 8 horas")))),
                secao("historico-treino", "Histórico de treino", List.of(
                        simNao("treina_hoje", "Você treina atualmente?", true, null, null),
                        escolhaSe("tempo_treino", "Há quanto tempo você treina?", true, null, quando("treina_hoje"),
                                "Menos de 3 meses", "De 3 a 6 meses", "De 6 meses a 1 ano", "Mais de 1 ano"),
                        multipla("modalidades", "Quais atividades você pratica ou já praticou?", false, "Marque todas que quiser.",
                                "Musculação", "Corrida", "Ciclismo", "Natação", "Lutas", "Esportes coletivos",
                                "Funcional ou crossfit", "Yoga ou pilates", "Outra"),
                        escolha("dias_semana", "Quantos dias por semana você pode treinar?", true, null,
                                "1 a 2 dias", "3 dias", "4 dias", "5 dias ou mais"),
                        escolha("local_treino", "Onde você prefere treinar?", false, null,
                                "Academia", "Em casa", "Ao ar livre", "Outro lugar"),
                        textoLongo("treino_obs", "Quer contar mais sobre o seu histórico de treino?", false, null))),
                secao("saude-lesoes", "Saúde e lesões", List.of(
                        simNao("lesao", "Você tem ou já teve alguma lesão?", true, null, null),
                        textoLongo("lesao_quais", "Qual foi a lesão e há quanto tempo?", true, null, quando("lesao")),
                        simNao("dor", "Você sente dor ao se exercitar?", true, null, null),
                        texto("dor_onde", "Em que lugar do corpo?", true, null, quando("dor")),
                        simNao("medicamento", "Você usa algum medicamento de uso contínuo?", true, null, null),
                        texto("medicamento_quais", "Qual medicamento?", true, null, quando("medicamento")),
                        simNao("cirurgia", "Você já fez alguma cirurgia?", true, null, null),
                        texto("cirurgia_quais", "Qual cirurgia e quando?", true, null, quando("cirurgia")),
                        simNao("liberacao", "Você tem liberação médica para praticar atividade física?", false, null, null))),
                secao("habitos-alimentares", "Hábitos alimentares", List.of(
                        escolha("refeicoes", "Quantas refeições você faz por dia?", false, null,
                                "1 a 2 refeições", "3 refeições", "4 a 5 refeições", "6 refeições ou mais"),
                        simNao("restricao", "Você tem alguma restrição ou alergia alimentar?", true, null, null),
                        texto("restricao_quais", "Qual restrição ou alergia?", true, null, quando("restricao")),
                        escolha("agua", "Quanta água você bebe por dia?", false, null,
                                "Menos de 1 litro", "De 1 a 2 litros", "De 2 a 3 litros", "Mais de 3 litros"),
                        simNao("suplemento", "Você usa algum suplemento?", false, null, null),
                        texto("suplemento_quais", "Quais suplementos?", true, null, quando("suplemento")),
                        textoLongo("alimentacao_dia", "Como costuma ser a sua alimentação em um dia comum?", false, null))),
                secao("fotos-iniciais", "Fotos iniciais", List.of(
                        informativo("fotos_aviso", "Antes de enviar",
                                "As fotos ajudam a acompanhar a sua evolução e só a equipe as vê. Tire de corpo inteiro, com boa luz."),
                        fotos("fotos_iniciais", "Fotos iniciais", false, null, "Frente", "Lado", "Costas"))));
    }

    private static ConteudoQuestionario anamneseEssencial() {
        return conteudo(
                secao("sobre-voce", "Sobre você", mais(dadosBasicos(), List.of(
                        escolha("dias_semana", "Quantos dias por semana você pode treinar?", false, null,
                                "1 a 2 dias", "3 dias", "4 dias", "5 dias ou mais")))),
                secao("saude-e-restricoes", "Saúde e restrições", List.of(
                        simNao("lesao", "Você tem ou já teve alguma lesão?", true, null, null),
                        textoLongo("lesao_quais", "Qual foi a lesão e há quanto tempo?", true, null, quando("lesao")),
                        simNao("restricao", "Você tem alguma restrição ou alergia alimentar?", true, null, null),
                        texto("restricao_quais", "Qual restrição ou alergia?", true, null, quando("restricao")),
                        textoLongo("observacao", "Algo mais que a equipe deva saber?", false, null))));
    }

    /** Nascimento, sexo, peso e objetivo, cada um ligado ao seu campo do cadastro (um destino por pergunta). */
    private static List<Pergunta> dadosBasicos() {
        List<Opcao> sexos = List.of(
                new Opcao("masculino", "Masculino", null, "MASCULINO"),
                new Opcao("feminino", "Feminino", null, "FEMININO"),
                new Opcao("outro", "Outro", null, "OUTRO"),
                new Opcao("nao_informar", "Prefiro não informar"));
        return List.of(
                montar("nascimento", TipoPergunta.DATA, "Data de nascimento", false, null, null, true, null,
                        DestinoNoPerfil.DATA_NASCIMENTO, null, null, null),
                montar("sexo", TipoPergunta.ESCOLHA_UNICA, "Sexo", false, null, sexos, null, null, DestinoNoPerfil.SEXO, null, null, null),
                montar("peso", TipoPergunta.PESO, "Peso atual", false, "Em quilos.", null, null, null, DestinoNoPerfil.PESO,
                        null, null, null),
                montar("objetivo", TipoPergunta.TEXTO, "Qual é o seu principal objetivo?", true, null, null, null, null,
                        DestinoNoPerfil.OBJETIVO, null, null, null));
    }

    // ---------------------------------------------------------------- inscrição

    private static ConteudoQuestionario inscricaoCaptacao() {
        return conteudo(
                secao("seu-momento", "Seu momento", List.of(
                        simNao("ja_treina", "Você já treina atualmente?", false, null, null),
                        escolha("experiencia", "Qual é a sua experiência com treino?", false, null,
                                "Estou começando", "Já treinei por um tempo", "Treino com regularidade"),
                        escolha("dias_semana", "Quantos dias por semana pretende treinar?", false, null,
                                "1 a 2 dias", "3 dias", "4 dias", "5 dias ou mais"),
                        escolha("local_treino", "Onde pretende treinar?", false, null, "Academia", "Em casa", "Ao ar livre"))),
                secao("mais-sobre-voce", "Mais sobre você", List.of(
                        textoLongo("observacao", "Observação", false,
                                "Algo mais que a equipe deva saber? Informações de saúde ficam para depois, se a inscrição for aceita."))));
    }

    private static ConteudoQuestionario inscricaoFichaRapida() {
        return conteudo(secao("plano_combinado_secao", "Plano combinado", List.of(
                texto("plano_combinado", "Qual plano combinou?", false, null))));
    }

    // ---------------------------------------------------------------- peças

    private static ConteudoQuestionario conteudo(Secao... secoes) {
        return new ConteudoQuestionario(FORMATO, List.of(), List.of(secoes));
    }

    private static Secao secao(String uid, String titulo, List<Pergunta> perguntas) {
        return new Secao(uid, titulo, perguntas);
    }

    private static List<Pergunta> mais(List<Pergunta> primeiras, List<Pergunta> depois) {
        List<Pergunta> todas = new ArrayList<>(primeiras);
        todas.addAll(depois);
        return todas;
    }

    /** A condição "só aparece se respondeu Sim" na pergunta de Sim ou Não anterior. */
    private static Condicao quando(String perguntaId) {
        return new Condicao(perguntaId, List.of(SIM));
    }

    private static Pergunta texto(String id, String rotulo, boolean obrigatoria, String ajuda) {
        return texto(id, rotulo, obrigatoria, ajuda, null);
    }

    private static Pergunta texto(String id, String rotulo, boolean obrigatoria, String ajuda, Condicao mostrarSe) {
        return montar(id, TipoPergunta.TEXTO, rotulo, obrigatoria, ajuda, null, null, mostrarSe, null, null, null, null);
    }

    private static Pergunta textoLongo(String id, String rotulo, boolean obrigatoria, String ajuda) {
        return textoLongo(id, rotulo, obrigatoria, ajuda, null);
    }

    private static Pergunta textoLongo(String id, String rotulo, boolean obrigatoria, String ajuda, Condicao mostrarSe) {
        return montar(id, TipoPergunta.TEXTO_LONGO, rotulo, obrigatoria, ajuda, null, null, mostrarSe, null, null, null, null);
    }

    private static Pergunta simNao(String id, String rotulo, boolean obrigatoria, String ajuda, Condicao mostrarSe) {
        return montar(id, TipoPergunta.SIM_NAO, rotulo, obrigatoria, ajuda, null, null, mostrarSe, null, null, null, null);
    }

    private static Pergunta escolha(String id, String rotulo, boolean obrigatoria, String ajuda, String... opcoes) {
        return escolhaSe(id, rotulo, obrigatoria, ajuda, null, opcoes);
    }

    private static Pergunta escolhaSe(String id, String rotulo, boolean obrigatoria, String ajuda, Condicao mostrarSe, String... opcoes) {
        return montar(id, TipoPergunta.ESCOLHA_UNICA, rotulo, obrigatoria, ajuda, opcoesDe(opcoes), null, mostrarSe, null, null, null, null);
    }

    private static Pergunta multipla(String id, String rotulo, boolean obrigatoria, String ajuda, String... opcoes) {
        return montar(id, TipoPergunta.MULTIPLA_ESCOLHA, rotulo, obrigatoria, ajuda, opcoesDe(opcoes), null, null, null, null, null, null);
    }

    private static Pergunta informativo(String id, String rotulo, String texto) {
        return montar(id, TipoPergunta.INFORMATIVO, rotulo, false, null, null, null, null, null, null, null, texto);
    }

    /** Uma pergunta de fotos com um lugar para cada foto (a quantidade aceita é a dos lugares). */
    private static Pergunta fotos(String id, String rotulo, boolean obrigatoria, String ajuda, String... lugares) {
        return montar(id, TipoPergunta.FOTOS, rotulo, obrigatoria, ajuda, null, null, null, null, BigDecimal.valueOf(lugares.length),
                List.of(lugares), null);
    }

    /** Ids {@code o1}, {@code o2}... na ordem: estáveis e legíveis o bastante (a condição aponta para a pergunta, nunca para a opção). */
    private static List<Opcao> opcoesDe(String... rotulos) {
        List<Opcao> opcoes = new ArrayList<>();
        for (int i = 0; i < rotulos.length; i++) {
            opcoes.add(new Opcao("o" + (i + 1), rotulos[i]));
        }
        return opcoes;
    }

    private static Pergunta montar(String id, TipoPergunta tipo, String rotulo, boolean obrigatoria, String ajuda, List<Opcao> opcoes,
                                   Boolean somentePassado, Condicao mostrarSe, DestinoNoPerfil destino, BigDecimal max,
                                   List<String> lugares, String texto) {
        return new Pergunta(id, tipo, rotulo, obrigatoria, ajuda, null, null, null, null, opcoes, null, null, max, null, null,
                somentePassado, null, null, texto, null, mostrarSe, destino, null, null, null, lugares, null, null, null);
    }
}
