package br.com.treinos.api.termos;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Seção 5 do aviso de privacidade (28/11): a importação assistida envia o texto lido e, no arquivo escaneado ou imagem,
 * o arquivo inteiro ao provedor de IA, sem o nome do arquivo. Em 22/12 o assistente passou a propor ações sensíveis e, por
 * decisão do Gustavo, {@link Termos#VERSAO} subiu (todos aceitam de novo). Em 23/12 o assistente passou a ler cobranças, anamnese,
 * exames e fotos, e o aviso ganhou o parágrafo da Google Agenda: novo aceite.
 */
class AvisoDePrivacidadeDaIaTest {

    private static String aviso() {
        return Termos.documentos("contato de teste").stream()
                .filter(d -> "AVISO_PRIVACIDADE".equals(d.id()))
                .findFirst().orElseThrow().texto();
    }

    @Test
    void secaoCincoDizQueOConteudoDaImportacaoVaiAoProvedorDeIa() {
        assertThat(aviso())
                .contains("Importação assistida por inteligência artificial")
                .contains("Anthropic")
                .contains("o próprio arquivo inteiro")
                .contains("O nome do arquivo não é enviado")
                .contains("não para propaganda");
    }

    @Test
    void secaoCincoDizOQueOAssistenteEnviaAoProvedorDeIa() {
        assertThat(aviso())
                .contains("Assistente por inteligência artificial")
                .contains("o objetivo e as observações")
                .contains("apagadas depois de 90 dias");
    }

    @Test
    void secaoCincoDizQueOAssistenteSoConsulta() {
        // Reforma de 23/12: o assistente perdeu as ações e as escritas; o aviso diz o que ele não faz.
        assertThat(aviso().replaceAll("\\s+", " "))
                .contains("O que o assistente não faz", "não grava nem publica", "não muda cobrança, acesso ou permissões")
                .contains("pode citar valores")
                .doesNotContain("duas confirmações");
    }

    @Test
    void secaoCincoDizTudoQueOAssistenteConsultaEOQueEDadoDeSaude() {
        assertThat(aviso().replaceAll("\\s+", " "))
                .contains("a presença e as faltas", "os treinos feitos", "as atualizações pendentes", "os desafios", "a gamificação")
                .contains("o nome de interessados", "as cobranças (valor, vencimento, situação, data do pagamento, nome do plano, tipo, competência e dias de atraso)",
                        "nem a forma de pagamento, cartão ou chaves")
                .contains("já aceitou a versão atual deste aviso", "respostas da anamnese", "arquivos de exames", "as fotos de progresso")
                .contains("São dados de saúde", "transferência internacional")
                // o que deixou de ser verdade quando ele passou a ler as cobranças
                .doesNotContain("o sistema não envia ao provedor o valor");
    }

    @Test
    void secaoCincoDizOQueVaiParaAGoogleAgenda() {
        assertThat(aviso().replaceAll("\\s+", " "))
                .contains("Google Agenda (opcional, só a equipe)", "os próprios eventos pessoais", "os retornos de interessados")
                .contains("Não vão o título escrito no evento, o nome do aluno ou do interessado", "uso limitado");
    }

    @Test
    void notaDoAdvogadoNaoVazaParaOTextoDoAluno() {
        assertThat(aviso()).doesNotContain("REVISAR COM ADVOGADO");
    }

    @Test
    void aVersaoDosTermosSubiuComAsLeiturasDoAssistente() {
        assertThat(Termos.VERSAO).isEqualTo("2026-12-23");
    }
}
