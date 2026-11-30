package br.com.treinos.api.mobilidade;

import br.com.treinos.api.planos.ResultadoValidacao;
import br.com.treinos.api.receitas.ConteudoMobilidade;
import br.com.treinos.api.receitas.ConteudoMobilidade.Item;
import br.com.treinos.api.receitas.ConteudoMobilidade.Secao;
import br.com.treinos.api.web.VideoUrls;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Observação do item de mobilidade (30/11): opcional, até 300 caracteres depois do strip, vazio = nulo. Dados fictícios. */
class ValidadorMobilidadeTest {

    private final ValidadorMobilidade validador = new ValidadorMobilidade(new VideoUrls(List.of("youtube.com", "youtu.be")));

    private static ConteudoMobilidade com(Item item) {
        return new ConteudoMobilidade(null, List.of(new Secao(UUID.randomUUID(), "Aquecimento", List.of(item))));
    }

    private static Item item(String observacao) {
        return new Item(UUID.randomUUID(), "Gato-vaca", "2 x 10", null, observacao);
    }

    @Test
    void observacaoEmBrancoViraNulaEAparadaGuardaSoOTexto() {
        assertThat(item(null).observacao()).isNull();
        assertThat(item("   ").observacao()).isNull();
        assertThat(item("  Respire fundo.  ").observacao()).isEqualTo("Respire fundo.");
    }

    @Test
    void observacaoAte300PublicaEAcimaRecusaSemRepetirOTexto() {
        // 300 depois do strip passa, mesmo com espaços em volta.
        ResultadoValidacao ok = validador.validar(com(item("  " + "a".repeat(300) + "  ")), null, null);
        assertThat(ok.erros()).isEmpty();

        String longa = "Texto fictício " + "b".repeat(300);
        ResultadoValidacao ruim = validador.validar(com(item(longa)), null, null);
        assertThat(ruim.erros()).hasSize(1);
        assertThat(ruim.erros().getFirst().caminho()).isEqualTo("secoes[0].itens[0].observacao");
        assertThat(ruim.erros().getFirst().mensagem()).doesNotContain("fictício").doesNotContain("bbb");
    }

    @Test
    void itemSemObservacaoContinuaValido() {
        assertThat(validador.validar(com(item(null)), null, null).erros()).isEmpty();
    }

    @Test
    void reconstruirOItemLevaAObservacao() {
        ConteudoMobilidade c = com(item("Sem dor."));
        assertThat(c.comUidsNovos().secoes().getFirst().itens().getFirst().observacao()).isEqualTo("Sem dor.");
        assertThat(c.comVideos(v -> v).secoes().getFirst().itens().getFirst().observacao()).isEqualTo("Sem dor.");
    }
}
