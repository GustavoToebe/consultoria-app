package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.atualizacoes.AtualizacaoItem.Tipo;
import br.com.treinos.api.atualizacoes.OcorrenciasDaPasta.Item;
import br.com.treinos.api.atualizacoes.OcorrenciasDaPasta.Ocorrencia;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class OcorrenciasDaPastaTest {
    private static final LocalDate INICIO = LocalDate.of(2026, 12, 10);
    private static final LocalDate FIM = LocalDate.of(2027, 1, 31);
    private final UUID fim = UUID.randomUUID(), semanal = UUID.randomUUID(), mensal = UUID.randomUUID();

    private static List<LocalDate> datasDe(List<Ocorrencia> o, UUID item) {
        return o.stream().filter(x -> x.itemId().equals(item)).map(Ocorrencia::data).toList();
    }

    @Test
    void exemploDoClienteComPuloDoFimEColisaoDaMensal() {
        var o = OcorrenciasDaPasta.gerar(INICIO, FIM, List.of(
                new Item(fim, Tipo.FIM, null, null, INICIO),
                new Item(semanal, Tipo.SEMANAS, 1, null, INICIO),
                new Item(mensal, Tipo.MENSAL, null, null, INICIO)));
        // 28/01 cai em [fim − 3, fim]; 07/01 fica a 3 dias da mensal de 10/01 (D12).
        assertThat(datasDe(o, semanal)).containsExactly(LocalDate.of(2026, 12, 17), LocalDate.of(2026, 12, 24),
                LocalDate.of(2026, 12, 31), LocalDate.of(2027, 1, 14), LocalDate.of(2027, 1, 21));
        assertThat(datasDe(o, mensal)).containsExactly(LocalDate.of(2027, 1, 10));
        assertThat(datasDe(o, fim)).containsExactly(FIM);
        // A sequência é o k desde o início: a de 14/01 é a 5ª semana, mesmo com a 4ª pulada.
        assertThat(o.stream().filter(x -> x.itemId().equals(semanal)).map(Ocorrencia::sequencia)).containsExactly(1, 2, 3, 5, 6);
        assertThat(o.stream().map(Ocorrencia::data)).isSorted();
    }

    @Test
    void semOFimVivoASemanalPertoDoFimNasceEOMesSemODia31CaiNoUltimoDia() {
        var o = OcorrenciasDaPasta.gerar(LocalDate.of(2027, 1, 31), LocalDate.of(2027, 4, 30), List.of(
                new Item(mensal, Tipo.MENSAL, null, null, LocalDate.of(2027, 1, 31))));
        assertThat(datasDe(o, mensal)).containsExactly(LocalDate.of(2027, 2, 28), LocalDate.of(2027, 3, 31), LocalDate.of(2027, 4, 30));
        var semFim = OcorrenciasDaPasta.gerar(INICIO, FIM, List.of(new Item(semanal, Tipo.SEMANAS, 1, null, INICIO)));
        assertThat(datasDe(semFim, semanal)).contains(LocalDate.of(2027, 1, 28));
    }

    @Test
    void recorrenteNaoNasceAntesDaCriacaoDoItem() {
        var o = OcorrenciasDaPasta.gerar(INICIO, FIM, List.of(new Item(semanal, Tipo.SEMANAS, 2, null, LocalDate.of(2027, 1, 1))));
        assertThat(datasDe(o, semanal)).containsExactly(LocalDate.of(2027, 1, 7), LocalDate.of(2027, 1, 21));
    }

    @Test
    void dataAvulsaForaDoPeriodoNaoNasceEBarraASemanalDosDoisLados() {
        UUID dentro = UUID.randomUUID(), fora = UUID.randomUUID();
        var o = OcorrenciasDaPasta.gerar(INICIO, FIM, List.of(
                new Item(dentro, Tipo.DATA, null, LocalDate.of(2026, 12, 26), INICIO),
                new Item(fora, Tipo.DATA, null, LocalDate.of(2027, 2, 1), INICIO),
                new Item(semanal, Tipo.SEMANAS, 1, null, INICIO)));
        assertThat(datasDe(o, dentro)).containsExactly(LocalDate.of(2026, 12, 26));
        assertThat(datasDe(o, fora)).isEmpty();
        assertThat(datasDe(o, semanal)).doesNotContain(LocalDate.of(2026, 12, 24)).contains(LocalDate.of(2026, 12, 17), LocalDate.of(2026, 12, 31));
    }

    @Test
    void semFimNadaNasceESemInicioSoOFim() {
        assertThat(OcorrenciasDaPasta.gerar(INICIO, null, List.of(new Item(fim, Tipo.FIM, null, null, INICIO)))).isEmpty();
        assertThat(OcorrenciasDaPasta.gerar(null, FIM, List.of(new Item(fim, Tipo.FIM, null, null, INICIO),
                new Item(semanal, Tipo.SEMANAS, 1, null, INICIO)))).containsExactly(new Ocorrencia(fim, 0, FIM));
    }

    @Test
    void janelaDosDiasComTreinoPorTipo() {
        assertThat(OcorrenciasDaPasta.inicioDaJanela(INICIO, Tipo.SEMANAS, 1, LocalDate.of(2026, 12, 24))).isEqualTo(LocalDate.of(2026, 12, 18));
        assertThat(OcorrenciasDaPasta.inicioDaJanela(INICIO, Tipo.SEMANAS, 2, LocalDate.of(2026, 12, 17))).isEqualTo(INICIO);
        assertThat(OcorrenciasDaPasta.inicioDaJanela(INICIO, Tipo.MENSAL, null, LocalDate.of(2027, 1, 10))).isEqualTo(LocalDate.of(2026, 12, 11));
        assertThat(OcorrenciasDaPasta.inicioDaJanela(INICIO, Tipo.FIM, null, FIM)).isEqualTo(INICIO);
    }

    private record L(String fase, LocalDate data, boolean naoLido) { }

    private static L principal(boolean paraTreinador, L... linhas) {
        return OcorrenciasDaPasta.principal(List.of(linhas), L::fase, L::data, L::naoLido, paraTreinador);
    }

    @Test
    void principalAMaisAntigaRespondivelPrimeiroEParaOTreinadorAEnviada() {
        L enviada = new L("ENVIADA", LocalDate.of(2026, 12, 17), false);
        L atrasada1 = new L("ATRASADA", LocalDate.of(2026, 12, 24), false);
        L atrasada2 = new L("ATRASADA", LocalDate.of(2026, 12, 31), false);
        L futura = new L("NENHUMA", LocalDate.of(2027, 1, 31), false);
        assertThat(principal(false, futura, atrasada2, enviada, atrasada1)).isSameAs(atrasada1);
        assertThat(principal(true, futura, atrasada2, enviada, atrasada1)).isSameAs(enviada);
        L revisada = new L("REVISADA", LocalDate.of(2026, 12, 17), true);
        L aviso = new L("AVISO", LocalDate.of(2027, 1, 2), false);
        assertThat(principal(false, futura, aviso, revisada)).isSameAs(revisada);
        assertThat(principal(true, futura, aviso, revisada)).isSameAs(aviso);
        assertThat(principal(false, futura, new L("ENVIADA", LocalDate.of(2026, 12, 1), false), enviada)).isSameAs(enviada);
        assertThat(principal(false, futura, new L("NENHUMA", LocalDate.of(2027, 1, 7), false))).isNotSameAs(futura);
        L so = new L("REVISADA", LocalDate.of(2026, 12, 1), false);
        assertThat(principal(false, so, new L("REVISADA", LocalDate.of(2026, 11, 1), false))).isSameAs(so);
        assertThat(OcorrenciasDaPasta.<L>principal(List.of(), L::fase, L::data, L::naoLido, false)).isNull();
    }
}
