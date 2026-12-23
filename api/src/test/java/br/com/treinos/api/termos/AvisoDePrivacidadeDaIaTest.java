package br.com.treinos.api.termos;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Seção 5 do aviso de privacidade (28/11): a importação assistida envia o texto lido e, no arquivo escaneado ou imagem,
 * o arquivo inteiro ao provedor de IA, sem o nome do arquivo. Em 22/12 o assistente passou a propor ações sensíveis e, por
 * decisão do Gustavo, {@link Termos#VERSAO} subiu (todos aceitam de novo). Em 23/12 subiu outra vez com o Google Agenda.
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
    void secaoCincoDizQueAcaoSensivelSoSaiComConfirmacao() {
        assertThat(aviso())
                .contains("Ações do assistente sobre cobrança, exclusão e acesso")
                .contains("duas confirmações")
                .contains("pode citar valores");
    }

    @Test
    void notaDoAdvogadoNaoVazaParaOTextoDoAluno() {
        assertThat(aviso()).doesNotContain("REVISAR COM ADVOGADO");
    }

    @Test
    void secaoCincoDizOQueVaiAoGoogleAgenda() {
        assertThat(aviso())
                .contains("Google Agenda (opcional, só a equipe)")
                .contains("Não vão o nome do aluno")
                .contains("só de ida");
    }

    @Test
    void aVersaoDosTermosSubiuComOGoogleAgenda() {
        assertThat(Termos.VERSAO).isEqualTo("2026-12-23");
    }
}
