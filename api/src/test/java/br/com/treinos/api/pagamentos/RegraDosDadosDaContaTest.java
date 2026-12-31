package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.DadosRequest;
import br.com.treinos.api.pagamentos.RegraDosDadosDaConta.Informados;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.ValidacaoException;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** O que é banco e dados de uma conta: nulo mantém, vazio apaga, dinheiro não guarda nada, final nunca é o número inteiro. */
class RegraDosDadosDaContaTest {

    private static ContaRequest pedido(TipoDeConta tipo, String banco, DadosRequest dados, Boolean remover) {
        return new ContaRequest("Conta fictícia", tipo, 0L, LocalDate.now(Fuso.BRASILIA), null, null, banco, dados, remover);
    }

    @Test
    void omitidoMantemVazioApagaEValorEntraSemAsBordas() {
        assertThat(RegraDosDadosDaConta.conferir(pedido(TipoDeConta.BANCO, null, null, null)))
                .isEqualTo(new Informados(null, null, null, null, null));
        assertThat(RegraDosDadosDaConta.conferir(pedido(TipoDeConta.RECEBIMENTO, " 341 ",
                new DadosRequest("  Pessoa Fictícia ", "0001-X", "  ", "POUPANCA"), null)))
                .isEqualTo(new Informados("341", "POUPANCA", "Pessoa Fictícia", "0001-X", ""));
    }

    @Test
    void removerDadosApagaOsQuatroEMantemOBancoEOValorEnviadoVence() {
        assertThat(RegraDosDadosDaConta.conferir(pedido(TipoDeConta.BANCO, null, null, true)))
                .isEqualTo(new Informados(null, "", "", "", ""));
        assertThat(RegraDosDadosDaConta.conferir(pedido(TipoDeConta.BANCO, "",
                new DadosRequest(null, null, "98765-4", null), true)))
                .isEqualTo(new Informados("", "", "", "", "98765-4"));
    }

    @Test
    void dinheiroApagaTudoMesmoQueVenhaPreenchido() {
        assertThat(RegraDosDadosDaConta.conferir(pedido(TipoDeConta.DINHEIRO, "qualquer",
                new DadosRequest("x", "y", "z", "w"), null)))
                .isEqualTo(new Informados("", "", "", "", ""));
    }

    @Test
    void valorRuimDa422SemRepetirOQueVeio() {
        recusa("bancoCodigo", "34a1", null);
        recusa("dados.titular", null, new DadosRequest("x".repeat(101), null, null, null));
        recusa("dados.titular", null, new DadosRequest("linha\nquebrada", null, null, null));
        recusa("dados.agencia", null, new DadosRequest(null, "ag-7777", null, null));
        recusa("dados.agencia", null, new DadosRequest(null, "12345678901", null, null));
        recusa("dados.numero", null, new DadosRequest(null, null, "7", null));
        recusa("dados.numero", null, new DadosRequest(null, null, "1".repeat(21), null));
        recusa("dados.numero", null, new DadosRequest(null, null, "senha1234", null));
        recusa("dados.modalidade", null, new DadosRequest(null, null, null, "SALARIO_FICTICIO"));
    }

    @Test
    void oFinalEscondeAoMenosAMetade() {
        assertThat(RegraDosDadosDaConta.finalDaConta("5820146-9")).isEqualTo("1469");
        assertThat(RegraDosDadosDaConta.finalDaConta("12345-6")).isEqualTo("456");
        assertThat(RegraDosDadosDaConta.finalDaConta("12 34.x")).isEqualTo("4x");
        assertThat(RegraDosDadosDaConta.finalDaConta("1234")).isEqualTo("34");
        assertThat(RegraDosDadosDaConta.finalDaConta("12")).isEqualTo("2");
    }

    @Test
    void nadaDosDadosSaiNoToString() {
        DadosRequest dados = new DadosRequest("Pessoa Fictícia", "4321", "98765-4", "CORRENTE");
        Object[] objetos = {dados, pedido(TipoDeConta.BANCO, "341", dados, null),
                RegraDosDadosDaConta.conferir(pedido(TipoDeConta.BANCO, "341", dados, null)),
                new MovimentacoesDtos.DadosCompletos("Pessoa Fictícia", "4321", "98765-4", "CORRENTE"),
                new MovimentacoesDtos.DadosResumo(true, true, "7654", "CORRENTE")};
        for (Object objeto : objetos) {
            assertThat(objeto.toString()).doesNotContain("Pessoa", "4321", "98765", "7654");
        }
    }

    @Test
    void semChaveNaoCifraNemDecifra() {
        CifraDaConta semChave = new CifraDaConta(new PagamentosProperties(true, "", "", false, false));
        UUID consultoria = UUID.randomUUID();
        assertThatThrownBy(() -> semChave.cifrar(consultoria, "98765-4")).isInstanceOf(CifraIndisponivelException.class)
                .hasMessageNotContaining("98765");
        assertThatThrownBy(() -> semChave.decifrar(consultoria, "v1:k:aaaa:bbbb")).isInstanceOf(CifraIndisponivelException.class);
    }

    private static void recusa(String campo, String banco, DadosRequest dados) {
        assertThatThrownBy(() -> RegraDosDadosDaConta.conferir(pedido(TipoDeConta.BANCO, banco, dados, null)))
                .isInstanceOfSatisfying(ValidacaoException.class, e -> {
                    assertThat(e.getCodigo()).isEqualTo("CONTA_INVALIDA");
                    assertThat(e.getProblemas()).singleElement().satisfies(p -> assertThat(p.field()).isEqualTo(campo));
                    assertThat(e.getMessage() + e.getProblemas())
                            .doesNotContain("34a1", "xxxx", "quebrada", "7777", "123456789", "1111", "senha1234", "SALARIO_FICTICIO");
                });
    }
}
