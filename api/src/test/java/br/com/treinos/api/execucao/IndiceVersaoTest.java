package br.com.treinos.api.execucao;

import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.TipoDeSerie;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.SerieFeita;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.Cardio;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.PerfilPrescrito;
import br.com.treinos.api.treino.ConteudoTreino.PontoDaDivisao;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import br.com.treinos.api.treino.PedidoDoCardio;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** O tipo da série vira nome pela metodologia da versão: nunca o código cru, a não ser que o código não exista nela. */
class IndiceVersaoTest {

    private static String tipoDe(IndiceVersao indice, UUID serie) {
        return indice.serie(serie).orElseThrow().tipo();
    }

    @Test
    void usaOsNomesDaMetodologiaCopiadaNaVersao() {
        ApiDeTeste.TreinoDeTeste t = ApiDeTeste.treino();
        ConfiguracaoConsultoria padrao = ConfiguracaoConsultoria.padrao();
        List<TipoDeSerie> tipos = padrao.tipos().stream()
                .map(x -> x.codigo().equals("BACK_OFF")
                        ? new TipoDeSerie(x.codigo(), "  Recuo ", x.papel(), x.repeticoes(), x.cargaPadrao(), x.esforcoPadrao(),
                        x.regraPercentuais(), x.explicacao())
                        : x).toList();
        ConfiguracaoConsultoria propria = new ConfiguracaoConsultoria(tipos, padrao.tecnicas(), padrao.combinacoes(),
                padrao.arredondamentoKg(), "", "");
        IndiceVersao indice = new IndiceVersao(UUID.randomUUID(), t.conteudo()
                .comMetodologia(new ConteudoTreino.Metodologia(null, "Própria", propria)));
        assertThat(tipoDe(indice, t.fsUid())).isEqualTo("FS");
        assertThat(tipoDe(indice, t.wsUid())).isEqualTo("WS");
        assertThat(tipoDe(indice, t.backOffUid())).isEqualTo("Recuo");
        assertThat(indice.serie(t.wsUid()).orElseThrow().trabalho()).isTrue();
        // O papel vem da metodologia da versão (o app separa aquecimento e preparação dos totais).
        assertThat(indice.papel(t.fsUid())).isEqualTo("PREPARACAO");
        assertThat(indice.papel(t.wsUid())).isEqualTo("TRABALHO");
        assertThat(indice.papel(t.backOffUid())).isEqualTo("POS_TRABALHO");
    }

    @Test
    void feederSoDaXpDeRecordeAntesDoCorte() {
        ApiDeTeste.TreinoDeTeste t = ApiDeTeste.treino();
        IndiceVersao indice = new IndiceVersao(UUID.randomUUID(), t.conteudo());
        LocalDate corte = LocalDate.of(2026, 12, 25);
        assertThat(IndiceVersao.simplesParaXp(indice, t.fsUid(), corte.minusDays(1))).as("regra antiga").isTrue();
        assertThat(IndiceVersao.simplesParaXp(indice, t.fsUid(), corte)).as("regra nova").isFalse();
        assertThat(IndiceVersao.simplesParaXp(indice, t.wsUid(), corte.minusDays(1))).isTrue();
        assertThat(IndiceVersao.simplesParaXp(indice, t.wsUid(), corte)).isTrue();
        // Na dúvida (sem a versão ou sem a série nela) não dá XP, dos dois lados do corte.
        assertThat(IndiceVersao.simplesParaXp(null, t.wsUid(), corte.minusDays(1))).isFalse();
        assertThat(IndiceVersao.simplesParaXp(indice, UUID.randomUUID(), corte)).isFalse();
        // O recorde mostrado na tela não tem corte: feeder não entra.
        assertThat(IndiceVersao.simples(indice, t.fsUid(), true)).isFalse();
    }

    @Test
    void semMetodologiaNaVersaoUsaAPadraoECodigoDesconhecidoCaiNoProprioCodigo() {
        UUID desconhecida = UUID.randomUUID();
        UUID semTipo = UUID.randomUUID();
        UUID cardio = UUID.randomUUID();
        UUID ws = UUID.randomUUID();
        ExercicioPlano ex = new ExercicioPlano(UUID.randomUUID(), null, "Supino reto com barra", "LIVRE", null, null, true,
                "kg", List.of(Serie.de(ws, "WORKING", 3, 6, Carga.de("CARGA_TRABALHO")),
                Serie.de(desconhecida, "PIRAMIDE", 3, 6, null), Serie.de(semTipo, null, 3, 6, null)));
        ExercicioPlano esteira = new ExercicioPlano(UUID.randomUUID(), null, "Esteira", "CARDIO", null, null, null,
                "nenhuma", List.of(Serie.de(cardio, null, null, null, null).comCardio(new Cardio(30, null, null, null, null))));
        ConteudoTreino conteudo = new ConteudoTreino(null, null, List.of(
                new Sessao(UUID.randomUUID(), "Treino A", 1, "TREINO", null, null, null, List.of(ex, esteira))));
        IndiceVersao indice = new IndiceVersao(UUID.randomUUID(), conteudo);
        assertThat(indice.pedidoDoCardio(cardio)).isEqualTo(new PedidoDoCardio(1800, null));
        assertThat(indice.pedidoDoCardio(ws)).isNull();
        assertThat(tipoDe(indice, ws)).isEqualTo("WS");
        assertThat(tipoDe(indice, desconhecida)).isEqualTo("PIRAMIDE");
        assertThat(tipoDe(indice, semTipo)).isNull();
        assertThat(tipoDe(indice, cardio)).isEqualTo("Cardio");
        assertThat(indice.serie(cardio).orElseThrow().unidade()).isEqualTo("nenhuma");
        assertThat(indice.papel(ws)).isEqualTo("TRABALHO");
        assertThat(indice.papel(desconhecida)).as("código fora da metodologia").isNull();
        assertThat(indice.papel(semTipo)).isNull();
        assertThat(indice.papel(cardio)).isNull();
    }

