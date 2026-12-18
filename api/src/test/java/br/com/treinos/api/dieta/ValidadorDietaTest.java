package br.com.treinos.api.dieta;

import br.com.treinos.api.dieta.ConteudoDieta.Item;
import br.com.treinos.api.dieta.ConteudoDieta.Opcao;
import br.com.treinos.api.dieta.ConteudoDieta.Refeicao;
import br.com.treinos.api.planos.ResultadoValidacao;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Modo de preparo da refeição (28/10): opcional, até 2000 caracteres, com as quebras de linha preservadas; as cópias do
 * conteúdo (uids novos, troca de itens, sem ergogênicos) e o JSON levam o campo junto. Sem Docker.
 */
class ValidadorDietaTest {

    private final ValidadorDieta validador = new ValidadorDieta();

    private static Item item() {
        return new Item(UUID.randomUUID(), null, "Arroz fictício", new BigDecimal("100"), "g", new BigDecimal("130"),
                BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, true);
    }

    private static Refeicao refeicao(String modoDePreparo) {
        return new Refeicao(UUID.randomUUID(), "Almoço", "12:00", null,
                List.of(new Opcao(UUID.randomUUID(), "A", List.of(item()))), modoDePreparo);
    }

    private static ConteudoDieta dieta(Refeicao r) {
        return new ConteudoDieta(null, null, null, List.of(r), List.of(), null, List.of());
    }

    private static List<String> caminhosDosErros(ResultadoValidacao r) {
        return r.erros().stream().map(ResultadoValidacao.Problema::caminho).toList();
    }

    @Test
    void modoDePreparoEOpcionalEAte2000Caracteres() {
        assertThat(validador.validar(dieta(refeicao(null)), null, null).erros()).isEmpty();
        assertThat(validador.validar(dieta(refeicao("")), null, null).erros()).isEmpty();
        assertThat(validador.validar(dieta(refeicao("x".repeat(2000))), null, null).erros()).isEmpty();

        ResultadoValidacao longo = validador.validar(dieta(refeicao("x".repeat(2001))), null, null);
        assertThat(caminhosDosErros(longo)).containsExactly("refeicoes[0].modoDePreparo");
        // A mensagem nunca repete o texto do treinador.
        assertThat(longo.erros().getFirst().mensagem()).isEqualTo("Modo de preparo com até 2000 caracteres.")
                .doesNotContain("xxx");
    }

    @Test
    void copiasDoConteudoLevamOModoDePreparoComAsQuebrasDeLinha() {
        String receita = "Cozinhe o arroz.\nMisture o frango.\n\nSirva quente.";
        ConteudoDieta original = dieta(refeicao(receita));

        ConteudoDieta comUidsNovos = original.comUidsNovos();
        assertThat(comUidsNovos.refeicoes().getFirst().uid()).isNotEqualTo(original.refeicoes().getFirst().uid());
        assertThat(comUidsNovos.refeicoes().getFirst().modoDePreparo()).isEqualTo(receita);

        assertThat(original.comItens(i -> i.comDadosDaBiblioteca(BigDecimal.ONE, BigDecimal.ONE, null, null)).refeicoes().getFirst()
                .modoDePreparo()).isEqualTo(receita);
        assertThat(original.semErgogenicos().refeicoes().getFirst().modoDePreparo()).isEqualTo(receita);
    }

    @Test
    void jsonGuardaEDevolveOModoDePreparoESemEleFicaNulo() {
        JsonMapper json = JsonMapper.builder().build();
        String receita = "Linha 1\nLinha 2";
        String texto = json.writeValueAsString(dieta(refeicao(receita)));
        assertThat(texto).contains("\"modoDePreparo\":\"Linha 1\\nLinha 2\"");
        assertThat(json.readValue(texto, ConteudoDieta.class).refeicoes().getFirst().modoDePreparo()).isEqualTo(receita);

        String semCampo = "{\"refeicoes\":[{\"nome\":\"Almoço\",\"opcoes\":[]}]}";
        assertThat(json.readValue(semCampo, ConteudoDieta.class).refeicoes().getFirst().modoDePreparo()).isNull();
    }

