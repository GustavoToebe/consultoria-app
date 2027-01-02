package br.com.treinos.api.conversas;

import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Regra do que a retenção apaga, sem banco: o que depende do SQL fica em {@code ConversasSobreIntegrationTest}. */
class ConversasRetencaoTest {

    private final ConversaRepository conversas = mock(ConversaRepository.class);

    @Test
    void erroNumaConsultoriaNaoImpedeASeguinte() {
        ConsultoriaRepository consultorias = mock(ConsultoriaRepository.class);
        Consultoria comErro = consultoria();
        Consultoria seguinte = consultoria();
        UUID primeira = comErro.getId();
        when(consultorias.findAll()).thenReturn(List.of(comErro, seguinte));
        doThrow(new IllegalStateException("falha fictícia")).when(consultorias).travar(primeira);
        Conversa parada = conversa("5545999990000");
        when(conversas.paradasSemAluno(any())).thenReturn(List.of(parada));
        var retencao = new ConversasRetencao(consultorias, conversas, new VinculoDasConversas(conversas), mock(Auditoria.class),
                mock(PlatformTransactionManager.class));

        assertThat(retencao.limpar(Instant.now())).isEqualTo(1);
        verify(conversas).delete(parada);
    }

    @Test
    void oitoUltimosDigitosDeUmAlunoJaSeguramAConversa() {
        List<String> cadastros = List.of("+54 11 5555-1234", "+52 55 5555 56 78");
        // Imita o "like" do banco sobre o telefone como foi digitado.
        when(conversas.alunosComFinal(anyString())).thenAnswer(chamada -> {
            String padrao = chamada.<String>getArgument(0).replace("%", ".*");
            List<Object[]> achados = new ArrayList<>();
            cadastros.stream().filter(t -> t.matches(padrao)).forEach(t -> achados.add(new Object[] {UUID.randomUUID(), t, null}));
            return achados;
        });
        VinculoDasConversas vinculo = new VinculoDasConversas(conversas);

        assertThat(vinculo.deAluno(conversa("5491155551234"))).isTrue(); // Argentina: a Meta manda com o 9
        assertThat(vinculo.deAluno(conversa("5215555555678"))).isTrue(); // México: a Meta manda com o 1
        assertThat(vinculo.deAluno(conversa("5491155559999"))).isFalse();
    }

    private static Consultoria consultoria() {
        Consultoria c = mock(Consultoria.class);
        when(c.getId()).thenReturn(UUID.randomUUID());
        return c;
    }

    private static Conversa conversa(String telefone) {
        Conversa c = mock(Conversa.class);
        when(c.getId()).thenReturn(UUID.randomUUID());
        when(c.getContatoTelefone()).thenReturn(telefone);
        return c;
    }
}
