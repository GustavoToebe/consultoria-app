package br.com.treinos.api.push;

import br.com.treinos.api.push.PushDoExpo.Grupo;
import br.com.treinos.api.push.PushDoExpo.Mensagem;
import br.com.treinos.api.push.PushRepositorio.Reservado;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Regras do push que não precisam de banco nem de servidor: o corte das chamadas ao Expo e o endereço exigido. */
class PushUnitarioTest {

    private static Grupo grupo(int tokens) {
        Reservado envio = new Reservado(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), 0);
        List<String> lista = new ArrayList<>();
        for (int i = 0; i < tokens; i++) {
            lista.add("ExponentPushToken[" + UUID.randomUUID() + "]");
        }
        return new Grupo(envio, lista, TipoDePush.COMPROMISSO.corpo());
    }

    @Test
    void asMensagensDeUmMesmoEnvioNuncaSeparamEntreDuasChamadas() {
        // 98 envios de 1 mensagem e depois um de 5: 98 + 5 passa de 100, então o de 5 vai inteiro para a chamada seguinte.
        List<Grupo> grupos = new ArrayList<>(Stream.generate(() -> grupo(1)).limit(98).toList());
        Grupo cinco = grupo(5);
        grupos.add(cinco);
        grupos.add(grupo(1));

        List<List<Mensagem>> chamadas = PushDoExpo.emChamadas(grupos);

        assertThat(chamadas).hasSize(2);
        assertThat(chamadas).allSatisfy(c -> assertThat(c.size()).isLessThanOrEqualTo(ExpoCliente.MAXIMO_POR_CHAMADA));
        assertThat(chamadas.get(0)).hasSize(98);
        assertThat(chamadas.get(1)).hasSize(6);
        // Cada envio aparece em uma chamada só.
        for (Grupo g : grupos) {
            long chamadasDoEnvio = chamadas.stream().filter(c -> c.stream().anyMatch(m -> m.envio().equals(g.envio()))).count();
            assertThat(chamadasDoEnvio).isEqualTo(1);
        }
        assertThat(chamadas.stream().mapToInt(List::size).sum()).isEqualTo(98 + 5 + 1);
    }

    @Test
    void cabeNoLimiteExatoSemAbrirOutraChamada() {
        List<Grupo> grupos = Stream.generate(() -> grupo(5)).limit(20).toList();
        assertThat(PushDoExpo.emChamadas(grupos)).hasSize(1).first().satisfies(c -> assertThat(c).hasSize(100));
        assertThat(PushDoExpo.emChamadas(List.of())).isEmpty();
    }

    @Test
    void ligadoExigeHttpsMenosParaOServidorLocalDeMentira() {
        assertThatThrownBy(() -> new PushProperties(true, "http://exp.host/--/api/v2/push/send", "", null, null))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("https");
        assertThatThrownBy(() -> new PushProperties(true, "ftp://exp.host/push", "", null, null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new PushProperties(true, "isto nao e um endereco", "", null, null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatCode(() -> new PushProperties(true, "https://exp.host/--/api/v2/push/send", "", null, null)).doesNotThrowAnyException();
        assertThatCode(() -> new PushProperties(true, null, "", null, null)).as("o padrão é https").doesNotThrowAnyException();
        assertThatCode(() -> new PushProperties(true, "http://127.0.0.1:8099/push/send", "", null, null)).doesNotThrowAnyException();
        assertThatCode(() -> new PushProperties(true, "http://localhost:8099/push/send", "", null, null)).doesNotThrowAnyException();
        // Desligado, o endereço não é conferido (a chave desligada não usa o Expo).
        assertThatCode(() -> new PushProperties(false, "http://exp.host/push", "", null, null)).doesNotThrowAnyException();
    }

    @Test
    void oEnderecoRecusadoNaoVazaOTokenDeAcesso() {
        assertThatThrownBy(() -> new PushProperties(true, "http://exp.host/push", "segredo-de-teste-xyz", null, null))
                .satisfies(e -> assertThat(e.getMessage()).doesNotContain("segredo-de-teste-xyz"));
        assertThat(new PushProperties(true, "https://exp.host/push", "segredo-de-teste-xyz", null, null).toString())
                .doesNotContain("segredo-de-teste-xyz");
    }

    @Test
    void oCorpoDaAtencaoLevaSoOPrimeiroNomeESemNomeUtilizavelCaiNoGenerico() {
        assertThat(TipoDePush.corpoDaAtencao("Ana Fictícia Souza")).isEqualTo("Novo ponto de atenção: Ana. Abra o app para ver.");
        assertThat(TipoDePush.corpoDaAtencao("  Bia  ")).isEqualTo("Novo ponto de atenção: Bia. Abra o app para ver.");
        assertThat(TipoDePush.corpoDaAtencao("Ana\tSouza")).isEqualTo("Novo ponto de atenção: Ana. Abra o app para ver.");
        assertThat(TipoDePush.corpoDaAtencao(null)).isEqualTo("Novo ponto de atenção. Abra o app para ver.");
        assertThat(TipoDePush.corpoDaAtencao("   ")).isEqualTo("Novo ponto de atenção. Abra o app para ver.");
        assertThat(TipoDePush.ATUALIZACAO_ATENCAO.corpo()).isEqualTo("Novo ponto de atenção. Abra o app para ver.");
    }

    @Test
    void notaNoTreinoLevaPrimeiroNomeEExercicioCortadosENuncaANota() {
        assertThat(TipoDePush.NOTA_NO_TREINO.titulo()).isEqualTo("Nota no treino");
        assertThat(TipoDePush.NOTA_NO_TREINO.paraMembro()).isTrue();
        assertThat(TipoDePush.ATUALIZACAO_ATENCAO.paraMembro()).isTrue();
        assertThat(TipoDePush.COMPROMISSO.paraMembro()).isFalse();
        assertThat(TipoDePush.PLANO_LIBERADO.paraMembro()).isFalse();
        assertThat(TipoDePush.corpoDaNota("Ana Fictícia Souza", "Agachamento livre")).isEqualTo("Ana escreveu uma nota em Agachamento livre");
        assertThat(TipoDePush.corpoDaNota("  Bia  ", "  Supino   reto \n inclinado ")).isEqualTo("Bia escreveu uma nota em Supino reto inclinado");
        assertThat(TipoDePush.corpoDaNota(null, "Remada")).isEqualTo("Um aluno escreveu uma nota em Remada");
        assertThat(TipoDePush.corpoDaNota("   ", null)).isEqualTo("Um aluno escreveu uma nota em um exercício");
        assertThat(TipoDePush.corpoDaNota("Ana", " ")).isEqualTo("Ana escreveu uma nota em um exercício");
        assertThat(TipoDePush.NOTA_NO_TREINO.corpo()).isEqualTo("Um aluno escreveu uma nota em um exercício");
        // Corte em 40 caracteres (por ponto de código, sem partir um par substituto), no nome e no exercício.
        assertThat(TipoDePush.corpoDaNota("A".repeat(60), "E".repeat(60)))
                .isEqualTo("A".repeat(40) + " escreveu uma nota em " + "E".repeat(40));
        String haltere = new String(Character.toChars(0x1F3CB));
        assertThat(TipoDePush.corpoDaNota("Ana", haltere.repeat(50))).isEqualTo("Ana escreveu uma nota em " + haltere.repeat(40));
    }

    @Test
    void avisosDeNotaDoMesmoResponsavelSaemJuntosComLiderEstavelEOsOutrosFicamDeFora() {
        UUID consultoria = UUID.randomUUID();
        UUID responsavel = UUID.randomUUID();
        UUID outro = UUID.randomUUID();
        PushRepositorio.Reservado a = new PushRepositorio.Reservado(UUID.fromString("00000000-0000-0000-0000-00000000000a"), consultoria, responsavel, 0, TipoDePush.NOTA_NO_TREINO);
        PushRepositorio.Reservado b = new PushRepositorio.Reservado(UUID.fromString("00000000-0000-0000-0000-00000000000b"), consultoria, responsavel, 0, TipoDePush.NOTA_NO_TREINO);
        PushRepositorio.Reservado deOutro = new PushRepositorio.Reservado(UUID.randomUUID(), consultoria, outro, 0, TipoDePush.NOTA_NO_TREINO);
        PushRepositorio.Reservado compromisso = new PushRepositorio.Reservado(UUID.randomUUID(), consultoria, responsavel, 0, TipoDePush.COMPROMISSO);

        var juntos = PushDoExpo.juntar(List.of(b, deOutro, compromisso, a));

        // Só o grupo de 2 ou mais do mesmo responsável; o líder é o de menor id, qualquer que seja a ordem do lote.
        assertThat(juntos).containsOnlyKeys(a.id());
        assertThat(juntos.get(a.id())).containsExactly(a, b);
        assertThat(PushDoExpo.juntar(List.of(a, deOutro, compromisso))).isEmpty();
        assertThat(TipoDePush.corpoDeVariasNotas(2)).isEqualTo("2 alunos escreveram notas no treino");
        assertThat(TipoDePush.corpoDeVariasNotas(7)).isEqualTo("7 alunos escreveram notas no treino");
    }

    @Test
    void lembreteDiarioEhGenericoDoNomeAoCodigo() {
        TipoDePush t = TipoDePush.LEMBRETE_DIARIO;
        assertThat(t.titulo()).isEqualTo("Lembrete diário");
        assertThat(t.corpo()).isEqualTo("Lembrete: registre seu dia no app");
        assertThat(t.codigoNoApp()).isEqualTo("registro");
        assertThat(t.paraMembro()).isFalse();
        assertThat((t.name() + " " + t.titulo() + " " + t.corpo() + " " + t.codigoNoApp()).toLowerCase(java.util.Locale.ROOT))
                .doesNotContain("ciclo", "menstr", "saude", "saúde", "sintoma", "fluxo", "colica", "cólica", "período");
    }

    /** Item 4 do Gustavo (ciclo): nenhum push fala de ciclo menstrual, nem o título, nem o corpo, nem o de atenção com nome. */
    @Test
    void nenhumTextoDePushFalaDeCiclo() {
        List<String> textos = new ArrayList<>();
        for (TipoDePush t : TipoDePush.values()) {
            textos.add(t.titulo());
            textos.add(t.corpo());
        }
        textos.add(TipoDePush.corpoDaAtencao("Ana"));
        for (String texto : textos) {
            String normal = java.text.Normalizer.normalize(texto, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                    .toLowerCase(java.util.Locale.ROOT);
            assertThat(normal).as(texto).doesNotContain("ciclo").doesNotContain("menstru").doesNotContain("fase").doesNotContain("tpm");
        }
    }

    /** Relógio que o teste avança. */
    private static final class RelogioDeTeste extends java.time.Clock {
        private java.time.Instant agora = java.time.Instant.parse("2026-11-04T12:00:00Z");

        @Override
        public java.time.ZoneId getZone() {
            return java.time.ZoneOffset.UTC;
        }

        @Override
        public java.time.Clock withZone(java.time.ZoneId zona) {
            return this;
        }

        @Override
        public java.time.Instant instant() {
            return agora;
        }
    }

    @Test
    void aNovaTentativaVaiSoAosAparelhosQueAindaNaoReceberam() {
        EntreguesNoEnvio entregues = new EntreguesNoEnvio(new RelogioDeTeste());
        UUID envio = UUID.randomUUID();
        UUID outroEnvio = UUID.randomUUID();
        List<String> tokens = List.of("ExponentPushToken[aaaaaaaa]", "ExponentPushToken[bbbbbbbb]", "ExponentPushToken[cccccccc]");

        assertThat(entregues.semReceber(envio, tokens)).as("sem entrega anterior, vai a todos").isEqualTo(tokens);
        entregues.recebeu(envio, tokens.get(0));
        entregues.recebeu(envio, tokens.get(2));
        assertThat(entregues.semReceber(envio, tokens)).containsExactly(tokens.get(1));
        assertThat(entregues.semReceber(outroEnvio, tokens)).as("cada envio tem a sua memória").isEqualTo(tokens);

        entregues.recebeu(envio, tokens.get(1));
        assertThat(entregues.semReceber(envio, tokens)).isEmpty();
        entregues.esquecer(envio);
        assertThat(entregues.semReceber(envio, tokens)).as("concluído: nada a filtrar").isEqualTo(tokens);
        assertThat(entregues.emAndamento()).isZero();
    }

    @Test
    void aMemoriaDoEnvioSaiDepoisDaValidadeDoPendente() {
        RelogioDeTeste relogio = new RelogioDeTeste();
        EntreguesNoEnvio entregues = new EntreguesNoEnvio(relogio);
        UUID antigo = UUID.randomUUID();
        UUID recente = UUID.randomUUID();
        entregues.recebeu(antigo, "ExponentPushToken[aaaaaaaa]");
        relogio.agora = relogio.agora.plus(java.time.Duration.ofHours(5));
        entregues.recebeu(recente, "ExponentPushToken[bbbbbbbb]");
        relogio.agora = relogio.agora.plus(java.time.Duration.ofHours(2));

        entregues.esquecerAntigos(java.time.Duration.ofHours(PushDoExpo.HORAS_DE_VALIDADE));

        assertThat(entregues.emAndamento()).isEqualTo(1);
        assertThat(entregues.semReceber(recente, List.of("ExponentPushToken[bbbbbbbb]"))).isEmpty();
    }

    @Test
    void corposDoFinanceiroComPrimeiroNomeSingularSemNomeEAgrupados() {
        assertThat(TipoDePush.corpoDaCobrancaAtrasada("  Ana Maria Fictícia ", 1)).isEqualTo("Ana está com o pagamento atrasado há 1 dia.");
        assertThat(TipoDePush.corpoDaCobrancaAtrasada("Ana", 12)).isEqualTo("Ana está com o pagamento atrasado há 12 dias.");
        assertThat(TipoDePush.corpoDaCobrancaAtrasada(null, null)).isEqualTo("Um aluno não pagou depois do último lembrete.");
        assertThat(TipoDePush.corpoDoAcessoPausado("Bia Fictícia")).isEqualTo("O acesso de Bia foi pausado por atraso no pagamento.");
        assertThat(TipoDePush.corpoDoAcessoPausado(" ")).isEqualTo("O acesso de um aluno foi pausado por atraso no pagamento.");
        assertThat(TipoDePush.COBRANCA_ATRASADA.corpoDeVarios(3)).isEqualTo("3 avisos de pagamento atrasado. Abra o app para ver.");
        assertThat(TipoDePush.ACESSO_PAUSADO.corpoDeVarios(2)).isEqualTo("2 alunos tiveram o acesso pausado por atraso.");
        assertThat(Stream.of(TipoDePush.values()).filter(TipoDePush::doFinanceiro))
                .containsExactlyInAnyOrder(TipoDePush.COBRANCA_ATRASADA, TipoDePush.ACESSO_PAUSADO);
    }
}
