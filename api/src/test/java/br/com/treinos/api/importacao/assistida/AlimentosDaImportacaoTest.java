package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.biblioteca.BibliotecaService;
import br.com.treinos.api.biblioteca.CatalogoAlimento;
import br.com.treinos.api.biblioteca.CatalogoAlimentoRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.assistida.ia.ContextoIa;
import br.com.treinos.api.importacao.assistida.ia.InterpretadorPorRegras;
import br.com.treinos.api.importacao.assistida.ia.ResultadoInterpretacao;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** A importação liga à biblioteca os alimentos que existem nela (relato do Saraiva, 03/12): leitura e confirmação. */
class AlimentosDaImportacaoTest {

    private final AlimentoRepository alimentos = mock(AlimentoRepository.class);
    private final CatalogoAlimentoRepository catalogo = mock(CatalogoAlimentoRepository.class);
    private final InterpretadorPorRegras regras = new InterpretadorPorRegras(null, alimentos, catalogo);

    private final Alimento whey = alimento("Whey Protein", "30", "124", Alimento.Tipo.SUPLEMENTO);
    private final Alimento aveia = alimento("Aveia em flocos", "100", "394", Alimento.Tipo.ALIMENTO);
    private final Alimento iogurteDesnatado = alimento("Iogurte, natural, desnatado", "100", "41.49", Alimento.Tipo.ALIMENTO);
    private final Alimento iogurte = alimento("Iogurte, natural", "100", "51.49", Alimento.Tipo.ALIMENTO);
    private final Alimento minas = alimento("Queijo, minas, frescal", "100", "264", Alimento.Tipo.ALIMENTO);
    private final Alimento leite = alimento("Leite", "100", "61", Alimento.Tipo.ALIMENTO);
    private final CatalogoAlimento ricota = doCatalogo("Queijo, ricota");

    @AfterEach
    void limpar() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void ligaONomeIgualDepoisDeNormalizarESugereOResto() {
        when(alimentos.buscarAtivos("%")).thenReturn(List.of(aveia, iogurte, iogurteDesnatado, minas, leite));
        when(alimentos.buscarAtivosDoTipo("%", Alimento.Tipo.SUPLEMENTO)).thenReturn(List.of(whey));
        List<CatalogoAlimento> doTaco = List.of(doCatalogo("Queijo, minas, frescal"), ricota,
                doCatalogo("Iogurte, sabor morango"));
        when(catalogo.findAll()).thenReturn(doTaco);

        ResultadoInterpretacao r = ler("""
                Café da Manhã
                40g Ricota
                20g Whey Protein (pó)
                170g Iogurte zero lactose (ou pense zero)
                50g Aveia em flocos
                10g Whey
                30g Xyzqk Wplm
                200ml Leite (desnatado)
                """);

        List<ConteudoDieta.Item> itens = r.grupos().getFirst().dieta().refeicoes().getFirst().opcoes().getFirst().itens();
        // Nome inteiro igual depois de normalizar ("em", vírgula, ordem): liga sozinho, com o nome da biblioteca.
        assertThat(itens.get(3).alimentoId()).isEqualTo(aveia.getId());
        assertThat(itens.get(3).nome()).isEqualTo("Aveia em flocos");
        assertThat(itens.get(3).manual()).isFalse();
        // O parêntese pode mudar o alimento: não liga sozinho.
        assertThat(itens.get(1).alimentoId()).isNull();
        assertThat(itens.get(6).alimentoId()).as("Leite (desnatado) não vira o Leite genérico").isNull();
        assertThat(itens.get(0).alimentoId()).isNull();
        assertThat(itens.get(0).manual()).isTrue();
        assertThat(itens.get(4).alimentoId()).as("\"whey\" sozinho continua dúvida").isNull();

        Map<String, ResultadoInterpretacao.PropostaDuvida> porTermo = new java.util.HashMap<>();
        r.duvidas().forEach(d -> porTermo.put(d.termoOriginal(), d));
        assertThat(porTermo).containsOnlyKeys("Ricota", "Whey Protein (pó)", "Iogurte zero lactose (ou pense zero)",
                "Whey", "Xyzqk Wplm", "Leite (desnatado)");
        // Só o nome sem o parêntese bate: esse alimento é a única sugestão ("Usar" ou "Aceitar todas" num toque).
        assertThat(porTermo.get("Whey Protein (pó)").sugestoes())
                .extracting(ResultadoInterpretacao.PropostaSugestao::referenciaId).containsExactly(whey.getId());
        assertThat(porTermo.get("Leite (desnatado)").sugestoes())
                .extracting(ResultadoInterpretacao.PropostaSugestao::referenciaId).containsExactly(leite.getId());

        // Ricota não está na biblioteca: a sugestão vem do catálogo, só a que tem todas as palavras.
        assertThat(porTermo.get("Ricota").sugestoes()).extracting(ResultadoInterpretacao.PropostaSugestao::termo,
                ResultadoInterpretacao.PropostaSugestao::referenciaId).containsExactly(
                org.assertj.core.groups.Tuple.tuple("Queijo, ricota", ricota.getId()));
        // Iogurte: os iogurtes da biblioteca, sem o "(ou pense zero)" puxar outra coisa e sem ir ao catálogo.
        assertThat(porTermo.get("Iogurte zero lactose (ou pense zero)").sugestoes())
                .extracting(ResultadoInterpretacao.PropostaSugestao::termo)
                .containsExactlyInAnyOrder("Iogurte, natural", "Iogurte, natural, desnatado");
        assertThat(porTermo.get("Whey").sugestoes()).extracting(ResultadoInterpretacao.PropostaSugestao::referenciaId)
                .containsExactly(whey.getId());
        assertThat(porTermo.get("Xyzqk Wplm").sugestoes()).isEmpty();
    }