    /** Pedido × feito: o perfil da série vale no lugar do do exercício, e o pedido é só da máquina do exercício do plano. */
    @Test
    void pesoPorPontoPedidoEhODaSerieOuODoExercicioENaoValeParaATroca() {
        List<PontoDaDivisao> doExercicio = List.of(new PontoDaDivisao("Em cima", 70), new PontoDaDivisao("Embaixo", 30));
        List<PontoDaDivisao> daSerie = List.of(new PontoDaDivisao("Em cima", 100), new PontoDaDivisao("Embaixo", 0));
        UUID uid = UUID.randomUUID();
        UUID exercicioId = UUID.randomUUID();
        UUID comum = UUID.randomUUID();
        UUID propria = UUID.randomUUID();
        UUID soRecado = UUID.randomUUID();
        ExercicioPlano ex = new ExercicioPlano(uid, exercicioId, "Remada", "MAQUINA", null, null, true, "kg", List.of(
                Serie.de(comum, "WORKING", 6, 8, null),
                Serie.de(propria, "WORKING", 6, 8, null).comPerfil(new PerfilPrescrito(daSerie, null)),
                Serie.de(soRecado, "WORKING", 6, 8, null).comPerfil(new PerfilPrescrito(null, "devagar"))))
                .comPerfil(new PerfilPrescrito(doExercicio, null));
        IndiceVersao indice = new IndiceVersao(UUID.randomUUID(), new ConteudoTreino(null, null, List.of(
                new Sessao(UUID.randomUUID(), "Treino A", 1, "TREINO", null, null, null, List.of(ex)))));

        assertThat(indice.divisaoPedida(comum, uid, exercicioId)).isEqualTo(doExercicio);
        assertThat(indice.divisaoPedida(propria, uid, exercicioId)).isEqualTo(daSerie);
        assertThat(indice.divisaoPedida(soRecado, uid, exercicioId)).as("a série trocou o pedido por um recado").isNull();
        assertThat(indice.divisaoPedida(comum, uid, UUID.randomUUID())).as("alternativa do dia").isNull();
    }

    /** O plano mudou no meio do dia: cada série mostra o pedido da versão em que foi feita. */
    @Test
    void duasVersoesNoMesmoDiaMostramCadaUmaOSeuPedido() {
        UUID sessao = UUID.randomUUID();
        UUID uid = UUID.randomUUID();
        UUID exercicioId = UUID.randomUUID();
        UUID primeira = UUID.randomUUID();
        UUID segunda = UUID.randomUUID();
        List<PontoDaDivisao> antes = List.of(new PontoDaDivisao("Em cima", 70), new PontoDaDivisao("Embaixo", 30));
        List<PontoDaDivisao> depois = List.of(new PontoDaDivisao("Em cima", 50), new PontoDaDivisao("Embaixo", 50));
        Map<UUID, IndiceVersao> indices = new HashMap<>();
        List<ExecucaoSerie> feitas = new ArrayList<>();
        for (List<PontoDaDivisao> pedido : List.of(antes, depois)) {
            UUID versao = UUID.randomUUID();
            ExercicioPlano ex = new ExercicioPlano(uid, exercicioId, "Remada", "MAQUINA", null, null, true, "kg", List.of(
                    Serie.de(primeira, "WORKING", 6, 8, null), Serie.de(segunda, "WORKING", 6, 8, null)))
                    .comPerfil(new PerfilPrescrito(pedido, null));
            indices.put(versao, new IndiceVersao(versao, new ConteudoTreino(null, null, List.of(
                    new Sessao(sessao, "Treino A", 1, "TREINO", null, null, null, List.of(ex))))));
            ExecucaoSerie e = new ExecucaoSerie();
            Map.of("planoVersaoId", versao, "sessaoUid", sessao, "exercicioUid", uid, "exercicioId", exercicioId,
                    "serieUid", pedido.equals(antes) ? primeira : segunda, "data", LocalDate.of(2026, 12, 31))
                    .forEach((campo, valor) -> ReflectionTestUtils.setField(e, campo, valor));
            feitas.add(e);
        }

        assertThat(HistoricoService.agrupar(feitas, indices, Map.of(), Map.of(), true, x -> null, x -> null).get(0).sessoes().get(0)
                .exercicios().get(0).series()).extracting(SerieFeita::divisaoPedida).containsExactly(antes, depois);
    }
}
