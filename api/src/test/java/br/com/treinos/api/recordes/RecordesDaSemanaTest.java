package br.com.treinos.api.recordes;

import br.com.treinos.api.recordes.RecordesDaSemana.ComRecorde;
import br.com.treinos.api.recordes.RecordesDaSemana.SerieDoPeriodo;
import br.com.treinos.api.recordes.RecordesPessoais.Marca;
import br.com.treinos.api.recordes.RecordesPessoais.Tipo;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Recordes da semana (Engajamento 0.5): a regra do aluno aplicada dia a dia no período, sem banco. */
class RecordesDaSemanaTest {

    private static final LocalDate SEG = LocalDate.of(2026, 10, 19);
    private static final LocalDate QUA = SEG.plusDays(2);

    private static SerieDoPeriodo<String> s(LocalDate data, int ordem, String carga, int reps, String nome) {
        return new SerieDoPeriodo<>(data, ordem, new Marca(new BigDecimal(carga), reps), nome);
    }

    @Test
    void comHistoricoCadaDiaComparaComOQueVeioAntesNaOrdemDoPlano() {
        var base = RecordesPessoais.melhores(List.of(new Marca(new BigDecimal("60"), 10)));
        List<ComRecorde<String>> r = RecordesDaSemana.doPeriodo(base, List.of(
                s(QUA, 1, "65", 10, "qua-1"),
                // Na segunda, a 2ª série (62,5 × 10) bate; a 1ª (60 × 8) não. Fora de ordem na lista, a ordem do plano vale.
                s(SEG, 2, "62.5", 10, "seg-2"),
                s(SEG, 1, "60", 8, "seg-1")));
        assertThat(r).extracting(ComRecorde::origem).containsExactly("seg-2", "qua-1");
        assertThat(r.get(0).recordes()).extracting(RecordesPessoais.Recorde::tipo).containsExactly(Tipo.MAIOR_CARGA, Tipo.MAIOR_VOLUME);
    }

    @Test
    void semHistoricoOPrimeiroDiaNaoContaEOsSeguintesComparamComEle() {
        List<ComRecorde<String>> r = RecordesDaSemana.doPeriodo(null, List.of(
                s(SEG, 1, "50", 10, "seg"),
                s(QUA, 1, "50", 10, "qua-empate"),
                s(QUA, 2, "52.5", 10, "qua-maior")));
        assertThat(r).extracting(ComRecorde::origem).containsExactly("qua-maior");
    }

    /** Item 52: ligar etiqueta o passado. Ele não pode virar recorde nem derrubar um já dado; só compara dali em diante. */
    @Test
    void serieLigadaDepoisNaoERecordeESoEntraNaBaseDepoisDoDiaDaLigacao() {
        var base = RecordesPessoais.melhores(List.of(new Marca(new BigDecimal("40"), 10)));
        LocalDate ligadaEm = QUA;
        List<ComRecorde<String>> r = RecordesDaSemana.doPeriodo(base, List.of(
                // 100 kg etiquetado: não é recorde e não tira o recorde de 50 kg de terça, anterior à ligação.
                new SerieDoPeriodo<>(SEG, 1, new Marca(new BigDecimal("100"), 10), "ligada-seg", ligadaEm),
                new SerieDoPeriodo<>(QUA, 1, new Marca(new BigDecimal("110"), 10), "ligada-no-dia", ligadaEm),
                s(SEG.plusDays(1), 1, "50", 10, "nativa-ter"),
                // Depois do dia da ligação, compara com o que foi etiquetado: 90 kg não é recorde de carga, 120 é.
                s(SEG.plusDays(3), 1, "90", 10, "qui-menor"),
                s(SEG.plusDays(4), 1, "120", 10, "sex-maior")));

        assertThat(r).extracting(ComRecorde::origem).containsExactly("nativa-ter", "sex-maior");
    }

    @Test
    void serieRegistradaDepoisDoDiaDaLigacaoContaComoQualquerOutra() {
        var base = RecordesPessoais.melhores(List.of(new Marca(new BigDecimal("40"), 10)));
        List<ComRecorde<String>> r = RecordesDaSemana.doPeriodo(base, List.of(
                new SerieDoPeriodo<>(QUA, 1, new Marca(new BigDecimal("50"), 10), "depois", SEG)));

        assertThat(r).extracting(ComRecorde::origem).containsExactly("depois");
    }

    @Test
    void soSeriesLigadasNaoCriamRecordeMasViramBase() {
        List<ComRecorde<String>> r = RecordesDaSemana.doPeriodo(null, List.of(
                new SerieDoPeriodo<>(SEG, 1, new Marca(new BigDecimal("50"), 10), "ligada-1", QUA),
                new SerieDoPeriodo<>(QUA, 1, new Marca(new BigDecimal("60"), 10), "ligada-2", QUA),
                s(SEG.plusDays(3), 1, "70", 10, "depois")));

        assertThat(r).extracting(ComRecorde::origem).containsExactly("depois");
    }

    @Test
    void serieQueNaoContaNaoERecordeNemMudaABase() {
        var base = RecordesPessoais.melhores(List.of(new Marca(new BigDecimal("60"), 10)));
        List<ComRecorde<String>> r = RecordesDaSemana.doPeriodo(base, List.of(
                new SerieDoPeriodo<>(SEG, 1, null, "drop-set"),
                s(SEG, 2, "61", 10, "seg")));
        assertThat(r).extracting(ComRecorde::origem).containsExactly("seg");
    }
}