    @Test
    void dataDeInicioSegueAFaixaDePlanejamento() {
        LocalDate hoje = LocalDate.of(2026, 11, 3);
        Function<String, ResultadoValidacao> com = data -> validador.validar(
                new ConteudoDieta(null, data, null, List.of(refeicao(null)), List.of(), null, List.of()), null, null, hoje);

        for (String ok : new String[] {null, "", "2000-01-01", "2026-11-03", "2031-12-31"}) {
            assertThat(com.apply(ok).erros()).as("data %s", ok).isEmpty();
        }
        for (String fora : new String[] {"1999-12-31", "2032-01-01", "0260-05-01", "2026-02-31", "amanhã"}) {
            ResultadoValidacao r = com.apply(fora);
            assertThat(caminhosDosErros(r)).as("data %s", fora).containsExactly("dataInicio");
            // A mensagem nomeia o campo e a faixa e nunca repete o valor recebido.
            assertThat(r.erros().getFirst().mensagem()).startsWith("Data de início da dieta:").doesNotContain(fora);
        }
        assertThat(com.apply("2032-01-01").erros().getFirst().mensagem())
                .isEqualTo("Data de início da dieta: use uma data entre 01/01/2000 e 31/12/2031");
    }

    // ---------------------------------------------------------------- variações por dia da semana

    private static final String ROTULO_SIGILOSO = "Rótulo-fictício-sigiloso";

    private static ConteudoDieta.Variacao variacao(String rotulo, List<Integer> dias, Refeicao... refeicoes) {
        return new ConteudoDieta.Variacao(UUID.randomUUID(), rotulo, dias, List.of(refeicoes));
    }

    private static ConteudoDieta comVariacoes(ConteudoDieta.Variacao... variacoes) {
        return new ConteudoDieta(null, null, null, List.of(), List.of(), null, List.of(), null, null,
                List.of(variacoes));
    }

    private static ConteudoDieta comVariacoesEAguaEErgogenico(ConteudoDieta.Variacao... variacoes) {
        ConteudoDieta.Ergogenico e = new ConteudoDieta.Ergogenico(UUID.randomUUID(), "Item fictício", null, null, null,
                null, null, null);
        return new ConteudoDieta("Objetivo fictício", "2026-11-02", "Profissional fictício", List.of(), List.of(),
                "Obs fictícia", List.of(), List.of(e), new BigDecimal("2.5"), List.of(variacoes));
    }

    private static List<String> mensagensDosErros(ResultadoValidacao r) {
        return r.erros().stream().map(ResultadoValidacao.Problema::mensagem).toList();
    }

    @Test
    void duasVariacoesQueCobremOsSeteDiasPublicamSemErroNemAviso() {
        ConteudoDieta c = comVariacoes(variacao("Carbo alto", List.of(1, 3, 5, 7), refeicao(null)),
                variacao("Carbo zero", List.of(2, 4, 6), refeicao(null)));
        ResultadoValidacao r = validador.validar(c, null, null);
        assertThat(r.erros()).isEmpty();
        // O mesmo nome de refeição em variações diferentes não é repetição: o aviso vale por lista.
        assertThat(r.avisos()).isEmpty();
    }

    @Test
    void rotuloSemDiaSemRefeicaoERaizJuntaSaoErrosComMensagemFixa() {
        ConteudoDieta c = new ConteudoDieta(null, null, null, List.of(refeicao(null)), List.of(), null, List.of(), null,
                null, List.of(variacao(" ", List.of(1, 2, 3, 4, 5, 6, 7), refeicao(null)),
                variacao(ROTULO_SIGILOSO, List.of()), variacao("Outra", null, refeicao(null))));
        ResultadoValidacao r = validador.validar(c, null, null);
        assertThat(caminhosDosErros(r)).containsExactly("refeicoes", "variacoes[0].rotulo", "variacoes[1].dias",
                "variacoes[1].refeicoes", "variacoes[2].dias");
        assertThat(mensagensDosErros(r)).doesNotContain(ROTULO_SIGILOSO).allSatisfy(m -> assertThat(m)
                .doesNotContain(ROTULO_SIGILOSO));
    }

