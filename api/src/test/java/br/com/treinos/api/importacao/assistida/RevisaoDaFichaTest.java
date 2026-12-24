package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.importacao.assistida.ImportacaoAssistidaDtos.GrupoImportavel;
import br.com.treinos.api.importacao.assistida.ImportacaoAssistidaDtos.RevisaoSalva;
import br.com.treinos.api.importacao.assistida.ia.ResultadoInterpretacao.PropostaResposta;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Regras da revisão por páginas: hash da prévia, respostas divergentes, anonimização e anamnese sem ligação. */
class RevisaoDaFichaTest {

    private final JsonMapper json = JsonMapper.builder().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
            .build();

    private GrupoImportavel grupo(String campos) {
        return json.readValue("{\"id\":\"grupo-1\",\"nomeDetectado\":\"Aluna Teste\",\"destino\":\"CRIAR_ALUNO\","
                + "\"estado\":\"PRONTO\"" + campos + "}", GrupoImportavel.class);
    }

    private GrupoImportavel comResposta(String resposta) {
        return grupo(",\"anamnese\":[{\"pergunta\":\"Fuma?\",\"resposta\":\"" + resposta + "\"}]");
    }

    @Test
    void hashDaPreviaMudaComAAnamneseEComAAvaliacao() {
        ImportacaoSessao sessao = new ImportacaoSessao(UUID.randomUUID());
        sessao.atualizarEstado("REVISANDO");
        String base = HashPreviaImportacao.calcular(sessao, List.of(comResposta("Não")));
        assertThat(HashPreviaImportacao.calcular(sessao, List.of(comResposta("Sim")))).isNotEqualTo(base);
        assertThat(HashPreviaImportacao.calcular(sessao, List.of(grupo(
                ",\"avaliacoes\":[{\"data\":\"2026-03-10\",\"medidas\":{\"cintura\":80}}]"))))
                .isNotEqualTo(HashPreviaImportacao.calcular(sessao, List.of(grupo(
                        ",\"avaliacoes\":[{\"data\":\"2026-03-10\",\"medidas\":{\"cintura\":81}}]"))));
    }

    @Test
    void respostaDiferenteImpedeAJuncaoSozinhaEAvisaNaManual() {
        GrupoImportavel nao = comResposta("Não");
        GrupoImportavel sim = comResposta("Sim");
        assertThat(ImportacaoAssistidaService.conflitam(nao, sim)).isTrue();
        assertThat(ImportacaoAssistidaService.conflitam(nao, comResposta("nao"))).isFalse();

        GrupoImportavel junto = ImportacaoAssistidaService.juntar(nao, sim);
        assertThat(junto.anamnese()).extracting(PropostaResposta::resposta).containsExactly("Não");
        assertThat(junto.avisos()).containsExactly(ImportacaoAssistidaService.AVISO_DE_RESPOSTAS);
    }

    @Test
    void anonimizarTiraCandidatoPaginasERevisaoSalvaNoMesmoPasso() {
        UUID aluno = UUID.randomUUID();
        GrupoImportavel g = grupo(",\"candidatos\":[{\"alunoId\":\"" + aluno + "\",\"nome\":\"Aluna Teste\",\"motivo\":\"NOME\"}],"
                + "\"paginas\":[{\"arquivoId\":\"" + UUID.randomUUID() + "\",\"lido\":{\"id\":\"grupo-1\","
                + "\"alunoExistenteId\":\"" + aluno + "\"}}]");
        ImportacaoSessao sessao = new ImportacaoSessao(UUID.randomUUID());
        SessaoJson.gravarGrupos(json, sessao, List.of(g));
        SessaoJson.gravarRevisaoSalva(json, sessao, new RevisaoSalva(List.of("grupo-1"), null, null, null));
        ImportacaoSessaoRepository sessoes = mock(ImportacaoSessaoRepository.class);
        when(sessoes.findAll()).thenReturn(List.of(sessao));

        new ImportacaoAssistidaDoAluno(sessoes, mock(ImportacaoArquivoRepository.class), json).apagarDoAluno(aluno);

        GrupoImportavel depois = SessaoJson.grupos(json, sessao).getFirst();
        assertThat(depois.candidatos()).isEmpty();
        assertThat(depois.paginas()).isEmpty();
        assertThat(SessaoJson.revisaoSalva(json, sessao)).isNull();
    }

    @Test
    void semLigacaoAsRespostasContamComoIgnoradas() {
        FichaImportada ficha = new FichaImportada(null, null, null, null, null, null, json);
        assertThat(ficha.gravarAnamnese(List.of(new PropostaResposta("Fuma?", "Não")), null, UUID.randomUUID(),
                UUID.randomUUID())).containsExactly(0, 1);
    }
}