    @Test
    void nomeIgualAoDeUmItemDoCatalogoViraASugestaoUnica() {
        when(alimentos.buscarAtivos("%")).thenReturn(List.of());
        // Os mocks do catálogo nascem antes do when(): criá-los dentro do thenReturn deixa o stub inacabado.
        CatalogoAlimento comSal = doCatalogo("Arroz, integral, cozido, com sal");
        CatalogoAlimento cozido = doCatalogo("Arroz, integral, cozido");
        CatalogoAlimento cru = doCatalogo("Arroz, integral, cru");
        when(catalogo.findAll()).thenReturn(List.of(comSal, cozido, cru));

        ResultadoInterpretacao r = ler("""
                Almoço
                150g Arroz integral cozido
                100g Arroz integral
                """);

        Map<String, ResultadoInterpretacao.PropostaDuvida> porTermo = new java.util.HashMap<>();
        r.duvidas().forEach(d -> porTermo.put(d.termoOriginal(), d));
        // O nome inteiro bate com um só item: é a única sugestão (entra no "Aceitar todas as sugestões").
        assertThat(porTermo.get("Arroz integral cozido").sugestoes())
                .extracting(ResultadoInterpretacao.PropostaSugestao::referenciaId).containsExactly(cozido.getId());
        // Sem nome igual, continuam os que têm todas as palavras: a escolha é do treinador.
        assertThat(porTermo.get("Arroz integral").sugestoes()).hasSize(3);
    }

    @Test
    void apelidoDaConsultoriaLigaAoAlimentoDoApelido() {
        when(alimentos.buscarAtivos("%")).thenReturn(List.of(iogurteDesnatado));
        ContextoIa contexto = new ContextoIa("dieta.txt", "TXT", List.of(), "", List.of(),
                Map.of("iogurte pense zero", "Iogurte, natural, desnatado"));
        ResultadoInterpretacao r = regras.interpretar(contexto,
                List.of(new BlocoTexto("Geral", "Lanche\n170g Iogurte Pense Zero\n", "dieta.txt", 1)));

        assertThat(r.duvidas()).isEmpty();
        assertThat(r.grupos().getFirst().dieta().refeicoes().getFirst().opcoes().getFirst().itens().getFirst()
                .alimentoId()).isEqualTo(iogurteDesnatado.getId());
    }

