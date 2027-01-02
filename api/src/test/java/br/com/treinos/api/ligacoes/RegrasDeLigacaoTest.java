package br.com.treinos.api.ligacoes;

import br.com.treinos.api.ligacoes.RegrasDeLigacao.Ligacao;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class RegrasDeLigacaoTest {

    private static final UUID SUPINO = UUID.randomUUID();
    private static final UUID OUTRO = UUID.randomUUID();
    private static final UUID A = UUID.randomUUID();
    private static final UUID B = UUID.randomUUID();

    private static ExercicioPlano ex(UUID uid, UUID id, String nome, String modalidade) {
        return new ExercicioPlano(uid, id, nome, modalidade, null, null, null, "kg", List.of());
    }

    private static ConteudoTreino treino(ExercicioPlano... exercicios) {
        return new ConteudoTreino(null, null, List.of(new Sessao(UUID.randomUUID(), "A", null, "TREINO", null, null, null,
                Arrays.asList(exercicios), null)));
    }

    private static Ligacao ligacao(String nome, boolean cardio, UUID exercicioId) {
        return new Ligacao(UUID.randomUUID(), RegrasDeLigacao.chave(nome), cardio, exercicioId, true);
    }

    private static List<UUID> ids(ConteudoTreino c) {
        return c.todasAsSessoes().getFirst().exerciciosOuVazio().stream().map(ExercicioPlano::exercicioId).toList();
    }

    @Test
    void preencheSoOItemSemIdComOMesmoNomeEMesmoTipo() {
        ConteudoTreino c = treino(ex(A, null, "  Supino  RETO c/ barra ", null), ex(B, OUTRO, "Supino reto c/ barra", null),
                ex(UUID.randomUUID(), null, "Supino reto c/ barra", "CARDIO"), ex(UUID.randomUUID(), null, "Remada", null));

        ConteudoTreino ligado = RegrasDeLigacao.aplicar(c, List.of(ligacao("Supino reto c/ barra", false, SUPINO)));

        assertThat(ids(ligado)).containsExactly(SUPINO, OUTRO, null, null);
        // Só o id muda: nome e o resto são os do treinador.
        assertThat(ligado.todasAsSessoes().getFirst().exerciciosOuVazio().getFirst().nome()).isEqualTo("  Supino  RETO c/ barra ");
    }

    @Test
    void semLigacaoAtivaOConteudoEhOMesmo() {
        ConteudoTreino c = treino(ex(A, null, "Supino", null));
        Ligacao desfeita = new Ligacao(UUID.randomUUID(), "supino", false, SUPINO, false);

        assertThat(RegrasDeLigacao.aplicar(c, List.of(desfeita))).isSameAs(c);
        assertThat(RegrasDeLigacao.aplicar(c, List.of())).isSameAs(c);
    }

    @Test
    void aoSalvarTiraOIdQueVeioDaLigacaoEGuardaOQueOTreinadorEscolheu() {
        List<Ligacao> ligacoes = List.of(ligacao("Supino", false, SUPINO));
        ConteudoTreino atual = treino(ex(A, null, "Supino", null), ex(B, SUPINO, "Supino", null));
        // O editor devolve o que recebeu (A), B já tinha o id gravado, o terceiro trocou de nome e o quarto, de exercício.
        ConteudoTreino novo = treino(ex(A, SUPINO, "Supino", null), ex(B, SUPINO, "Supino", null),
                ex(UUID.randomUUID(), SUPINO, "Supino inclinado", null), ex(UUID.randomUUID(), OUTRO, "Supino", null));

        assertThat(ids(RegrasDeLigacao.retirar(novo, atual, ligacoes))).containsExactly(null, SUPINO, SUPINO, OUTRO);
    }

    @Test
    void noModeloODesfazerTiraSoOQueALigacaoMarcou() {
        Ligacao ligacao = ligacao("Supino", false, SUPINO);
        // A já tinha o exercício escolhido; B e o sem uid só têm o nome digitado.
        ConteudoTreino c = treino(ex(A, SUPINO, "Supino", null), ex(B, null, "Supino", null), ex(null, null, "Supino", null));
        List<UUID> marcados = new ArrayList<>();

        ConteudoTreino ligado = RegrasDeLigacao.marcar(c, ligacao, marcados);

        assertThat(ids(ligado)).containsExactly(SUPINO, SUPINO, SUPINO);
        assertThat(marcados).hasSize(2).contains(B).doesNotContain(A).doesNotContainNull();
        assertThat(ids(RegrasDeLigacao.desmarcar(ligado, ligacao, marcados))).containsExactly(SUPINO, null, null);
    }

    @Test
    void nomeSemLigacaoSoParaItemSemIdComNome() {
        assertThat(RegrasDeLigacao.nomeSemLigacao(ex(A, null, "Agachamento", null)))
                .isEqualTo(new RegrasDeLigacao.Nome("agachamento", false));
        assertThat(RegrasDeLigacao.nomeSemLigacao(ex(A, SUPINO, "Agachamento", null))).isNull();
        assertThat(RegrasDeLigacao.nomeSemLigacao(ex(A, null, "  ", null))).isNull();
        assertThat(RegrasDeLigacao.nomeSemLigacao(ex(A, null, null, null))).isNull();
    }
}
