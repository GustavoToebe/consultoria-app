package br.com.treinos.api.importacao.assistida.ia;

import br.com.treinos.api.importacao.assistida.BlocoTexto;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

/** Documento com a assinatura do formato conhecido: lido pelo leitor fixo, sem IA, com ela ligada e a chave posta. */
class RoteadorInterpretadorIaFormatoConhecidoTest {

    @Test
    void comAAssinaturaNaoChamaAIaEFicaLidoPorFormatoConhecido() throws Exception {
        InterpretadorGemini gemini = mock(InterpretadorGemini.class);
        InterpretadorClaude claude = mock(InterpretadorClaude.class);
        ConfiguracaoIaImportacao c = new ConfiguracaoIaImportacao();
        c.setProvedor("claude");
        c.setClaudeApiKey("chave-ficticia-claude");
        c.setEnviarDadosAoProvedor(true);
        CreditosDaLeitura creditos = mock(CreditosDaLeitura.class);
        RoteadorInterpretadorIa roteador = new RoteadorInterpretadorIa(c, gemini, claude, new InterpretadorPorRegras(), creditos);
        String texto = LeitorDeFormatoConhecidoTest.recurso("treino.txt");
        ContextoIa contexto = new ContextoIa("treino.pdf", "PDF", List.of(new BlocoTexto("Página 1", texto, "treino.pdf", 1)),
                texto, List.of(), Map.of());

        RoteadorInterpretadorIa.ExecucaoInterpretacao exec = roteador.interpretarComModo(contexto);

        verifyNoInteractions(gemini, claude, creditos); // sem IA não se cobra
        assertThat(exec.modoEfetivo()).isEqualTo("REGRAS");
        assertThat(exec.fallbackParaRegras()).isFalse();
        assertThat(exec.motivoFallback()).isEqualTo(LeitorDeFormatoConhecido.MOTIVO).isEqualTo("FORMATO_CONHECIDO");
        assertThat(exec.resultado().grupos().getFirst().treino().sessoes()).hasSize(2);
    }
}