    @Test
    void confirmacaoPoeValoresCopiaDoCatalogoEDesligaIdDeFora() {
        comPermissoes("BIBLIOTECA_ALTERAR");
        BibliotecaService biblioteca = mock(BibliotecaService.class);
        Alimento ricotaNaBiblioteca = alimento("Queijo, ricota", "100", "139.73", Alimento.Tipo.ALIMENTO);
        UUID deFora = UUID.randomUUID();
        when(alimentos.findAllById(any())).thenReturn(List.of(whey));
        when(biblioteca.alimentoDoCatalogo(ricota.getId())).thenReturn(ricotaNaBiblioteca);

        ConteudoDieta gravada = confirmacao(biblioteca).comAlimentosDaBiblioteca(dieta(
                item(whey.getId(), "Whey Protein", "20"),
                item(ricota.getId(), "Queijo, ricota", "40"),
                item(deFora, "Algo de outra consultoria", "10"),
                item(null, "Digitado", "5")));

        List<ConteudoDieta.Item> itens = gravada.refeicoes().getFirst().opcoes().getFirst().itens();
        assertThat(itens.get(0).manual()).isFalse();
        assertThat(itens.get(0).kcal()).isEqualByComparingTo("82.667");
        assertThat(itens.get(1).alimentoId()).isEqualTo(ricotaNaBiblioteca.getId());
        assertThat(itens.get(1).manual()).isFalse();
        assertThat(itens.get(1).kcal()).isEqualByComparingTo("55.892");
        assertThat(itens.get(2).alimentoId()).isNull();
        assertThat(itens.get(2).manual()).isTrue();
        assertThat(itens.get(2).nome()).isEqualTo("Algo de outra consultoria");
        assertThat(itens.get(3).alimentoId()).isNull();
    }

    @Test
    void semBibliotecaAlterarOItemDoCatalogoNaoViraAlimentoNovo() {
        comPermissoes("DIETA_ALTERAR");
        BibliotecaService biblioteca = mock(BibliotecaService.class);
        when(alimentos.findAllById(any())).thenReturn(List.of());

        ConteudoDieta gravada = confirmacao(biblioteca).comAlimentosDaBiblioteca(
                dieta(item(ricota.getId(), "Queijo, ricota", "40")));

        ConteudoDieta.Item it = gravada.refeicoes().getFirst().opcoes().getFirst().itens().getFirst();
        assertThat(it.alimentoId()).isNull();
        assertThat(it.manual()).isTrue();
        verify(biblioteca, never()).alimentoDoCatalogo(any());
    }

    // ------------------------------------------------------------------------------------------------ ajudantes

    private ResultadoInterpretacao ler(String texto) {
        ContextoIa contexto = new ContextoIa("dieta.txt", "TXT", List.of(), texto, List.of(), Map.of());
        return regras.interpretar(contexto, List.of(new BlocoTexto("Geral", texto, "dieta.txt", 1)));
    }

    private ConfirmacaoDaImportacaoAssistida confirmacao(BibliotecaService biblioteca) {
        return new ConfirmacaoDaImportacaoAssistida(null, null, null, null, null, null, null, null, null, null, null,
                null, null, mock(PlatformTransactionManager.class), alimentos, biblioteca, null);
    }

    private static Alimento alimento(String nome, String base, String kcal, Alimento.Tipo tipo) {
        Alimento a = new Alimento(Alimento.Valores.deAlimento(nome, new BigDecimal(base), "g", new BigDecimal(kcal),
                null, null, null, null, null, null, null, null, null), Exercicio.Origem.MANUAL, tipo);
        ReflectionTestUtils.setField(a, "id", UUID.randomUUID());
        return a;
    }

    private static CatalogoAlimento doCatalogo(String nome) {
        CatalogoAlimento c = mock(CatalogoAlimento.class);
        UUID id = UUID.randomUUID();
        when(c.getId()).thenReturn(id);
        when(c.getNome()).thenReturn(nome);
        return c;
    }

    private static ConteudoDieta.Item item(UUID alimentoId, String nome, String gramas) {
        return new ConteudoDieta.Item(UUID.randomUUID(), alimentoId, nome, new BigDecimal(gramas), "g", null, null,
                null, null, true);
    }

    private static ConteudoDieta dieta(ConteudoDieta.Item... itens) {
        return new ConteudoDieta("Dieta Importada", null, "IA", List.of(new ConteudoDieta.Refeicao(UUID.randomUUID(),
                "Café", null, null, List.of(new ConteudoDieta.Opcao(UUID.randomUUID(), "A", List.of(itens))))),
                List.of(), null, List.of());
    }

    private static void comPermissoes(String... codigos) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("u", null,
                Arrays.stream(codigos).map(c -> new SimpleGrantedAuthority("PERM_" + c)).toList()));
    }
}
