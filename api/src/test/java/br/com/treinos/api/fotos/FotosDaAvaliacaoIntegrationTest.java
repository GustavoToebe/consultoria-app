package br.com.treinos.api.fotos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import tools.jackson.databind.json.JsonMapper;

import java.awt.Color;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Fotos por vista da avaliação física: troca, fila de remoção, limite do dia e coleta parada. Só dados fictícios. */
@AutoConfigureMockMvc
class FotosDaAvaliacaoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private FotosDaAvaliacaoService fotos;
    @Autowired private FotoDaAvaliacaoRepository repositorio;
    @Autowired private FotoRemocaoRepositorio remocoes;
    @Autowired private FotosProperties propriedades;
    @Autowired private AlunoRepository alunos;
    @Autowired private PlatformTransactionManager transacoes;
    @Autowired private LimiteTentativas limite;
    @Autowired private FotosManutencao manutencao;

    private ApiDeTeste api;
    private tools.jackson.databind.JsonNode treinador;
    private UUID aluno;
    private UUID consultoria;
    private UUID avaliacao;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluno = api.criarAluno(treinador, "Fotos Fictício");
        consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluno);
        avaliacao = UUID.fromString(api.post("/alunos/" + aluno + "/avaliacoes-fisicas", treinador,
                Map.of("data", LocalDate.now(Fuso.BRASILIA).toString(), "medidas", Map.of("cintura", 80)), 200).get("id").asString());
    }

    private UUID enviar(FotosDaAvaliacaoService servico, VistaDaFoto vista, FotosDaAvaliacaoService.Destino destino) {
        return TenantContext.executarComo(consultoria,
                () -> servico.adicionar(aluno, vista, FotosDeTeste.jpeg(Color.RED), () -> destino));
    }

    private UUID enviar(VistaDaFoto vista) {
        return enviar(fotos, vista, FotosDaAvaliacaoService.Destino.avaliacao(avaliacao));
    }

    private List<UUID> guardadas() {
        return banco.queryForList("select id from avaliacao_foto where aluno_id = ?", UUID.class, aluno);
    }

    private int naFila(UUID objeto) {
        return banco.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, objeto);
    }

    @Test
    @SuppressWarnings("unchecked")
    void trocarComOBucketForaDoArMantemAFotoAnterior() {
        UUID antiga = enviar(VistaDaFoto.FRENTE);
        ArmazenamentoDeFotos foraDoAr = mock(ArmazenamentoDeFotos.class);
        doThrow(new IllegalStateException("fora do ar")).when(foraDoAr).gravar(any(), any());
        ObjectProvider<ArmazenamentoDeFotos> provedor = mock(ObjectProvider.class);
        when(provedor.getIfAvailable()).thenReturn(foraDoAr);
        var comFalha = new FotosDaAvaliacaoService(repositorio, remocoes, provedor, propriedades, alunos, transacoes, limite);

        assertThatThrownBy(() -> enviar(comFalha, VistaDaFoto.FRENTE, FotosDaAvaliacaoService.Destino.avaliacao(avaliacao)))
                .isInstanceOf(FotoException.class);
        assertThat(guardadas()).containsExactly(antiga);
        assertThat(naFila(antiga)).isZero();

        UUID nova = enviar(VistaDaFoto.FRENTE);
        assertThat(guardadas()).containsExactly(nova);
        assertThat(naFila(antiga)).isEqualTo(1);
    }

    @Test
    void oIdDaFotoNaoServeDeIdDeMidiaDoTreino() {
        assertThat(remocoes.ehIdDeFotoDeAtualizacao(enviar(VistaDaFoto.FRENTE))).isTrue();
    }

    @Test
    void oLimiteDoDiaContaEnviosENaoFotosGuardadas() {
        UUID primeira = enviar(VistaDaFoto.FRENTE);
        TenantContext.executarComo(consultoria, () -> fotos.remover(aluno, primeira, f -> true));
        for (int i = 1; i < FotosDaAvaliacaoService.POR_DIA; i++) {
            limite.fotoDaAvaliacaoCabe(aluno, FotosDaAvaliacaoService.POR_DIA);
        }
        assertThatThrownBy(() -> enviar(VistaDaFoto.FRENTE)).isInstanceOf(FotoException.class);
        assertThat(guardadas()).isEmpty();
    }

    @Test
    void fotoDeColetaNaoEnviadaExpiraNoPrazoDoConvite() throws Exception {
        UUID coleta = UUID.fromString(api.post("/alunos/" + aluno + "/coletas-de-avaliacao", treinador,
                Map.of("medidas", List.of("cintura"), "vistas", List.of("FRENTE", "COSTAS")), 200).get("id").asString());
        var destino = FotosDaAvaliacaoService.Destino.coleta(coleta);
        UUID parada = enviar(fotos, VistaDaFoto.FRENTE, destino);
        UUID recente = enviar(fotos, VistaDaFoto.COSTAS, destino);
        UUID daAvaliacao = enviar(VistaDaFoto.FRENTE);
        banco.update("update avaliacao_foto set criada_em = now() - interval '8 days' where id in (?, ?)", parada, daAvaliacao);

        manutencao.limparPendentesEAntigas();

        assertThat(guardadas()).containsExactlyInAnyOrder(recente, daAvaliacao);
        assertThat(naFila(parada)).isEqualTo(1);
    }
}
