package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Comida;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Cuidado;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Motivo;
import br.com.treinos.api.cuidados.CuidadoSaude.Alergeno;
import br.com.treinos.api.cuidados.CuidadoSaude.Nivel;
import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Regra do cruzamento com o arquivo de verdade (revisão por IA). Só dados fictícios de cuidado. */
class CruzamentoDeAlergenosTest {

    private final ClassificacaoDeAlergenos classificacao = classificacao();

    private static ClassificacaoDeAlergenos classificacao() {
        try {
            return new ClassificacaoDeAlergenos(new JsonMapper());
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static DadosDoCuidado dados(Tipo tipo, Alergeno codigo, UUID alimentoId, String grupo, String nome, Situacao situacao, Nivel nivel) {
        return new DadosDoCuidado(tipo, codigo, alimentoId, null, grupo, nome, null, null, null, null, null, null, null, null, situacao,
                false, nivel, null, null);
    }

    private static Cuidado alergia(Alergeno codigo) {
        return new Cuidado(UUID.randomUUID(), 1, dados(Tipo.ALERGIA_ALIMENTAR, codigo, null, null, codigo.rotulo(), Situacao.CONFIRMADO, null));
    }

    private static Comida doSistema(String nome) {
        return new Comida(UUID.randomUUID(), nome, "Grupo", true);
    }

    private List<String> rotulos(Comida comida, Cuidado... cuidados) {
        return CruzamentoDeAlergenos.motivos(comida, List.of(cuidados), classificacao::de).stream().map(Motivo::rotulo).toList();
    }

    @Test
    void cadaAlergenoDoPedidoApareceNoAlimentoQueContem() {
        assertThat(rotulos(doSistema("Queijo, minas, frescal"), alergia(Alergeno.LEITE))).containsExactly("Leite");
        assertThat(rotulos(doSistema("Queijo, minas, frescal"), alergia(Alergeno.LACTOSE))).containsExactly("Lactose");
        assertThat(rotulos(doSistema("Amendoim, grão, cru"), alergia(Alergeno.AMENDOIM))).containsExactly("Amendoim");
        assertThat(rotulos(doSistema("Ovo, de galinha, inteiro, cozido/10minutos"), alergia(Alergeno.OVOS))).containsExactly("Ovos");
        assertThat(rotulos(doSistema("Tilápia"), alergia(Alergeno.PEIXES))).containsExactly("Peixes");
        assertThat(rotulos(doSistema("Pão, trigo, francês"), alergia(Alergeno.TRIGO))).containsExactly("Trigo");
        assertThat(rotulos(doSistema("pão, trigo, francês "), alergia(Alergeno.GLUTEN))).containsExactly("Glúten");
    }

    @Test
    void leiteNaoViraLactoseNemGlutenViraTrigo() {
        assertThat(rotulos(doSistema("Queijo, parmesão"), alergia(Alergeno.LEITE))).containsExactly("Leite");
        assertThat(rotulos(doSistema("Queijo, parmesão"), alergia(Alergeno.LACTOSE))).isEmpty();
        assertThat(rotulos(doSistema("Aveia, flocos, crua"), alergia(Alergeno.TRIGO))).isEmpty();
        assertThat(rotulos(doSistema("Aveia, flocos, crua"), alergia(Alergeno.GLUTEN))).containsExactly("Glúten");
    }

    @Test
    void criadoPeloTreinadorOuSemClassificacaoNaoEConferido() {
        assertThat(rotulos(new Comida(UUID.randomUUID(), "Queijo, minas, frescal", null, false), alergia(Alergeno.LEITE))).isEmpty();
        assertThat(rotulos(doSistema("Queijo da casa"), alergia(Alergeno.LEITE))).isEmpty();
        assertThat(rotulos(doSistema("Arroz, tipo 1, cozido"), alergia(Alergeno.LEITE))).isEmpty();
    }

    @Test
    void alergiaAoAlimentoOuAoGrupoValeMesmoSemClassificacao() {
        Comida criado = new Comida(UUID.randomUUID(), "Receita da casa", "Frutas", false);
        Cuidado aoAlimento = new Cuidado(UUID.randomUUID(), 1,
                dados(Tipo.ALERGIA_ALIMENTAR, null, criado.id(), null, "Receita da casa", Situacao.INFORMADO, null));
        Cuidado aoGrupo = new Cuidado(UUID.randomUUID(), 1,
                dados(Tipo.INTOLERANCIA, null, null, "Frutas", "Frutas", Situacao.CONFIRMADO, null));

        var motivos = CruzamentoDeAlergenos.motivos(criado, List.of(aoAlimento, aoGrupo), classificacao::de);

        assertThat(motivos).extracting(Motivo::rotulo).containsExactly("Receita da casa", "Frutas");
        assertThat(motivos).extracting(Motivo::peloNome).containsOnly(false);
    }

    @Test
    void alergiaAoAlimentoMarcaOMesmoNomeComOutroId() {
        Cuidado aoCamarao = new Cuidado(UUID.randomUUID(), 1,
                dados(Tipo.ALERGIA_ALIMENTAR, null, UUID.randomUUID(), null, "Camarão cru", Situacao.CONFIRMADO, null));

        assertThat(rotulos(new Comida(UUID.randomUUID(), " camarão CRU ", null, false), aoCamarao)).containsExactly("Camarão cru");
        assertThat(rotulos(new Comida(UUID.randomUUID(), "Camarão no champagne", null, false), aoCamarao)).isEmpty();
    }

    @Test
    void grupoEscritoComOutraCaixaContinuaOMesmoGrupo() {
        Cuidado aoGrupo = new Cuidado(UUID.randomUUID(), 1,
                dados(Tipo.INTOLERANCIA, null, null, "Frutas", "Frutas", Situacao.CONFIRMADO, null));

        assertThat(rotulos(new Comida(UUID.randomUUID(), null, "frutas", false), aoGrupo)).containsExactly("Frutas");
    }

    @Test
    void suplementoComAMarcaNaLinhaContinuaOMesmoProduto() {
        assertThat(CruzamentoDeAlergenos.mesmoSuplemento("Whey Fictício (Marca X)", "Whey Fictício")).isTrue();
        assertThat(CruzamentoDeAlergenos.mesmoSuplemento("whey fictício", "Whey Fictício")).isTrue();
        assertThat(CruzamentoDeAlergenos.mesmoSuplemento("Creatina", "Whey Fictício")).isFalse();
        assertThat(CruzamentoDeAlergenos.mesmoSuplemento("Whey Fictício vegano", "Whey Fictício")).isFalse();
    }

    @Test
    void soEntraAlergiaEIntoleranciaEmAbertoQueNaoSejaSoInformar() {
        assertThat(CruzamentoDeAlergenos.entra(dados(Tipo.ALERGIA_ALIMENTAR, Alergeno.LEITE, null, null, "x", Situacao.INFORMADO, null))).isTrue();
        assertThat(CruzamentoDeAlergenos.entra(dados(Tipo.INTOLERANCIA, Alergeno.LACTOSE, null, null, null, Situacao.CONFIRMADO, Nivel.COM_CUIDADO))).isTrue();
        assertThat(CruzamentoDeAlergenos.entra(dados(Tipo.INTOLERANCIA, Alergeno.LACTOSE, null, null, null, Situacao.RESOLVIDO, null))).isFalse();
        assertThat(CruzamentoDeAlergenos.entra(dados(Tipo.INTOLERANCIA, Alergeno.LACTOSE, null, null, null, Situacao.DESCARTADO, null))).isFalse();
        assertThat(CruzamentoDeAlergenos.entra(dados(Tipo.ALERGIA_ALIMENTAR, Alergeno.LEITE, null, null, "x", Situacao.CONFIRMADO, Nivel.SO_INFORMAR))).isFalse();
        assertThat(CruzamentoDeAlergenos.entra(dados(Tipo.LESAO, null, null, null, null, Situacao.CONFIRMADO, null))).isFalse();
        assertThat(CruzamentoDeAlergenos.semAlerta(dados(Tipo.ALERGIA_ALIMENTAR, null, null, null, "Kiwi", Situacao.CONFIRMADO, null))).isTrue();
    }
}
