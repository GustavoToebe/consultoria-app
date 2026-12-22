package br.com.treinos.api.comunidade;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.*;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ComunidadeServiceTest {

    @Mock private ComunidadeAulaRepository aulas;
    @Mock private ComunidadeAulaComentarioRepository aulaComentarios;
    @Mock private ComunidadeMuralPostRepository muralPosts;
    @Mock private ComunidadeMuralReacaoRepository muralReacoes;
    @Mock private ComunidadeMuralComentarioRepository muralComentarios;
    @Mock private ConquistaAlunoRepository conquistas;
    @Mock private ConquistaGravacao gravacao;
    @Mock private AlunoRepository alunos;
    @Mock private SessaoConcluidaRepository sessoes;
    @Mock private UsuarioRepository usuarios;
    @Mock private ComunidadeMuralFotoRepository fotos;
    @Mock private ComunidadeMuralDenunciaRepository denuncias;
    @Mock private ConfiguracaoDaComunidadeService configuracao;
    @Mock private ReacoesDoMuralService reacoes;
    @Mock private EnquetesDoMuralService enquetes;
    @Mock private CapasDaComunidadeService capas;
    @Mock private XpService xp;
    @Mock private ComunidadePodRepository pods;
    @Mock private PlaylistsService playlists;
    @Mock private DesafiosService desafios;

    private ComunidadeService service;
    private final UUID consultoriaId = UUID.randomUUID();
    private final UUID usuarioId = UUID.randomUUID();
    private final UUID alunoId = UUID.randomUUID();
    private UsuarioAutenticado eu;

    @BeforeEach
    void setUp() {
        service = new ComunidadeService(aulas, aulaComentarios, muralPosts, muralReacoes, muralComentarios,
                conquistas, gravacao, alunos, sessoes, usuarios, fotos, denuncias, configuracao, reacoes, enquetes, capas, xp,
                new PostsVisiveisDoMural(muralPosts, alunos), pods, playlists, desafios);
        eu = new UsuarioAutenticado(usuarioId, consultoriaId, "ALUNO", alunoId);
    }

    private CriarAulaRequest aula(String video, UUID capaId) {
        return new CriarAulaRequest("Aulão de Periodização", "Descrição", video, null, true, capaId);
    }

    private static CriarPostRequest post(String tipo, String texto, String videoUrl) {
        return new CriarPostRequest(tipo, texto, videoUrl, null, null, null, null, null, null);
    }

    @Test
    void nomeDaColecaoSemEspacosNasPontasNemRepetidosEVazioOuLongoDa422NoCampo() {
        assertThat(PlaylistsService.nomeLimpo("  Mobilidade   de  ombro ")).isEqualTo("Mobilidade de ombro");
        for (String ruim : java.util.Arrays.asList(null, "", "   ", "x".repeat(61))) {
            assertThatThrownBy(() -> PlaylistsService.nomeLimpo(ruim))
                    .isInstanceOfSatisfying(ValidacaoException.class, e -> {
                        assertThat(e.getProblemas()).hasSize(1);
                        assertThat(e.getProblemas().get(0).field()).isEqualTo("nome");
                    });
        }
        assertThat(PlaylistsService.nomeLimpo("y".repeat(60))).hasSize(60);
    }

    @Test
    void criarAulaSemPlaylistNaoTravaNadaECriarComPlaylistInvalidaNaoGrava() {
        service.criarAula(aula("https://youtube.com/watch?v=123", null));
        verify(playlists).posicaoNoFim(null);

        UUID playlistId = UUID.randomUUID();
        when(playlists.posicaoNoFim(playlistId)).thenThrow(new ValidacaoException("Dados inválidos.", "COMUNIDADE_INVALIDA",
                List.of(new br.com.plataforma.comum.web.ApiError.FieldError("playlistId", "Coleção não encontrada."))));
        CriarAulaRequest comPlaylist = new CriarAulaRequest("Aulão", null, "https://youtube.com/watch?v=123", playlistId, true, null);
        assertThatThrownBy(() -> service.criarAula(comPlaylist)).isInstanceOfSatisfying(ValidacaoException.class,
                e -> assertThat(e.getProblemas().get(0).field()).isEqualTo("playlistId"));
        verify(aulas, times(1)).saveAndFlush(any());
    }

    @Test
    void criarAulaComLinksHttps() {
        AulaResumo resumo = service.criarAula(aula("https://youtube.com/watch?v=123", null));

        assertThat(resumo.titulo()).isEqualTo("Aulão de Periodização");
        assertThat(resumo.videoUrl()).isEqualTo("https://youtube.com/watch?v=123");
        verify(aulas).saveAndFlush(any(ComunidadeAula.class));
    }

    @Test
    void linkForaDoHttpsDa422NoCampoESemGravar() {
        for (String ruim : List.of("javascript:alert(1)", "http://exemplo.test/v", "ftp://exemplo.test/v", "https://u:s@exemplo.test/v")) {
            assertThatThrownBy(() -> service.criarAula(aula(ruim, null)))
                    .isInstanceOfSatisfying(ValidacaoException.class, e -> {
                        assertThat(e.getProblemas()).hasSize(1);
                        assertThat(e.getProblemas().get(0).field()).isEqualTo("videoUrl");
                        assertThat(e.getMessage()).doesNotContain(ruim);
                    });
        }
        verify(aulas, never()).saveAndFlush(any());
    }

    @Test
    void criarPostGravaComNomeDoUsuarioEVideoSoHttpsDaEquipe() {
        Usuario usuario = mock(Usuario.class);
        when(usuario.getNome()).thenReturn("Aluno Fictício");
        when(usuarios.findById(usuarioId)).thenReturn(Optional.of(usuario));

        MuralPostResponse post = service.criarPostMural(post(null, "Treino concluído hoje!", null), eu);

        assertThat(post.texto()).isEqualTo("Treino concluído hoje!");
        assertThat(post.autorNome()).isEqualTo("Aluno Fictício");
        verify(muralPosts).saveAndFlush(any(ComunidadeMuralPost.class));

        assertThat(post.tipo()).isEqualTo("CONVERSA");
        UsuarioAutenticado equipe = new UsuarioAutenticado(UUID.randomUUID(), consultoriaId, "TREINADOR", null);
        assertThatThrownBy(() -> service.criarPostMural(post("VIDEO", "Oi", "http://exemplo.test/v"), equipe))
                .isInstanceOfSatisfying(ValidacaoException.class, e -> {
                    assertThat(e.getProblemas().get(0).field()).isEqualTo("videoUrl");
                    assertThat(e.getMessage()).doesNotContain("exemplo.test");
                });
        // Aluno não publica vídeo nem aviso, e só vídeo leva link.
        for (String tipo : List.of("VIDEO", "AVISO", "NAO_EXISTE")) {
            assertThatThrownBy(() -> service.criarPostMural(post(tipo, "Oi", null), eu))
                    .isInstanceOfSatisfying(ValidacaoException.class,
                            e -> assertThat(e.getProblemas().get(0).field()).isEqualTo("tipo"));
        }
        assertThatThrownBy(() -> service.criarPostMural(post("DUVIDA", "Oi", "https://exemplo.test/v"), eu))
                .isInstanceOfSatisfying(ValidacaoException.class,
                        e -> assertThat(e.getProblemas().get(0).field()).isEqualTo("videoUrl"));
        verify(muralPosts, times(1)).saveAndFlush(any());
    }

    @Test
    void postDeOutraConsultoriaOuOcultoDa404EntraNadaNoBanco() {
        UUID deOutra = UUID.randomUUID();
        UUID oculto = UUID.randomUUID();
        ComunidadeMuralPost postOculto = mock(ComunidadeMuralPost.class);
        when(postOculto.isOculto()).thenReturn(true);
        when(muralPosts.findById(deOutra)).thenReturn(Optional.empty());
        when(muralPosts.findById(oculto)).thenReturn(Optional.of(postOculto));

        for (UUID id : List.of(deOutra, oculto)) {
            assertThatThrownBy(() -> service.adicionarComentarioMural(id, "Oi", eu)).isInstanceOf(NaoEncontradoException.class);
            assertThatThrownBy(() -> service.listarComentariosMural(id, eu, null, null)).isInstanceOf(NaoEncontradoException.class);
            assertThatThrownBy(() -> service.fixarPost(id, eu)).isInstanceOf(NaoEncontradoException.class);
        }
        verify(muralComentarios, never()).saveAndFlush(any());
    }

    @Test
    void moderacaoDeRecursoInexistenteDa404EmVezDe204Mudo() {
        UUID id = UUID.randomUUID();
        when(muralPosts.findById(id)).thenReturn(Optional.empty());
        when(muralComentarios.findById(id)).thenReturn(Optional.empty());
        when(aulaComentarios.findById(id)).thenReturn(Optional.empty());
        when(aulas.findById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.moderarPost(id, eu)).isInstanceOf(NaoEncontradoException.class);
        assertThatThrownBy(() -> service.moderarComentarioMural(id, eu)).isInstanceOf(NaoEncontradoException.class);
        assertThatThrownBy(() -> service.excluirComentarioAula(id)).isInstanceOf(NaoEncontradoException.class);
        assertThatThrownBy(() -> service.excluirAula(id)).isInstanceOf(NaoEncontradoException.class);
        verify(aulas, never()).delete(any());
    }

    @Test
    void comentarAulaExigeAulaDaConsultoriaEPublicadaParaOAluno() {
        UUID deOutra = UUID.randomUUID();
        UUID rascunho = UUID.randomUUID();
        ComunidadeAula aulaRascunho = mock(ComunidadeAula.class);
        when(aulaRascunho.isPublicada()).thenReturn(false);
        when(aulas.findById(deOutra)).thenReturn(Optional.empty());
        when(aulas.findById(rascunho)).thenReturn(Optional.of(aulaRascunho));

        assertThatThrownBy(() -> service.adicionarComentarioAula(deOutra, "Dúvida", eu)).isInstanceOf(NaoEncontradoException.class);
        assertThatThrownBy(() -> service.adicionarComentarioAula(rascunho, "Dúvida", eu)).isInstanceOf(NaoEncontradoException.class);
        assertThatThrownBy(() -> service.listarComentariosAula(rascunho, eu, null, null)).isInstanceOf(NaoEncontradoException.class);
        verify(aulaComentarios, never()).saveAndFlush(any());

        // A equipe enxerga o rascunho da própria consultoria.
        UsuarioAutenticado equipe = new UsuarioAutenticado(usuarioId, consultoriaId, "TREINADOR", null);
        when(usuarios.findById(usuarioId)).thenReturn(Optional.empty());
        service.adicionarComentarioAula(rascunho, "Resposta", equipe);
        verify(aulaComentarios).saveAndFlush(any(ComunidadeAulaComentario.class));
    }

    @Test
    void rankingDevolveSoAPosicaoDoProprioAluno() {
        when(alunos.findById(alunoId)).thenReturn(Optional.of(mock(Aluno.class)));
        when(sessoes.countByAlunoIdAndSituacaoAndConcluidaTrue(alunoId, "ACEITO")).thenReturn(7L);
        when(alunos.contarAtivosComMaisTreinosConcluidos(7L)).thenReturn(2L);
        when(alunos.countByAtivoTrue()).thenReturn(9L);
        when(xp.doAluno(alunoId)).thenReturn(new RegrasXp.Xp(230, 3, 30, 70));

        RankingResponse r = service.obterRanking(alunoId);

        assertThat(r).isEqualTo(new RankingResponse(3, 7, 70, 9, 3, 230, 30, 70));
        verify(gravacao).desbloquear(any(), eq(alunoId), eq(TipoConquista.PRIMEIRO_TREINO));
    }

    @Test
    void avaliarEDesbloquearConquistas() {
        when(sessoes.countByAlunoIdAndSituacaoAndConcluidaTrue(alunoId, "ACEITO")).thenReturn(10L);
        when(conquistas.existsByAlunoIdAndTipo(eq(alunoId), any())).thenReturn(false);

        service.avaliarConquistas(alunoId);

        verify(gravacao).desbloquear(any(), eq(alunoId), eq(TipoConquista.PRIMEIRO_TREINO));
        verify(gravacao).desbloquear(any(), eq(alunoId), eq(TipoConquista.TREINOS_10));
    }

    @Test
    void exportarSemUsuarioDevolveSoAsConquistas() {
        Aluno aluno = mock(Aluno.class);
        when(aluno.getUsuarioId()).thenReturn(null);
        when(alunos.findById(alunoId)).thenReturn(Optional.of(aluno));
        when(conquistas.findByAlunoIdOrderByConquistadaEmDesc(alunoId)).thenReturn(List.of());

        ComunidadeExportada e = service.exportarDoAluno(alunoId);

        assertThat(e.posts()).isEmpty();
        assertThat(e.reacoes()).isEmpty();
        verifyNoInteractions(muralPosts, muralReacoes, muralComentarios, aulaComentarios, enquetes);
    }
}