    @Test
    void rotuloComMaisDe40CaracteresEErro() {
        ResultadoValidacao r = validador.validar(comVariacoes(
                variacao("x".repeat(41), List.of(1, 2, 3, 4, 5, 6, 7), refeicao(null))), null, null);
        assertThat(caminhosDosErros(r)).containsExactly("variacoes[0].rotulo");
        assertThat(mensagensDosErros(r).getFirst()).doesNotContain("xxx");
    }

    @Test
    void diaForaDe1A7OuRepetidoEErroEAMensagemSoTemONomeDoDia() {
        // Repetido na mesma variação (1,1) e entre variações (5): só os nomes dos dias na mensagem.
        ConteudoDieta repetido = comVariacoes(variacao(ROTULO_SIGILOSO, List.of(1, 1, 2, 3, 4, 5), refeicao(null)),
                variacao("B", List.of(5, 6, 7), refeicao(null)));
        ResultadoValidacao r = validador.validar(repetido, null, null);
        assertThat(caminhosDosErros(r)).containsExactly("variacoes[0].dias", "variacoes[1].dias");
        assertThat(mensagensDosErros(r)).containsExactly(
                "Dia em mais de uma variação ou repetido: segunda.",
                "Dia em mais de uma variação ou repetido: sexta.");

        ResultadoValidacao fora = validador.validar(comVariacoes(
                variacao("A", List.of(0, 8, 1, 2, 3, 4, 5, 6, 7), refeicao(null))), null, null);
        assertThat(caminhosDosErros(fora)).containsExactly("variacoes[0].dias");
        assertThat(mensagensDosErros(fora)).containsExactly("Dia precisa ser de 1 (segunda) a 7 (domingo).");

    }

    @Test
    void diaDescobertoPublicaComAvisoConfirmavelESemErro() {
        // Dia de descanso: raro e permitido. Só aviso, com os nomes dos dias, nunca o rótulo.
        ResultadoValidacao descoberto = validador.validar(comVariacoes(
                variacao(ROTULO_SIGILOSO, List.of(1, 2, 3, 4, 5), refeicao(null))), null, null);
        assertThat(descoberto.erros()).isEmpty();
        assertThat(descoberto.avisos().stream().map(ResultadoValidacao.Problema::caminho)).containsExactly("variacoes");
        assertThat(descoberto.avisos().stream().map(ResultadoValidacao.Problema::mensagem)).containsExactly(
                "Dia sem dieta marcada: sábado, domingo.");

        // Os sete dias cobertos: nenhum aviso de dia.
        assertThat(validador.validar(comVariacoes(
                variacao("A", List.of(1, 2, 3, 4, 5, 6, 7), refeicao(null))), null, null).avisos()).isEmpty();
    }

    @Test
    void uidRepetidoEntreVariacoesEErroEZeroKcalEAvisoPorVariacao() {
        UUID repetido = UUID.randomUUID();
        Refeicao a = new Refeicao(repetido, "Almoço", null, null,
                List.of(new Opcao(UUID.randomUUID(), "A", List.of(item()))));
        Refeicao b = new Refeicao(repetido, "Almoço", null, null, List.of(new Opcao(UUID.randomUUID(), "A", List.of(
                new Item(UUID.randomUUID(), null, "Água de coco", new BigDecimal("100"), "ml", null, null, null, null,
                        false)))));
        ResultadoValidacao r = validador.validar(comVariacoes(variacao("A", List.of(1, 2, 3), a),
                variacao("B", List.of(4, 5, 6, 7), b)), null, null);
        assertThat(caminhosDosErros(r)).containsExactly("variacoes[1].refeicoes[0].uid");
        assertThat(r.avisos().stream().map(ResultadoValidacao.Problema::caminho)).containsExactly(
                "variacoes[1].refeicoes");
    }

    // ---------------------------------------------------------------- observação por alimento (30/11)

