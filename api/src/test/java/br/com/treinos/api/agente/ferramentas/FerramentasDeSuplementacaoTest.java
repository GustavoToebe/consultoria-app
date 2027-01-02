package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.RascunhosDoAgente;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoDetalhe;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoResumo;
import br.com.treinos.api.web.NaoEncontradoException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** {@code ler_suplementacao}: o cadastro literal do aluno em foco, sem ergogênico e só de quem a pessoa alcança. Dados fictícios. */
class FerramentasDeSuplementacaoTest {

    private final JsonMapper json = JsonMapper.builder().build();
    private final AlunosDoEscopo escopo = mock(AlunosDoEscopo.class);
    private final PlanoDietaService dietas = mock(PlanoDietaService.class);
    private final RascunhosDoAgente rascunhos = mock(RascunhosDoAgente.class);
    private final AlunoRepository alunos = mock(AlunoRepository.class);
    private final Aluno ficha = mock(Aluno.class);
    private final CatalogoDeFerramentas catalogo = new CatalogoDeFerramentas(
            List.of(new FerramentasDeDieta(null, escopo, dietas, rascunhos, alunos, null)), json);
    private final UUID aluno = UUID.randomUUID();

    @BeforeEach
    void alunoLiberado() {
        when(ficha.isAtivo()).thenReturn(true);
        when(alunos.findById(aluno)).thenReturn(Optional.of(ficha));
    }

    @AfterEach
    void sair() {
        SecurityContextHolder.clearContext();
    }

    private static void entrar(String... permissoes) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("teste", null,
                Stream.of(permissoes).map(p -> new SimpleGrantedAuthority("PERM_" + p)).toList()));
    }

    private PlanoResumo plano(UUID id, boolean ativo) {
        return new PlanoResumo(id, aluno, null, "Dieta fictícia", null, null, ativo, 1, null, false, 1L, 0, null, false);
    }

    private void cadastro(List<ConteudoDieta.Suplemento> suplementos) {
        UUID antigo = UUID.randomUUID();
        UUID ativo = UUID.randomUUID();
        when(dietas.listar(aluno)).thenReturn(List.of(plano(antigo, false), plano(ativo, true)));
        when(rascunhos.lerDieta(aluno, ativo)).thenReturn(new PlanoDetalhe<>(plano(ativo, true), new ConteudoDieta(null, null, null,
                List.of(), List.of(), null, suplementos, List.of(new ConteudoDieta.Ergogenico(null, "ERGOGENICO-RESERVADO", null, null,
                null, null, null, null)), null, List.of()), List.of()));
    }

    private CatalogoDeFerramentas.Resultado ler(UUID foco, String entrada) {
        return catalogo.executar("ler_suplementacao", json.readTree(entrada), new ContextoDoAgente(foco, ""));
    }

    private JsonNode dados(CatalogoDeFerramentas.Resultado r) {
        assertThat(r.erro()).as(r.conteudo()).isFalse();
        return json.readTree(r.conteudo().replace("<dados_do_sistema>", "").replace("</dados_do_sistema>", ""));
    }

    @Test
    void devolveOCadastroLiteralDoPlanoAtivoSemErgogenicoNemLink() {
        entrar("AGENTE_USAR", "DIETA_LER", "ALUNO_LER", "ERGOGENICO_LER");
        cadastro(List.of(new ConteudoDieta.Suplemento(null, "Creatina fictícia", "5 g", "manhã", "com água",
                "https://exemplo.invalid/x", "CUPOM10", null)));

        var r = ler(aluno, "{}");

        JsonNode s = dados(r).path("suplementos").get(0);
        assertThat(s.propertyNames()).containsExactly("nome", "dose", "horario", "observacao", "cupom");
        assertThat(s.path("dose").asString()).isEqualTo("5 g");
        assertThat(r.conteudo()).doesNotContain("ERGOGENICO-RESERVADO", "exemplo.invalid");
    }

    @Test
    void soDoAlunoEmFocoDaCarteiraEComAsDuasPermissoes() {
        entrar("AGENTE_USAR", "DIETA_LER", "ALUNO_LER");
        // o aluno escolhido pelo modelo não vale: sem foco não há leitura
        assertThat(ler(null, "{\"alunoId\":\"" + aluno + "\"}").erro()).isTrue();

        doThrow(new NaoEncontradoException("Aluno não encontrado.")).when(escopo).exigir(aluno);
        assertThat(ler(aluno, "{}").conteudo()).contains("não encontrado");

        for (String falta : new String[] {"DIETA_LER", "ALUNO_LER"}) {
            entrar("AGENTE_USAR", falta.equals("DIETA_LER") ? "ALUNO_LER" : "DIETA_LER");
            assertThat(ler(aluno, "{}").erro()).isTrue();
        }
        verifyNoInteractions(dietas, rascunhos);
    }

    @Test
    void alunoInativoAnonimizadoOuComOAcessoDesativadoNaoTemADietaLida() {
        entrar("AGENTE_USAR", "DIETA_LER", "ALUNO_LER");
        when(ficha.isAtivo()).thenReturn(false);
        assertThat(ler(aluno, "{}").conteudo()).contains("inativo ou com o acesso desativado");
        when(ficha.isAtivo()).thenReturn(true);
        when(ficha.isAnonimizado()).thenReturn(true);
        assertThat(ler(aluno, "{}").erro()).isTrue();
        when(ficha.isAnonimizado()).thenReturn(false);
        when(ficha.getAcessoDesativadoEm()).thenReturn(Instant.now());
        assertThat(ler(aluno, "{}").erro()).isTrue();
        verifyNoInteractions(dietas, rascunhos);
    }

    @Test
    void cadastroGrandeVemEmPartesDentroDoTeto() {
        entrar("AGENTE_USAR", "DIETA_LER", "ALUNO_LER");
        cadastro(IntStream.range(0, 40).mapToObj(i -> new ConteudoDieta.Suplemento(null, "Suplemento " + i, "1".repeat(120),
                "2".repeat(120), "3".repeat(500), null, null, null)).toList());

        int lidos = 0;
        Integer proximo = 0;
        while (proximo != null) {
            JsonNode r = dados(ler(aluno, "{\"aPartirDe\":" + proximo + "}"));
            lidos += r.path("suplementos").size();
            proximo = r.has("proximoItem") ? r.path("proximoItem").asInt() : null;
        }
        assertThat(lidos).isEqualTo(40);
    }
}
