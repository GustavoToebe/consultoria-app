package br.com.treinos.api.posts;

import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.posts.DocumentoDoPost.Fundo;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.posts.DocumentoDoPost.TipoDePagina;
import br.com.treinos.api.posts.PostDtos.Alerta;
import br.com.treinos.api.posts.PostDtos.TipoDeAlerta;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** O que conta como número a conferir e o que é só a contagem ou a numeração da própria lista. */
class RevisaoDoPostTest {

    private static Pagina pagina(TipoDePagina tipo, String titulo, String... itens) {
        return new Pagina(tipo, titulo, "", List.of(itens), List.of(), "", Fundo.LISO, null, null, null, null, null);
    }

    private static List<String> numeros(String titulo) {
        DocumentoDoPost d = new DocumentoDoPost(null, FormatoDaArte.FEED, FonteDaArte.PADRAO, null, false, null, null, null,
                List.of(pagina(TipoDePagina.CAPA, titulo), pagina(TipoDePagina.LISTA, "Lista", "a", "b", "c")));
        return RevisaoDoPost.alertas(d, null, Set.of()).stream().filter(a -> a.tipo() == TipoDeAlerta.NUMERO).map(Alerta::trecho)
                .toList();
    }

    @Test
    void contagemENumeracaoDaListaNaoContam() {
        assertThat(numeros("3 erros comuns")).isEmpty();
        assertThat(numeros("Os 3 erros")).isEmpty();
        assertThat(numeros("1. Chegue cedo")).isEmpty();
        assertThat(numeros("Erro 2: pressa")).isEmpty();
    }

    @Test
    void oRestoConta() {
        assertThat(numeros("3 horas de treino")).containsExactly("3");
        assertThat(numeros("3x na semana")).containsExactly("3");
        assertThat(numeros("5 erros comuns")).containsExactly("5");
        assertThat(numeros("3 em cada grupo")).containsExactly("3");
        assertThat(numeros("Perca 3,5 kg")).containsExactly("3,5");
        assertThat(numeros("70 % desistem")).containsExactly("70 %");
    }

    @Test
    void soContaOQueUmaListaDePostConta() {
        for (String titulo : List.of("3 cápsulas de creatina", "3 estudos comprovam", "3 porções de fruta", "3 refeições",
                "3 scoops", "3 ovos no café")) {
            assertThat(numeros(titulo)).as(titulo).containsExactly("3");
            DocumentoDoPost d = new DocumentoDoPost(null, FormatoDaArte.FEED, FonteDaArte.PADRAO, null, false, null, null, null,
                    List.of(pagina(TipoDePagina.CAPA, titulo), pagina(TipoDePagina.LISTA, "Lista", "a", "b", "c")));
            assertThat(RevisaoDoPost.alertas(d, null, Set.of(titulo))).filteredOn(a -> a.tipo() == TipoDeAlerta.NUMERO)
                    .as(titulo).allMatch(Alerta::bloqueia);
        }
        for (String titulo : List.of("3 erros", "3 dicas", "3 mitos", "3 motivos", "3 sinais", "3 passos", "3 hábitos", "3 itens")) {
            assertThat(numeros(titulo)).as(titulo).isEmpty();
        }
    }

    @Test
    void saudeEDestacadaSemBloquear() {
        DocumentoDoPost d = new DocumentoDoPost(null, FormatoDaArte.FEED, FonteDaArte.PADRAO, null, false, null, null, null,
                List.of(pagina(TipoDePagina.CAPA, "Previne LESÕES")));
        assertThat(RevisaoDoPost.alertas(d, "Sem promessa.", Set.of())).extracting(Alerta::trecho).containsExactly("Previne", "LESÕES");
    }
}