    private static Item itemComObservacao(String observacao) {
        return new Item(UUID.randomUUID(), null, "Arroz fictício", new BigDecimal("100"), "g", new BigDecimal("130"),
                BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, true, null, null, null, null, observacao);
    }

    private static Refeicao refeicaoCom(Item item) {
        return new Refeicao(UUID.randomUUID(), "Almoço", "12:00", null, List.of(new Opcao(UUID.randomUUID(), "A", List.of(item))));
    }

    @Test
    void observacaoDoItemEmBrancoViraNulaEAparadaGuardaSoOTexto() {
        assertThat(itemComObservacao(null).observacao()).isNull();
        assertThat(itemComObservacao("   ").observacao()).isNull();
        assertThat(itemComObservacao("  Pesar cru.  ").observacao()).isEqualTo("Pesar cru.");
        // O construtor curto (rascunho, seed, testes) não tem observação.
        assertThat(item().observacao()).isNull();
    }

    @Test
    void observacaoDoItemAte300PublicaEAcimaRecusaNoCaminhoDoItemSemRepetirOTexto() {
        assertThat(validador.validar(dieta(refeicaoCom(itemComObservacao("  " + "a".repeat(300) + "  "))), null, null).erros())
                .isEmpty();

        String longa = "Texto fictício " + "b".repeat(300);
        ResultadoValidacao raiz = validador.validar(dieta(refeicaoCom(itemComObservacao(longa))), null, null);
        assertThat(caminhosDosErros(raiz)).containsExactly("refeicoes[0].opcoes[0].itens[0].observacao");
        assertThat(raiz.erros().getFirst().mensagem()).isEqualTo("Observação com mais de 300 caracteres.")
                .doesNotContain("fictício").doesNotContain("bbb");

        // Dentro de uma variação o caminho leva o prefixo da variação.
        ResultadoValidacao naVariacao = validador.validar(comVariacoes(
                variacao("A", List.of(1, 2, 3, 4, 5, 6, 7), refeicaoCom(itemComObservacao(longa)))), null, null);
        assertThat(caminhosDosErros(naVariacao)).containsExactly("variacoes[0].refeicoes[0].opcoes[0].itens[0].observacao");
        assertThat(naVariacao.erros().getFirst().mensagem()).doesNotContain("fictício").doesNotContain("bbb");
    }

    @Test
    void todasAsCopiasDoConteudoLevamAObservacaoDoItem() {
        ConteudoDieta original = comVariacoes(
                variacao("A", List.of(1, 2, 3, 4), refeicaoCom(itemComObservacao("Na variação."))),
                variacao("B", List.of(5, 6, 7), refeicaoCom(itemComObservacao("Outra."))));
        ConteudoDieta comRaiz = new ConteudoDieta(null, null, null, List.of(refeicaoCom(itemComObservacao("Na raiz."))),
                List.of(), null, List.of());

        for (ConteudoDieta c : List.of(comRaiz, original)) {
            assertThat(observacoes(c.comUidsNovos())).isEqualTo(observacoes(c)).isNotEmpty();
            assertThat(observacoes(c.semErgogenicos())).isEqualTo(observacoes(c));
            assertThat(observacoes(c.comDataInicio("2026-12-07"))).isEqualTo(observacoes(c));
            assertThat(observacoes(c.comItens(i -> i.comDadosDaBiblioteca(BigDecimal.ONE, BigDecimal.TEN, "Grupo", null))))
                    .isEqualTo(observacoes(c));
        }
    }

    private static List<String> observacoes(ConteudoDieta c) {
        return c.todasAsRefeicoes().stream().flatMap(r -> r.opcoesOuVazio().stream())
                .flatMap(o -> o.itensOuVazio().stream()).map(Item::observacao).toList();
    }

