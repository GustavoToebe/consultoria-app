package br.com.treinos.api.importacao.assistida.ia;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.api.Test;

import java.util.Comparator;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Termos reais de treinos e dietas contra uma biblioteca comum: a melhor sugestão segura é do movimento (ou do alimento)
 * certo, ou não há sugestão segura. Nenhuma sugestão de outro movimento.
 */
class ConfiancaDaSugestaoTest {

    private static final List<String> EXERCICIOS = List.of(
            "Abdominal na máquina", "Abdominal infra", "Abdução de quadril na polia", "Cadeira abdutora",
            "Cadeira adutora", "Agachamento livre", "Agachamento no smith", "Agachamento búlgaro", "Leg press 45",
            "Cadeira extensora", "Mesa flexora", "Stiff com barra", "Levantamento terra", "Panturrilha em pé na máquina",
            "Remada baixa na polia", "Remada curvada com barra", "Remada unilateral com halter", "Remada alta",
            "Puxada frontal na polia", "Pulldown com corda", "Supino reto com barra", "Supino inclinado com halteres",
            "Supino declinado", "Crucifixo com halteres", "Crucifixo inverso na máquina", "Desenvolvimento com halteres",
            "Elevação lateral com halteres", "Elevação frontal", "Encolhimento com halteres", "Rosca direta com barra",
            "Rosca martelo", "Rosca Scott", "Rosca concentrada", "Tríceps na polia com corda", "Tríceps testa",
            "Tríceps francês", "Elevação pélvica", "Afundo com halteres", "Prancha", "Glúteo na polia");

    private static final List<String> ALIMENTOS = List.of(
            "Arroz, integral, cozido", "Arroz, tipo 1, cozido", "Feijão, carioca, cozido", "Frango, peito, sem pele, grelhado",
            "Ovo, de galinha, inteiro, cozido", "Batata, doce, cozida", "Batata, inglesa, cozida", "Banana, prata",
            "Aveia em flocos", "Pão, trigo, francês", "Pão, de forma, integral", "Leite, de vaca, desnatado",
            "Iogurte, natural", "Queijo, minas, frescal", "Whey Protein", "Azeite, de oliva, extra virgem",
            "Tilápia, filé, grelhada", "Carne, bovina, patinho, grelhado", "Mamão, papaia", "Bananada");

    private static String melhorExercicio(String termo) {
        return melhor(EXERCICIOS, n -> ConfiancaDaSugestao.exercicio(termo, n));
    }

    private static String melhorAlimento(String termo) {
        return melhor(ALIMENTOS, n -> ConfiancaDaSugestao.alimento(termo, n));
    }

    private static String melhor(List<String> nomes, java.util.function.ToDoubleFunction<String> nota) {
        return nomes.stream().filter(n -> nota.applyAsDouble(n) >= ConfiancaDaSugestao.SEGURA)
                .max(Comparator.comparingDouble(nota).thenComparing(Comparator.comparingInt(String::length).reversed()))
                .orElse("—");
    }

    @ParameterizedTest(name = "{0} → {1}")
    @CsvSource(delimiter = '|', textBlock = """
            Remada baixa na polia com pegada pronada (barra reta) | Remada baixa na polia
            Remada unilateral na polia baixa                       | Remada baixa na polia
            Bíceps no banco scott máquina (unilateral)             | Rosca Scott
            Remada curvada pegada supinada                         | Remada curvada com barra
            Remada unilateral com halteres                         | Remada unilateral com halter
            Supino reto barra                                      | Supino reto com barra
            Supino inclinado c/ halteres                           | Supino inclinado com halteres
            Puxada frente polia aberta                             | Puxada frontal na polia
            Rosca direta barra W                                   | Rosca direta com barra
            Rosca martelo alternada                                | Rosca martelo
            Tríceps corda                                          | Tríceps na polia com corda
            Tríceps testa barra W                                  | Tríceps testa
            Agachamento livre com barra                            | Agachamento livre
            Agach. búlgaro                                         | Agachamento búlgaro
            Leg press 45 graus                                     | Leg press 45
            Cadeira extensora unilateral                           | Cadeira extensora
            Mesa flexora deitada                                   | Mesa flexora
            Abdução de quadril na máquina                          | Cadeira abdutora
            Elevação lateral halteres sentado                      | Elevação lateral com halteres
            Crucifixo inverso máquina                              | Crucifixo inverso na máquina
            Stiff com halteres                                     | —
            Panturrilha em pé                                      | Panturrilha em pé na máquina
            Remada alta com barra                                  | Remada alta
            Desenvolvimento halteres sentado                       | Desenvolvimento com halteres
            Glúteo coice na polia                                  | Glúteo na polia
            Prancha isométrica                                     | Prancha
            Crossover                                              | —
            """)
    void exercicioDoMovimentoCertoOuNenhum(String termo, String esperado) {
        assertThat(melhorExercicio(termo)).isEqualTo(esperado);
    }

