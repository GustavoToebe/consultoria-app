package br.com.treinos.api.termos;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Seção 5 do aviso de privacidade (28/11): a importação assistida envia o texto lido e, no arquivo escaneado ou imagem,
 * o arquivo inteiro ao provedor de IA, sem o nome do arquivo. Em 22/12 o assistente passou a propor ações sensíveis e, por
 * decisão do Gustavo, {@link Termos#VERSAO} subiu (todos aceitam de novo). Em 23/12 o assistente passou a ler cobranças, anamnese,
 * exames e fotos, e o aviso ganhou o parágrafo da Google Agenda: novo aceite. Em 24/12 entrou o texto aprovado
 * ({@code docs/planos/aviso-privacidade-24-12.md}): fontes, "Treinando agora", reserva online e pontos de atenção; novo aceite. Em
 * 28/12 entraram comunidade e ranking ({@code docs/planos/ranking-perfil-elos.md}) e os dados do cardio; novo aceite.
 * Em 30/12 entram a página da consultoria (avaliação e antes e depois, {@code docs/planos/pagina-da-consultoria.md}), o YouTube
 * dos Posts e as outras agendas do Google, num aceite só.
 */
class AvisoDePrivacidadeDaIaTest {

    private static String aviso() {
        return texto("AVISO_PRIVACIDADE");
    }

    private static String texto(String documento) {
        return Termos.documentos("contato de teste").stream()
                .filter(d -> documento.equals(d.id()))
                .findFirst().orElseThrow().texto();
    }

    private static String emUmaLinha() {
        return aviso().replaceAll("\\s+", " ");
    }

    @Test
    void secaoCincoDizQueOConteudoDaImportacaoVaiAoProvedorDeIa() {
        assertThat(emUmaLinha())
                .contains("importação assistida", "Anthropic", "vai o arquivo inteiro", "O nome do arquivo não vai")
                .contains("Nada é usado para propaganda", "apagado em até 30 dias")
                .contains("o envio não depende do seu aceite");
    }

    @Test
    void secaoCincoDizTudoQueOAssistenteConsultaEOQueEDadoDeSaude() {
        assertThat(emUmaLinha())
                .contains("Seu nome, objetivo e observações", "presenças e faltas na agenda", "treinos feitos", "desafios, gamificação")
                .contains("nome de interessados", "Cobranças (valor, vencimento, situação, data do pagamento, nome do plano, tipo, competência e dias de atraso)",
                        "forma de pagamento, cartão e chaves")
                .contains("só depois que você aceita a versão atual deste aviso", "Respostas da anamnese", "exames e fotos de progresso")
                .contains("fora do Brasil (transferência internacional)");
    }

    @Test
    void secaoCincoDizOQueOAssistenteFazENaoFaz() {
        assertThat(emUmaLinha())
                .contains("Só a equipe aplica, e só em rascunho", "Não publica treino ou dieta", "não muda cobrança, acesso ou permissões")
                .contains("pode citar valores", "apagadas do aplicativo depois de 90 dias")
                .contains("retirar o consentimento para o uso dos seus dados de saúde pelo assistente");
    }

    @Test
    void avisoDizDoTreinandoAgoraDaReservaEDosPontosDeAtencao() {
        assertThat(emUmaLinha())
                .contains("Você pode desligar isso quando quiser, em Conta > Privacidade")
                .contains("A reserva é apagada 90 dias depois do horário", "Seu nome e contato ficam na lista de interessados do profissional")
                .contains("o aplicativo marca um ponto de atenção para a equipe")
                .contains("**Cuidados de saúde:** alergias e intolerâncias");
    }

    @Test
    void secaoCincoDizOQueVaiParaAGoogleAgenda() {
        assertThat(aviso().replaceAll("\\s+", " "))
                .contains("Google Agenda (opcional, só a equipe)", "os eventos pessoais dela", "os retornos de interessados")
                .contains("A plataforma não envia o nome do aluno ou do interessado", "uso limitado",
                        "não consulta os eventos pessoais nem a agenda \"Overtraining\" do Google, nem as outras agendas.",
                        "Ela não recebe a senha nem guarda o e-mail da conta do Google. Com 'Ver meus outros compromissos' ligada, o Google informa o endereço da agenda principal, que é o e-mail da conta; ele é usado só durante a consulta.",
                        "a ligação entre os itens dos dois lados, e, se a opção das outras agendas estiver ligada, a autorização de leitura e um código que identifica as agendas escolhidas, sem o nome nem os eventos delas.")
                .contains("Se você ligar 'Ver meus outros compromissos', quando essa opção estiver liberada para a sua consultoria, lemos a lista das suas agendas do Google e os eventos das agendas suas que você escolher, só para mostrá-los a você na Agenda. Não criamos, mudamos nem apagamos nada nelas. A equipe e os alunos não veem, e esses dados não vão para inteligência artificial, propaganda nem venda. Desligar a opção ou desconectar a conta apaga esses dados do Overtraining. O uso segue a Política de Dados do Usuário dos Serviços de API do Google, inclusive os requisitos de Uso Limitado.",
                        "salvo o que está no parágrafo seguinte a este. Quando for, ela passa a ler também a agenda \"Overtraining\".",
                        "revoga o acesso; o restante do que está na plataforma continua nela.")
                .doesNotContain("não são lidas", "somente ela")
                .contains("Avisos pelo WhatsApp (opcional)", "Esse histórico", "o que ainda não saiu é cancelado");
    }

    @Test
    void notaDoAdvogadoNaoVazaParaOTextoDoAluno() {
        assertThat(aviso()).doesNotContain("REVISAR COM ADVOGADO");
    }

    @Test
    void avisoDizDaComunidadeDoRankingEDoCardio() {
        assertThat(emUmaLinha())
                .contains("se informada, data de nascimento", "- **Comunidade:** apelido, foto de perfil",
                        "manter a comunidade, as conquistas e o ranking entre os alunos da consultoria",
                        "Outros alunos da mesma consultoria veem só o que está em **Comunidade e ranking**, abaixo, e, se você "
                                + "permitir, na avaliação e nas fotos da página pública.",
                        "entram automaticamente", "Peso, medidas, dieta e saúde não aparecem para os colegas")
                .contains("o seu voto em enquete", "quem também participa vê no placar o seu nome",
                        "o seu nome continua no que você publica ou comenta, nos votos em enquetes e no placar",
                        "o contrato que você ou o responsável assinou", "o texto pode ter CPF e endereço",
                        "apagados 5 anos depois do fim da contratação", "da assinatura ou da exclusão da conta, o que vier por último", "para definir quem assina o contrato",
                        "para a equipe ver o seu aniversário e para a mensagem de parabéns",
                        "CPF, endereço, sexo e redes sociais", "medidas e fotos da avaliação física",
                        "começa visível; o de menores e de quem não informou a data começa reservado",
                        "entram automaticamente, depois de ver o aviso no aplicativo: quem participa vê", "nem vídeo de campeonato", "**Cobranças e contrato:**", "os dados do responsável financeiro",
                        "cuidar das cobranças e dos lembretes delas, preparar e assinar o contrato")
                .contains("os dados do cardio que você informar, como batimento médio, calorias e esforço",
                        "o cardio que você registrar (data, tipo, tempo, distância e ajustes do aparelho)",
                        "tempo e distância do cardio, ficam sem o que identifica você; batimento, calorias e esforço do cardio são apagados")
                .doesNotContain("Nenhum outro aluno vê os seus dados");
    }

    @Test
    void avisoDizDaAvaliacaoEDoAntesEDepoisNaPaginaDaConsultoria() {
        assertThat(emUmaLinha())
                .contains("Se quiser, você pode avaliar a sua consultoria com 1 a 5 estrelas e um texto. Se permitir que apareça, a nota entra na média da página pública e o texto pode ser mostrado caso a consultoria o escolha.",
                        "Você decide como aparecer: nome e inicial do sobrenome, só as iniciais ou anônimo. Anônimo vale para o público: a consultoria ainda pode saber que a avaliação é sua ao exportar os seus dados.",
                        "Você pode mudar ou retirar quando quiser, e ela sai da página na hora.",
                        "Só com a sua autorização, separada das demais, a consultoria pode mostrar na página pública imagens feitas com duas fotos suas e o intervalo entre elas, sem nome, data, peso ou medidas.",
                        "Você escolhe se o rosto pode aparecer. Ao retirar a autorização, as imagens são apagadas na hora. Quem já viu ou salvou uma imagem pode continuar com a cópia. Disponível apenas para maiores de 18 anos.",
                        "Só quem tem 18 anos ou mais pode autorizar as fotos; usamos a data de nascimento do cadastro para conferir.",
                        "Se o seu acesso ao aplicativo for desativado, a avaliação e as fotos que você autorizou continuam na página pública até você retirar. Enviamos ao seu e-mail de acesso um link para retirar uma ou as duas sem entrar no aplicativo. Ele vale por 7 dias, e você pode pedir outro na própria página pública da consultoria, em 'Retirar minha avaliação ou fotos'.");
    }

    @Test
    void textosDoYoutubeEDaPaginaPublicaEntramNoMesmoAceite() {
        assertThat(emUmaLinha())
                .contains("Nosso servidor faz a busca com termos fixos, uma vez por dia, sem enviar dado seu nem dos seus alunos.",
                        "o que guardamos é apagado em até 7 dias",
                        "http://www.google.com/policies/privacy",
                        "vai ao provedor de IA para ser lido e não fica guardado no Overtraining. De uma notícia, o provedor recebe o endereço, sem os parâmetros, para buscá-la.",
                        "**Seus posts.** Em \"Ensinar com os seus posts\", as legendas e os prints que você envia vão ao provedor de IA para serem lidos e não ficam guardados no Overtraining. Guardamos só o que você confirmar em \"Usar nos meus posts\".");
        assertThat(texto("TERMO_USO").replaceAll("\\s+", " "))
                .contains("Publicar apenas o que o aluno autorizou, manter verdadeiras as informações da página, não criar avaliações em nome de alunos fictícios e não pôr contato ou documento nos textos.",
                        "Ao usar essa seção, você concorda com os Termos de Serviço do YouTube: https://www.youtube.com/t/terms");
    }

    @Test
    void aVersaoDosTermosSubiuComOTextoAprovadoEm30De12() {
        assertThat(Termos.VERSAO).isEqualTo("2026-12-30");
    }
}