    @Test
    void jsonDaObservacaoDoItemEVersaoAntigaSemOCampoLeNula() {
        JsonMapper json = JsonMapper.builder().build();
        String texto = json.writeValueAsString(dieta(refeicaoCom(itemComObservacao("  Sem sal.  "))));
        assertThat(texto).contains("\"observacao\":\"Sem sal.\"");
        assertThat(json.readValue(texto, ConteudoDieta.class).refeicoes().getFirst().opcoes().getFirst().itens().getFirst()
                .observacao()).isEqualTo("Sem sal.");

        String antiga = "{\"refeicoes\":[{\"nome\":\"Almoço\",\"opcoes\":[{\"itens\":[{\"nome\":\"Arroz\"}]}]}]}";
        assertThat(json.readValue(antiga, ConteudoDieta.class).refeicoes().getFirst().opcoes().getFirst().itens().getFirst()
                .observacao()).isNull();
    }

    @Test
    void semVariacaoRaizVazia_aMensagemDeAntesContinua() {
        ResultadoValidacao r = validador.validar(ConteudoDieta.vazio(), null, null);
        assertThat(caminhosDosErros(r)).containsExactly("refeicoes");
        assertThat(mensagensDosErros(r)).containsExactly("A dieta não tem nenhuma refeição.");
    }

    @Test
    void todasAsCopiasDoConteudoLevamAsVariacoes() {
        // O guarda mais barato contra a perda silenciosa: quem reconstrói o record e esquece variacoes cai aqui.
        ConteudoDieta original = comVariacoesEAguaEErgogenico(
                variacao("Carbo alto", List.of(1, 3, 5, 7), refeicao("Misture")),
                variacao("Carbo zero", List.of(2, 4, 6), refeicao(null)));

        assertThat(original.semErgogenicos().variacoes()).isEqualTo(original.variacoes());
        assertThat(original.comErgogenicos(null).variacoes()).isEqualTo(original.variacoes());
        assertThat(original.comErgogenicos(List.of()).variacoes()).isEqualTo(original.variacoes());
        assertThat(original.comDataInicio("2026-12-07").variacoes()).isEqualTo(original.variacoes());
        assertThat(original.comDataInicio("2026-12-07").aguaLitros()).isEqualByComparingTo("2.5");

        ConteudoDieta comItens = original.comItens(i -> i.comDadosDaBiblioteca(BigDecimal.ONE, BigDecimal.TEN, "Grupo", null));
        assertThat(comItens.variacoes()).hasSize(2);
        assertThat(comItens.variacoes().get(0).uid()).isEqualTo(original.variacoes().get(0).uid());
        assertThat(comItens.variacoes().get(1).refeicoes().getFirst().opcoes().getFirst().itens().getFirst().grupo())
                .isEqualTo("Grupo");
        assertThat(comItens.variacoes().getFirst().refeicoes().getFirst().modoDePreparo()).isEqualTo("Misture");

        ConteudoDieta nova = original.comUidsNovos();
        assertThat(nova.variacoes()).hasSize(2);
        for (int i = 0; i < 2; i++) {
            ConteudoDieta.Variacao antes = original.variacoes().get(i);
            ConteudoDieta.Variacao depois = nova.variacoes().get(i);
            assertThat(depois.uid()).isNotEqualTo(antes.uid());
            assertThat(depois.rotulo()).isEqualTo(antes.rotulo());
            assertThat(depois.dias()).isEqualTo(antes.dias());
            assertThat(depois.refeicoes().getFirst().uid()).isNotEqualTo(antes.refeicoes().getFirst().uid());
            assertThat(depois.refeicoes().getFirst().opcoes().getFirst().itens().getFirst().uid())
                    .isNotEqualTo(antes.refeicoes().getFirst().opcoes().getFirst().itens().getFirst().uid());
        }
        assertThat(nova.todasAsRefeicoes()).hasSize(2);
        assertThat(original.todasAsRefeicoes()).hasSize(2);
        // Os campos globais da raiz continuam iguais nas variações de cópia.
        assertThat(nova.observacoes()).isEqualTo("Obs fictícia");
        assertThat(nova.aguaLitros()).isEqualByComparingTo("2.5");
    }

