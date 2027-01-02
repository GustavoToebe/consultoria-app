package br.com.treinos.api.profissionais;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class EnderecoDoPerfilTest {

    @Test
    void normalizaCaixaAcentoEPontas() {
        assertThat(EnderecoDoPerfil.normalizar("  João-Fictício ")).isEqualTo("joao-ficticio");
        assertThat(EnderecoDoPerfil.normalizar(null)).isEmpty();
    }

    @Test
    void recusaForaDoFormato() {
        assertThat(new String[] {"", "ab", "a".repeat(41), "-nome", "nome-", "no--me", "no me", "nome_ficticio", "nome/x", "nome.x",
                "<script>", "nomé"}).allSatisfy(n -> assertThat(EnderecoDoPerfil.erro(n)).as(n).isNotNull());
        assertThat(new String[] {"abc", "a".repeat(40), "bruno-ficticio", "treino-2"})
                .allSatisfy(n -> assertThat(EnderecoDoPerfil.erro(n)).as(n).isNull());
    }

    @Test
    void recusaReservadoMesmoComHifen() {
        assertThat(new String[] {"admin", "ad-min", "suporte", "suporte-ficticio", "overtraining", "over-training-br", "oficial",
                "treinador", "profissionais", "entrar", "ajuda"})
                .allSatisfy(n -> assertThat(EnderecoDoPerfil.erro(n)).as(n).isEqualTo(EnderecoDoPerfil.INDISPONIVEL));
    }

    @Test
    void hifenNaoFazOutroEndereco() {
        assertThat(EnderecoDoPerfil.chave("bruno-ficticio")).isEqualTo(EnderecoDoPerfil.chave("brunoficticio"));
    }
}
