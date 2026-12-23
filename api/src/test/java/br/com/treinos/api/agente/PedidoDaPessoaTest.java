package br.com.treinos.api.agente;

import br.com.treinos.api.pagamentos.FormaDePagamento;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** A trava fora do prompt: ação, aluno, data, forma e mês da cobrança têm de estar no que a pessoa escreveu. */
class PedidoDaPessoaTest {

    private static final LocalDate HOJE = LocalDate.of(2026, 12, 22); // terça

    private static PedidoDaPessoa de(String... mensagens) {
        return new PedidoDaPessoa(List.of(mensagens));
    }

    @Test
    void aAcaoPrecisaDoVerboEDoObjeto() {
        assertThat(de("", "Passa a cobrança da Ana para dia 5").pediu(AcaoSensivel.COBRANCA_VENCIMENTO)).isTrue();
        assertThat(de("", "A Ana pagou ontem no pix").pediu(AcaoSensivel.COBRANCA_PAGAMENTO)).isTrue();
        assertThat(de("", "Pode EXCLUIR a dieta da Ana").pediu(AcaoSensivel.DIETA_EXCLUIR)).isTrue();
        assertThat(de("", "Exclua a dieta da Ana").pediu(AcaoSensivel.TREINO_EXCLUIR)).isFalse();
        assertThat(de("", "Resuma o treino da Ana").pediu(AcaoSensivel.TREINO_EXCLUIR)).isFalse();
        assertThat(de("", "Bloqueia o acesso da Ana").pediu(AcaoSensivel.ACESSO_DESATIVAR)).isTrue();
        assertThat(de("", "Bloqueia o acesso da Ana").pediu(AcaoSensivel.ACESSO_REATIVAR)).isFalse();
        assertThat(de("", "Desbloqueia o acesso da Ana").pediu(AcaoSensivel.ACESSO_DESATIVAR)).isFalse();
        assertThat(de("Apague o treino da Ana", "O segundo").pediu(AcaoSensivel.TREINO_EXCLUIR)).isTrue();
    }

    @Test
    void nomeQueServeADoisAlunosNaoEscolheNenhum() {
        assertThat(de("", "Apague o treino do João").citou("João Silva", List.of("Ana Souza"))).isTrue();
        assertThat(de("", "Apague o treino do João").citou("João Silva", List.of("João Souza"))).isFalse();
        assertThat(de("", "Apague o treino do joao silva").citou("João da Silva", List.of("João Souza"))).isTrue();
        assertThat(de("", "Apague o treino do João Souza").citou("João Silva", List.of("João Souza"))).isFalse();
        assertThat(de("", "Apague o treino do Pedro").citou("João Silva", List.of())).isFalse();
        // "João Silva" existe e "João Silva Neto" também: o nome inteiro de um deles escolhe esse.
        assertThat(de("", "Apague o treino do João Silva").citou("João Silva", List.of("João Silva Neto"))).isTrue();
        assertThat(de("", "Apague o treino do João Silva").citou("João Silva Neto", List.of("João Silva"))).isFalse();
    }

    @Test
    void aDataEhAQueAPessoaEscreveu() {
        LocalDate cinco = LocalDate.of(2027, 1, 5);
        for (String dita : List.of("para 05/01", "para 5/1/2027", "para 05/01/27", "para o dia 5", "para 5 de janeiro", "para 2027-01-05")) {
            assertThat(de("", dita).disse(cinco, HOJE)).as(dita).isTrue();
        }
        for (String outra : List.of("para 15/01", "para 05/11", "para 05/01/2028", "para o dia 5 de março", "para o dia 15", "logo")) {
            assertThat(de("", outra).disse(cinco, HOJE)).as(outra).isFalse();
        }
        assertThat(de("", "pagou hoje").disse(HOJE, HOJE)).isTrue();
        assertThat(de("", "pagou ontem").disse(HOJE, HOJE)).isFalse();
        assertThat(de("", "pagou ontem").disse(HOJE.minusDays(1), HOJE)).isTrue();
        assertThat(de("", "depois de amanhã").disse(HOJE.plusDays(1), HOJE)).isFalse();
        assertThat(de("", "mais 10 dias").disse(HOJE.plusDays(10), HOJE)).isTrue();
        assertThat(de("", "na sexta").disse(LocalDate.of(2026, 12, 25), HOJE)).isTrue();
        assertThat(de("", "na sexta").disse(LocalDate.of(2027, 1, 1), HOJE)).isFalse();
    }

    @Test
    void oMesDaCobrancaEhOQueAPessoaEscreveu() {
        YearMonth outubro = YearMonth.of(2026, 10);
        for (String dito : List.of("a de outubro", "a de Outubro de 2026", "a de 10/2026", "a que vence 05/10", "a de 5/10/26")) {
            assertThat(de("", dito).disse(outubro, HOJE, "Ana")).as(dito).isTrue();
        }
        for (String outro : List.of("a de novembro", "outubro de 2025", "outubro/2025", "a de 10/2025", "a de 05/10/2025", "a de 10/11",
                "faz 10 dias", "a mensalidade da Ana", "este mês")) {
            assertThat(de("", outro).disse(outubro, HOJE, "Ana")).as(outro).isFalse();
        }
        YearMonth dezembro = YearMonth.of(2026, 12);
        assertThat(de("", "a deste mês").disse(dezembro, HOJE, "Ana")).isTrue();
        assertThat(de("", "Esse mês").disse(dezembro, HOJE, "Ana")).isTrue();
        assertThat(de("", "esse mês passado").disse(dezembro, HOJE, "Ana")).isFalse();
        assertThat(de("", "a do mês passado").disse(YearMonth.of(2026, 11), HOJE, "Ana")).isTrue();
        assertThat(de("", "a do mês que vem").disse(YearMonth.of(2027, 1), HOJE, "Ana")).isTrue();
        assertThat(de("", "a do mês que vem").disse(dezembro, HOJE, "Ana")).isFalse();
        // O nome do aluno não é o mês.
        YearMonth marco = YearMonth.of(2027, 3);
        assertThat(de("", "O Marco pagou").disse(marco, HOJE, "Marco Fictício")).isFalse();
        assertThat(de("", "O Marco pagou a parcela em março").disse(marco, HOJE, "Marco Fictício")).isTrue();
        assertThat(de("", "a de março").disse(marco, HOJE, "Ana")).isTrue();
    }

    @Test
    void aFormaEhAQueAPessoaEscreveu() {
        assertThat(de("", "pagou no Pix").disse(FormaDePagamento.PIX_DIRETO)).isTrue();
        assertThat(de("", "pagou no Pix").disse(FormaDePagamento.DINHEIRO)).isFalse();
        assertThat(de("", "em espécie").disse(FormaDePagamento.DINHEIRO)).isTrue();
        assertThat(de("", "fez uma transferência").disse(FormaDePagamento.TRANSFERENCIA)).isTrue();
    }
}