    @Test
    void jsonDasVariacoesIdaEVoltaESemOCampoFicaListaVazia() {
        JsonMapper json = JsonMapper.builder().build();
        ConteudoDieta original = comVariacoes(variacao("Carbo alto", List.of(1, 2, 3, 4, 5, 6, 7), refeicao(null)));
        ConteudoDieta lido = json.readValue(json.writeValueAsString(original), ConteudoDieta.class);
        assertThat(lido.variacoes()).hasSize(1);
        assertThat(lido.variacoes().getFirst().rotulo()).isEqualTo("Carbo alto");
        assertThat(lido.variacoes().getFirst().dias()).containsExactly(1, 2, 3, 4, 5, 6, 7);
        assertThat(lido.refeicoes()).isEmpty();

        // Versão publicada antes do campo (ou corpo sem ele) lê como "sem variação", não como nulo.
        assertThat(json.readValue("{\"refeicoes\":[]}", ConteudoDieta.class).variacoes()).isEmpty();
        assertThat(json.readValue("{\"refeicoes\":[],\"variacoes\":null}", ConteudoDieta.class).variacoes()).isEmpty();
        assertThat(ConteudoDieta.vazio().variacoes()).isEmpty();
    }

    // ---------------------------------------------------------------- exibição dos valores e nome do item

    private static ConteudoDieta comExibicao(String exibicao) {
        return new ConteudoDieta(null, null, null, List.of(refeicao(null)), List.of(), null, List.of(), null, null,
                List.of(), exibicao);
    }

    @Test
    void exibicaoDosValoresAceitaOsTresModosENuloLeComoCompleto() {
        for (String ok : new String[] {"COMPLETO", "SEM_KCAL", "SO_QUANTIDADES", null}) {
            assertThat(validador.validar(comExibicao(ok), null, null).erros()).as("modo %s", ok).isEmpty();
        }
        assertThat(comExibicao(null).exibicaoValores()).isEqualTo("COMPLETO");
        assertThat(dieta(refeicao(null)).exibicaoValores()).isEqualTo("COMPLETO");

        ResultadoValidacao r = validador.validar(comExibicao("SEM_TUDO_FICTICIO"), null, null);
        assertThat(caminhosDosErros(r)).containsExactly("exibicaoValores");
        assertThat(r.erros().getFirst().mensagem()).doesNotContain("SEM_TUDO_FICTICIO");
    }

    @Test
    void copiasDoConteudoLevamAExibicaoDosValores() {
        ConteudoDieta original = comExibicao("SEM_KCAL");
        assertThat(original.comUidsNovos().exibicaoValores()).isEqualTo("SEM_KCAL");
        assertThat(original.semErgogenicos().exibicaoValores()).isEqualTo("SEM_KCAL");
        assertThat(original.comErgogenicos(List.of()).exibicaoValores()).isEqualTo("SEM_KCAL");
        assertThat(original.comDataInicio("2026-12-14").exibicaoValores()).isEqualTo("SEM_KCAL");
        assertThat(original.comItens(i -> i.comDadosDaBiblioteca(BigDecimal.ONE, BigDecimal.ONE, "Grupo fictício", null))
                .exibicaoValores()).isEqualTo("SEM_KCAL");
    }

    @Test
    void jsonGuardaAExibicaoESemOCampoLeComoCompleto() {
        JsonMapper json = JsonMapper.builder().build();
        String texto = json.writeValueAsString(comExibicao("SO_QUANTIDADES"));
        assertThat(texto).contains("\"exibicaoValores\":\"SO_QUANTIDADES\"");
        assertThat(json.readValue(texto, ConteudoDieta.class).exibicaoValores()).isEqualTo("SO_QUANTIDADES");
        assertThat(json.readValue("{\"refeicoes\":[]}", ConteudoDieta.class).exibicaoValores()).isEqualTo("COMPLETO");
    }