    @Test
    void nuncaSugereOutroMovimento() {
        assertThat(ConfiancaDaSugestao.exercicio("Remada baixa na polia com pegada pronada (barra reta)",
                "Abdução de quadril na polia")).isZero();
        assertThat(ConfiancaDaSugestao.exercicio("Remada unilateral na polia baixa", "Abdução de quadril na polia")).isZero();
        assertThat(ConfiancaDaSugestao.exercicio("Bíceps no banco scott máquina (unilateral)", "Abdominal na máquina")).isZero();
        assertThat(ConfiancaDaSugestao.exercicio("Remada curvada", "Remada alta")).isZero();
        assertThat(ConfiancaDaSugestao.exercicio("Rosca testa", "Rosca direta com barra")).isZero();
        assertThat(ConfiancaDaSugestao.exercicio("Supino reto", "Crucifixo com halteres")).isZero();
        // Em nenhum termo de remada, bíceps ou supino a melhor sugestão é de outro movimento.
        for (String termo : List.of("Remada na máquina", "Bíceps na máquina", "Supino na máquina", "Remada polia")) {
            String m = melhorExercicio(termo);
            assertThat(m).as(termo).matches("—|Remada.*|Rosca.*|Supino.*");
        }
    }

    @Test
    void mesmoMovimentoComOutraVarianteNaoESeguro() {
        assertThat(ConfiancaDaSugestao.exercicio("Supino inclinado com halteres", "Supino reto com barra"))
                .isLessThan(ConfiancaDaSugestao.SEGURA).isPositive();
        assertThat(ConfiancaDaSugestao.exercicio("Tríceps francês", "Tríceps testa")).isLessThan(ConfiancaDaSugestao.SEGURA);
        assertThat(ConfiancaDaSugestao.exercicio("Rosca direta", "Rosca martelo")).isLessThan(ConfiancaDaSugestao.SEGURA);
        // Equipamento que briga: polia × barra.
        assertThat(ConfiancaDaSugestao.exercicio("Remada curvada na polia", "Remada curvada com barra"))
                .isLessThan(ConfiancaDaSugestao.SEGURA);
    }

    @ParameterizedTest(name = "{0} → {1}")
    @CsvSource(delimiter = '|', textBlock = """
            Arroz integral                          | Arroz, integral, cozido
            Arroz branco                            | —
            Feijão carioca                          | Feijão, carioca, cozido
            Peito de frango grelhado                | Frango, peito, sem pele, grelhado
            Ovo cozido                              | Ovo, de galinha, inteiro, cozido
            Batata doce                             | Batata, doce, cozida
            Batata inglesa cozida                   | Batata, inglesa, cozida
            Banana prata                            | Banana, prata
            Banana                                  | Banana, prata
            Pão francês                             | Pão, trigo, francês
            Pão integral                            | Pão, de forma, integral
            Leite desnatado                         | Leite, de vaca, desnatado
            Iogurte zero lactose                    | —
            Whey                                    | Whey Protein
            Whey Protein (pó)                       | Whey Protein
            Azeite de oliva                         | Azeite, de oliva, extra virgem
            Filé de tilápia                         | Tilápia, filé, grelhada
            Patinho moído                           | —
            Mamão papaia                            | Mamão, papaia
            Queijo cottage                          | —
            Aveia                                   | Aveia em flocos
            """)
    void alimentoDoMesmoAlimentoOuNenhum(String termo, String esperado) {
        assertThat(melhorAlimento(termo)).isEqualTo(esperado);
    }

    @Test
    void palavraParecidaNaoEOMesmoAlimento() {
        // O "contém" antigo casava "banana" com "Bananada".
        assertThat(ConfiancaDaSugestao.alimento("Banana", "Bananada")).isZero();
        assertThat(ConfiancaDaSugestao.alimento("Iogurte zero lactose", "Iogurte, natural")).isLessThan(ConfiancaDaSugestao.SEGURA);
    }
}
