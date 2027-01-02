package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.ClassificacaoDeExercicios.Regioes;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Cuidado;
import br.com.treinos.api.cuidados.CruzamentoDeExercicios.Como;
import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
import br.com.treinos.api.cuidados.CuidadoSaude.Regiao;
import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;
import br.com.treinos.api.cuidados.OrientacaoDeCuidado.Alvo;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class CruzamentoDeExerciciosTest {

    private static final Regioes AGACHAMENTO = new Regioes(Set.of(Regiao.JOELHO), Set.of(Regiao.LOMBAR), Set.of("CARGA_NA_COLUNA"));

    private static DadosDoCuidado lesao(Tipo tipo, Regiao regiao, Situacao situacao, Nivel nivel) {
        return new DadosDoCuidado(tipo, null, null, null, null, null, null, regiao, null, null, null, null, null, null, situacao,
                false, nivel, null, null);
    }

    private static Cuidado cuidado(DadosDoCuidado d) {
        return new Cuidado(UUID.randomUUID(), 1, d);
    }

    private static Orientacoes orientacao(Alvo alvo, String codigo, Nivel nivel, String marcas) {
        var o = new OrientacaoDeCuidado(alvo, codigo);
        o.escrever(null, nivel, null, null, marcas, UUID.randomUUID());
        return new Orientacoes(List.of(o));
    }

    @Test
    void soConfirmadoEntraESoInformarNaoMarca() {
        assertThat(CruzamentoDeExercicios.entra(lesao(Tipo.LESAO, Regiao.JOELHO, Situacao.CONFIRMADO, null), Orientacoes.NENHUMA)).isTrue();
        for (Situacao s : List.of(Situacao.INFORMADO, Situacao.RESOLVIDO, Situacao.DESCARTADO)) {
            assertThat(CruzamentoDeExercicios.entra(lesao(Tipo.DOR, Regiao.JOELHO, s, null), Orientacoes.NENHUMA)).isFalse();
        }
        assertThat(CruzamentoDeExercicios.entra(lesao(Tipo.LESAO, Regiao.JOELHO, Situacao.CONFIRMADO, Nivel.SO_INFORMAR),
                Orientacoes.NENHUMA)).isFalse();
        assertThat(CruzamentoDeExercicios.entra(lesao(Tipo.CIRURGIA, null, Situacao.CONFIRMADO, null), Orientacoes.NENHUMA)).isFalse();
    }

    @Test
    void regiaoPrincipalUsaONivelEApoioEDiscreto() {
        var principal = CruzamentoDeExercicios.motivos(AGACHAMENTO,
                List.of(cuidado(lesao(Tipo.LESAO, Regiao.JOELHO, Situacao.CONFIRMADO, Nivel.NAO_USAR))), Orientacoes.NENHUMA);
        assertThat(principal).singleElement().satisfies(m -> {
            assertThat(m.como()).isEqualTo(Como.PRINCIPAL);
            assertThat(m.naoUsar()).isTrue();
        });
        var apoio = CruzamentoDeExercicios.motivos(AGACHAMENTO,
                List.of(cuidado(lesao(Tipo.DOR, Regiao.LOMBAR, Situacao.CONFIRMADO, Nivel.NAO_USAR))), Orientacoes.NENHUMA);
        assertThat(apoio).singleElement().satisfies(m -> {
            assertThat(m.como()).isEqualTo(Como.APOIO);
            assertThat(m.naoUsar()).isFalse();
        });
    }

    @Test
    void marcaSoAlertaComOrientacaoENivelDoAlunoVenceOPadrao() {
        var dado = lesao(Tipo.LESAO, Regiao.OMBRO, Situacao.CONFIRMADO, null);
        assertThat(CruzamentoDeExercicios.motivos(AGACHAMENTO, List.of(cuidado(dado)), Orientacoes.NENHUMA)).isEmpty();
        var evitar = orientacao(Alvo.REGIAO, "OMBRO", Nivel.NAO_USAR, "CARGA_NA_COLUNA");
        assertThat(CruzamentoDeExercicios.motivos(AGACHAMENTO, List.of(cuidado(dado)), evitar)).singleElement().satisfies(m -> {
            assertThat(m.como()).isEqualTo(Como.MARCA);
            assertThat(m.naoUsar()).isTrue();
        });
        var doAluno = lesao(Tipo.LESAO, Regiao.OMBRO, Situacao.CONFIRMADO, Nivel.COM_CUIDADO);
        assertThat(CruzamentoDeExercicios.motivos(AGACHAMENTO, List.of(cuidado(doAluno)), evitar))
                .singleElement().satisfies(m -> assertThat(m.naoUsar()).isFalse());
    }

    @Test
    void exercicioLigadoNaOrientacaoAvisaMesmoSemClassificacao() {
        UUID proprio = UUID.randomUUID();
        var o = new OrientacaoDeCuidado(Alvo.REGIAO, "JOELHO");
        o.escrever(null, Nivel.NAO_USAR, null, null, null, UUID.randomUUID());
        o.ligar(proprio.toString(), null);
        var ligadas = new Orientacoes(List.of(o));
        var dado = lesao(Tipo.LESAO, Regiao.JOELHO, Situacao.CONFIRMADO, null);
        assertThat(CruzamentoDeExercicios.motivos(proprio, null, List.of(cuidado(dado)), ligadas)).singleElement().satisfies(m -> {
            assertThat(m.como()).isEqualTo(Como.ITEM);
            assertThat(m.naoUsar()).isTrue();
        });
        assertThat(CruzamentoDeExercicios.motivos(UUID.randomUUID(), null, List.of(cuidado(dado)), ligadas)).isEmpty();
    }

    @Test
    void osMovimentosDaMobilidadeTemClassificacaoPropria() throws IOException {
        var classificacao = new ClassificacaoDeExercicios(JsonMapper.builder().build());
        assertThat(classificacao.movimentos()).hasSize(27);
        assertThat(classificacao.deMobilidade("  Círculos de TORNOZELO ").principais()).containsExactly(Regiao.TORNOZELO);
        assertThat(classificacao.deMobilidade("Alongamento escrito à mão")).isNull();
    }

    @Test
    void semClassificacaoNaoHaOQueCruzarEOArquivoSoTemOEsperado() throws IOException {
        var classificacao = new ClassificacaoDeExercicios(JsonMapper.builder().build());
        assertThat(classificacao.de("Exercício inventado")).isNull();
        assertThat(classificacao.nomes()).hasSizeGreaterThan(900);
        assertThat(classificacao.de("Supino reto com barra").principais()).contains(Regiao.OMBRO);
    }
}