    @Test
    void nomeDoItemTemAte160CaracteresSemRepetirONomeNaMensagem() {
        Function<String, ConteudoDieta> com = nome -> dieta(new Refeicao(UUID.randomUUID(), "Almoço",
                "12:00", null, List.of(new Opcao(UUID.randomUUID(), "A", List.of(new Item(UUID.randomUUID(),
                UUID.randomUUID(), nome, new BigDecimal("100"), "g", new BigDecimal("130"), BigDecimal.ONE,
                BigDecimal.TEN, BigDecimal.ZERO, false))))));
        assertThat(validador.validar(com.apply("n".repeat(160)), null, null).erros()).isEmpty();

        ResultadoValidacao longo = validador.validar(com.apply("n".repeat(161)), null, null);
        assertThat(caminhosDosErros(longo)).containsExactly("refeicoes[0].opcoes[0].itens[0].nome");
        assertThat(longo.erros().getFirst().mensagem()).isEqualTo("Nome do item com até 160 caracteres.")
                .doesNotContain("nnn");
    }

    private static Item comAvancados(String unidade, String medida, BigDecimal qtd, List<ConteudoDieta.Substituto> subs) {
        return new Item(UUID.randomUUID(), UUID.randomUUID(), "Arroz fictício", new BigDecimal("100"), unidade,
                new BigDecimal("130"), BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, false, null, null, null, null, null,
                medida, qtd, subs, null);
    }

    private static ConteudoDieta dietaCom(Item i) {
        return dieta(new Refeicao(UUID.randomUUID(), "Almoço", "12:00", null,
                List.of(new Opcao(UUID.randomUUID(), "A", List.of(i))), null));
    }

    private static ConteudoDieta.Substituto substituto(String nome) {
        return new ConteudoDieta.Substituto(UUID.randomUUID(), nome, new BigDecimal("120"), "g", null, null, null, null);
    }

    @Test
    void medidaCaseiraEmGramasComQuantidadePublicaESemElaNao() {
        assertThat(validador.validar(dietaCom(comAvancados("g", "colher de sopa", new BigDecimal("4"), null)), null, null)
                .erros()).isEmpty();
        assertThat(caminhosDosErros(validador.validar(dietaCom(comAvancados("g", null, BigDecimal.ONE, null)), null, null)))
                .containsExactly("refeicoes[0].opcoes[0].itens[0].medidaCaseira");
        assertThat(caminhosDosErros(validador.validar(dietaCom(comAvancados("un", "fatia", BigDecimal.ZERO, null)), null, null)))
                .containsExactlyInAnyOrder("refeicoes[0].opcoes[0].itens[0].medidaCaseiraQtd",
                        "refeicoes[0].opcoes[0].itens[0].unidade");
        // Em branco é "sem medida", como a observação.
        assertThat(comAvancados("g", "  ", null, null).medidaCaseira()).isNull();
    }

    @Test
    void substitutosAteSeisComQuantidadeENuncaSomamNoDia() {
        List<ConteudoDieta.Substituto> seis = java.util.stream.IntStream.range(0, 6).mapToObj(n -> substituto("S" + n)).toList();
        ConteudoDieta ok = dietaCom(comAvancados("g", null, null, seis));
        assertThat(validador.validar(ok, null, null).erros()).isEmpty();

        List<ConteudoDieta.Substituto> sete = new java.util.ArrayList<>(seis);
        sete.add(new ConteudoDieta.Substituto(null, " ", BigDecimal.ZERO, "kg", null, null, null, null));
        assertThat(caminhosDosErros(validador.validar(dietaCom(comAvancados("g", null, null, sete)), null, null)))
                .containsExactlyInAnyOrder("refeicoes[0].opcoes[0].itens[0].substitutos",
                        "refeicoes[0].opcoes[0].itens[0].substitutos[6].nome",
                        "refeicoes[0].opcoes[0].itens[0].substitutos[6].quantidade",
                        "refeicoes[0].opcoes[0].itens[0].substitutos[6].unidade");

        // As cópias levam medida, substitutos e nome da biblioteca.
        Item copiado = ok.comUidsNovos().refeicoes().getFirst().opcoes().getFirst().itens().getFirst();
        assertThat(copiado.substitutos()).hasSize(6);
        Item publicado = ok.comItens(i -> i.comDadosDaBiblioteca(null, null, null, "Da biblioteca")).refeicoes().getFirst()
                .opcoes().getFirst().itens().getFirst();
        assertThat(publicado.substitutos()).hasSize(6);
        assertThat(publicado.nomeBiblioteca()).isEqualTo("Da biblioteca");
    }

