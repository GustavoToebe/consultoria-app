package br.com.treinos.api.termos;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Seção 5 do aviso de privacidade (28/11): a importação assistida envia o texto lido e, no arquivo escaneado ou imagem,
 * o arquivo inteiro ao provedor de IA, sem o nome do arquivo. Decisão do Gustavo (D11 de liberacao-01-12.md): o texto
 * foi corrigido SEM subir {@link Termos#VERSAO}; a versão sobe com a revisão do advogado (e este teste muda junto).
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
    void notaDoAdvogadoNaoVazaParaOTextoDoAluno() {
        assertThat(aviso()).doesNotContain("REVISAR COM ADVOGADO");
    }

    @Test
    void aVersaoDosTermosNaoSubiuComACorrecaoDaSecaoCinco() {
        assertThat(Termos.VERSAO).isEqualTo("2026-10-26");
    }
}
