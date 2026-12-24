package br.com.treinos.api.agente;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.SaudeNaIa;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** O histórico que leu dado de saúde passa pelo mesmo portão das ferramentas, com ou sem a marca do aceite. */
class AcessoDaConversaTest {

    private final AlunoRepository alunos = mock(AlunoRepository.class);
    private final AlunosDoEscopo escopo = mock(AlunosDoEscopo.class);
    private final AgenteEnvolvidosRepository envolvidos = mock(AgenteEnvolvidosRepository.class);
    private final SaudeNaIa saude = mock(SaudeNaIa.class);
    private final AcessoDaConversa acesso = new AcessoDaConversa(null, null, alunos, escopo, null, envolvidos,
            JsonMapper.builder().build(), saude);

    @AfterEach
    void sair() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void respostaComSaudeSemAMarcaSomeQuandoOPortaoBarraESoAQueLeuSaude() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("teste", null,
                List.of(new SimpleGrantedAuthority("PERM_AGENTE_USAR"))));
        UUID conversa = UUID.randomUUID();
        UUID semSaude = UUID.randomUUID();
        UUID id = UUID.randomUUID();
        Aluno aluno = mock(Aluno.class);
        when(aluno.getId()).thenReturn(id);
        when(aluno.isAtivo()).thenReturn(true);
        when(alunos.findAllById(any())).thenAnswer(c -> c.<Iterable<UUID>>getArgument(0).iterator().hasNext()
                ? List.of(aluno) : List.of());
        when(escopo.alcancaveis(any())).thenReturn(Set.of(id));
        when(envolvidos.dasConversas(any())).thenReturn(List.of(linha(conversa, id, "[\"SAUDE\"]"), linha(semSaude, id, "[\"GERAL\"]")));
        when(saude.impedimento(aluno)).thenReturn(Optional.empty());

        assertThat(acesso.visiveis(List.of(conversa, semSaude))).containsOnlyKeys(conversa, semSaude);

        when(saude.impedimento(aluno)).thenReturn(Optional.of(SaudeNaIa.Impedimento.DESLIGADA_NA_FICHA));
        assertThat(acesso.visiveis(List.of(conversa, semSaude))).containsOnlyKeys(semSaude);
    }

    private static Object[] linha(UUID conversa, UUID aluno, String sensibilidades) {
        return new Object[]{conversa, aluno, null, AgenteMensagem.ASSISTENTE, "[\"AGENTE_USAR\"]", sensibilidades, 5,
                AgenteConversa.Tipo.ALUNO, aluno};
    }
}