    private static ConteudoDieta.Substituto substitutoComKcal(String kcal) {
        return new ConteudoDieta.Substituto(UUID.randomUUID(), "Macarrão fictício", new BigDecimal("110"), "g",
                new BigDecimal(kcal), null, null, null);
    }

    @Test
    void kcalDoSubstitutoEhOpcionalEPrecisaFicarEntreZeroEOTeto() {
        for (String valida : List.of("0", "154", "99999")) {
            assertThat(validador.validar(dietaCom(comAvancados("g", null, null, List.of(substitutoComKcal(valida)))), null, null)
                    .erros()).as(valida).isEmpty();
        }
        for (String invalida : List.of("-1", "99999.01")) {
            assertThat(caminhosDosErros(validador.validar(dietaCom(comAvancados("g", null, null,
                    List.of(substitutoComKcal(invalida)))), null, null)))
                    .as(invalida).containsExactly("refeicoes[0].opcoes[0].itens[0].substitutos[0].kcal");
        }
    }

    @Test
    void macrosDoSubstitutoSaoOpcionaisEPrecisamFicarEntreZeroEOTeto() {
        BigDecimal ok = new BigDecimal("12.5");
        ConteudoDieta.Substituto valido = new ConteudoDieta.Substituto(UUID.randomUUID(), "Macarrão fictício",
                new BigDecimal("110"), "g", new BigDecimal("154"), ok, BigDecimal.ZERO, new BigDecimal("99999"));
        assertThat(validador.validar(dietaCom(comAvancados("g", null, null, List.of(valido))), null, null).erros()).isEmpty();
        ConteudoDieta.Substituto invalido = new ConteudoDieta.Substituto(UUID.randomUUID(), "Macarrão fictício",
                new BigDecimal("110"), "g", new BigDecimal("154"), new BigDecimal("-1"), null, new BigDecimal("99999.01"));
        assertThat(caminhosDosErros(validador.validar(dietaCom(comAvancados("g", null, null, List.of(invalido))), null, null)))
                .containsExactlyInAnyOrder("refeicoes[0].opcoes[0].itens[0].substitutos[0].proteina",
                        "refeicoes[0].opcoes[0].itens[0].substitutos[0].gordura");
    }

    @Test
    void substitutoGravadoSemKcalLeNuloEContinuaValido() throws Exception {
        JsonMapper json = JsonMapper.builder().build();
        ConteudoDieta.Substituto antigo = json.readValue(
                "{\"nome\":\"Macarrão fictício\",\"quantidade\":120,\"unidade\":\"g\"}", ConteudoDieta.Substituto.class);
        assertThat(antigo.kcal()).isNull();
        assertThat(validador.validar(dietaCom(comAvancados("g", null, null, List.of(antigo))), null, null).erros()).isEmpty();

        ConteudoDieta.Substituto novo = json.readValue(json.writeValueAsString(substitutoComKcal("154")),
                ConteudoDieta.Substituto.class);
        assertThat(novo.kcal()).isEqualByComparingTo("154");
    }

    @Test
    void unidadeNulaNoSubstitutoOuNoItemComMedidaEhErroDeValidacaoNaoExcecao() {
        ConteudoDieta.Substituto semUnidade = new ConteudoDieta.Substituto(UUID.randomUUID(), "Macarrão fictício", new BigDecimal("120"), null, null, null, null, null);
        assertThat(caminhosDosErros(validador.validar(dietaCom(comAvancados("g", null, null, List.of(semUnidade))), null, null)))
                .containsExactly("refeicoes[0].opcoes[0].itens[0].substitutos[0].unidade");
        assertThat(caminhosDosErros(validador.validar(dietaCom(comAvancados(null, "colher de sopa", new BigDecimal("4"), null)), null, null)))
                .containsExactly("refeicoes[0].opcoes[0].itens[0].unidade");
    }
}
