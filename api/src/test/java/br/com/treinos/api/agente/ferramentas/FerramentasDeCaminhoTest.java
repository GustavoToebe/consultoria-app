package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoResumo;
import br.com.treinos.api.alunos.dto.AlunoDtos.PaginaAlunos;
import br.com.treinos.api.pagamentos.PagamentosProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class FerramentasDeCaminhoTest {

    private final JsonMapper json = JsonMapper.builder().build();
    private final AlunoService alunos = mock(AlunoService.class);
    private final PagamentosProperties pagamentos = mock(PagamentosProperties.class);
    private final CatalogoDeFerramentas catalogo = new CatalogoDeFerramentas(
            List.of(new FerramentasDeCaminho(alunos, mock(AlunosDoEscopo.class), pagamentos)), json);

    @AfterEach
    void sair() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void comOFinanceiroDesligadoNaoHaBotaoDeCobranca() {
        entrar("AGENTE_USAR", "FINANCEIRO_LER", "FINANCEIRO_ALTERAR");
        ContextoDoAgente ctx = new ContextoDoAgente(null, "");
        var entrada = json.createObjectNode().put("tela", "COBRANCAS");

        assertThat(catalogo.executar("mostrar_onde_fica", entrada, ctx).conteudo()).contains("desligado nesta instalação");
        assertThat(ctx.destino()).isNull();

        when(pagamentos.habilitado()).thenReturn(true);
        assertThat(catalogo.executar("mostrar_onde_fica", entrada, ctx).erro()).isFalse();
        assertThat(ctx.destino().tela()).isEqualTo("COBRANCAS");
    }

    @Test
    void nenhumaTelaSaiSoComOUsoDoAssistenteELerAluno() {
        entrar("AGENTE_USAR", "ALUNO_LER", "TREINO_LER", "DIETA_LER", "FINANCEIRO_LER", "BIBLIOTECA_LER", "MODELO_LER", "AGENDA_LER", "EQUIPE_LER");

        assertThat(DestinoNoApp.values()).noneMatch(DestinoNoApp::permitido);
    }

    @Test
    void oHomonimoDepoisDaPrimeiraPaginaTambemEntra() {
        entrar("AGENTE_USAR", "ALUNO_LER");
        UUID escolhido = UUID.randomUUID();
        AlunoDetalhe detalhe = mock(AlunoDetalhe.class);
        when(detalhe.id()).thenReturn(escolhido);
        when(detalhe.nome()).thenReturn("Ana");
        when(alunos.detalhe(any())).thenReturn(detalhe);
        when(alunos.listar("Ana", "ATIVO", 0, 100)).thenReturn(new PaginaAlunos(Stream.generate(() -> resumo(UUID.randomUUID(), "Adriana"))
                .limit(100).toList(), 102));
        when(alunos.listar("Ana", "ATIVO", 1, 100)).thenReturn(new PaginaAlunos(List.of(resumo(escolhido, "Ana"),
                resumo(UUID.randomUUID(), "Ána")), 102));
        ContextoDoAgente ctx = new ContextoDoAgente(null, "");
        var entrada = json.createObjectNode();
        entrada.putArray("quem").add(escolhido.toString());

        assertThat(catalogo.executar("oferecer_conversa_do_aluno", json.readTree(ctx.referencias().ocultar(entrada.toString())), ctx).erro())
                .isFalse();

        assertThat(ctx.alunosSugeridos()).hasSize(2);
    }

    private static AlunoResumo resumo(UUID id, String nome) {
        return new AlunoResumo(id, nome, true, false, null, null, null, null, List.of(), null, null, null);
    }

    private static void entrar(String... permissoes) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("teste", null,
                Stream.of(permissoes).map(p -> new SimpleGrantedAuthority("PERM_" + p)).toList()));
    }
}
