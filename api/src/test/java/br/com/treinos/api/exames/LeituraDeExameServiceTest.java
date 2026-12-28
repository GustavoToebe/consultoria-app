package br.com.treinos.api.exames;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.alunos.SaudeNaIa;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.exames.ArquivoDeExameService.Original;
import br.com.treinos.api.exames.ExameDtos.PropostaDoExame;
import br.com.treinos.api.importacao.assistida.ImportacaoApelidoConsultoriaRepository;
import br.com.treinos.api.termos.TermosService;
import br.com.treinos.api.web.NaoEncontradoException;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** O que a leitura devolve conforme a resposta da IA. Valores fictícios. */
class LeituraDeExameServiceTest {

    private static byte[] laudo(String... linhas) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage pagina = new PDPage();
            doc.addPage(pagina);
            try (PDPageContentStream cs = new PDPageContentStream(doc, pagina)) {
                cs.beginText();
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                cs.newLineAtOffset(50, 700);
                for (String linha : linhas) {
                    cs.showText(linha);
                    cs.newLineAtOffset(0, -16);
                }
                cs.endText();
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

    @Test
    void iaSemNadaDevolveALeituraDoCodigoComAviso() throws IOException {
        LeitorDeExameIa ia = mock(LeitorDeExameIa.class);
        when(ia.disponivel()).thenReturn(true);
        when(ia.ler(any(), any())).thenReturn(List.of());
        var service = new LeituraDeExameService(null, null, ia, null);
        var contexto = new ExameService.ContextoDaLeitura("Aluno Ficticio", new MarcadoresConhecidos(Map.of()), null);

        PropostaDoExame proposta = service.ler(List.of(new Original("PDF", laudo("Glicose 92 mg/dL", "Exame inventado 10"))),
                contexto, false, etapa -> { });

        assertThat(proposta.aviso()).isEqualTo("IA_FALHOU");
        assertThat(proposta.lidoComIa()).isFalse();
        assertThat(proposta.coletas()).singleElement()
                .satisfies(c -> assertThat(c.marcadores()).extracting(ExameDtos.MarcadorProposto::nome).containsExactly("Glicose"));
    }

    @Test
    void semCreditosFicaALeituraDoCodigoComAvisoESemTextoARecusaEClara() throws IOException {
        LeitorDeExameIa ia = mock(LeitorDeExameIa.class);
        when(ia.disponivel()).thenReturn(true);
        when(ia.ler(any(), any())).thenThrow(new br.com.plataforma.comum.web.ConflictException("Sem saldo.", "CREDITOS_IA_ESGOTADOS"));
        var service = new LeituraDeExameService(null, null, ia, null);
        var contexto = new ExameService.ContextoDaLeitura("Aluno Ficticio", new MarcadoresConhecidos(Map.of()), null);

        PropostaDoExame proposta = service.ler(List.of(new Original("PDF", laudo("Glicose 92 mg/dL", "Exame inventado 10"))),
                contexto, false, etapa -> { });

        assertThat(proposta.aviso()).isEqualTo("CREDITOS_IA_ESGOTADOS");
        assertThat(proposta.coletas()).isNotEmpty();
        assertThatThrownBy(() -> service.ler(List.of(new Original("JPEG", new byte[] {1})), contexto, false, etapa -> { }))
                .hasMessageStartingWith("Seus créditos de IA acabaram");
    }

    @Test
    void semOAceiteDoAlunoNadaVaiAoProvedor() throws IOException {
        LeitorDeExameIa ia = mock(LeitorDeExameIa.class);
        when(ia.disponivel()).thenReturn(true);
        var service = new LeituraDeExameService(null, null, ia, null);
        var contexto = new ExameService.ContextoDaLeitura("Aluno Ficticio", new MarcadoresConhecidos(Map.of()), SaudeNaIa.Impedimento.SEM_ACEITE);

        PropostaDoExame proposta = service.ler(List.of(new Original("PDF", laudo("Glicose 92 mg/dL", "Exame inventado 10"))),
                contexto, false, etapa -> { });

        assertThat(proposta.lidoComIa()).isFalse();
        assertThat(proposta.coletas()).isNotEmpty();
        assertThatThrownBy(() -> service.ler(List.of(new Original("JPEG", new byte[] {1})), contexto, false, etapa -> { }))
                .hasMessageContaining("aviso de privacidade");
        verify(ia, never()).ler(any(), any());
        assertThat(proposta.aviso()).isEqualTo("IA_SEM_ACEITE");
    }

    @Test
    void comAOpcaoDaFichaOLaudoNaoVaiAoProvedorEDizOMotivo() throws IOException {
        LeitorDeExameIa ia = mock(LeitorDeExameIa.class);
        when(ia.disponivel()).thenReturn(true);
        var service = new LeituraDeExameService(null, null, ia, null);
        var contexto = new ExameService.ContextoDaLeitura("Aluno Ficticio", new MarcadoresConhecidos(Map.of()),
                SaudeNaIa.Impedimento.DESLIGADA_NA_FICHA);

        PropostaDoExame proposta = service.ler(List.of(new Original("PDF", laudo("Glicose 92 mg/dL", "Exame inventado 10"))),
                contexto, false, etapa -> { });

        assertThat(proposta.lidoComIa()).isFalse();
        assertThat(proposta.aviso()).isEqualTo("IA_DESLIGADA_NA_FICHA");
        assertThatThrownBy(() -> service.ler(List.of(new Original("JPEG", new byte[] {1})), contexto, false, etapa -> { }))
                .hasMessageContaining("marcada para não usar IA");
        verify(ia, never()).ler(any(), any());
    }

    @Test
    void naFilaOMembroTravadoSoLeAlunoDaPropriaCarteira() {
        UUID membro = UUID.randomUUID();
        UUID alunoId = UUID.randomUUID();
        Aluno aluno = mock(Aluno.class);
        AlunoRepository alunos = mock(AlunoRepository.class);
        UsuarioRepository usuarios = mock(UsuarioRepository.class);
        PermissoesDoUsuario permissoes = mock(PermissoesDoUsuario.class);
        when(alunos.findById(alunoId)).thenReturn(Optional.of(aluno));
        when(usuarios.findById(membro)).thenReturn(Optional.of(mock(Usuario.class)));
        when(permissoes.autoridades(any()))
                .thenReturn(List.of(new SimpleGrantedAuthority(PermissoesDoUsuario.ESCOPO_SO_ALUNOS_PROPRIOS)));
        var exames = new ExameService(null, null, null, alunos, null, null, null, null, usuarios, permissoes,
                mock(ImportacaoApelidoConsultoriaRepository.class),
                new SaudeNaIa(mock(TermosService.class), mock(PoliticaDeAcesso.class), mock(br.com.treinos.api.alunos.AlunoRepository.class)));

        when(aluno.getResponsavelId()).thenReturn(UUID.randomUUID());
        assertThatThrownBy(() -> exames.reconferirLeitura(alunoId, membro, false)).isInstanceOf(NaoEncontradoException.class);

        when(aluno.getResponsavelId()).thenReturn(membro);
        assertThat(exames.reconferirLeitura(alunoId, membro, false).impedimento()).isNotNull();
    }

    @Test
    void comOPrazoDeAcessoEncerradoOLaudoNaoVaiAoProvedor() {
        UUID alunoId = UUID.randomUUID();
        Aluno aluno = mock(Aluno.class);
        AlunoRepository alunos = mock(AlunoRepository.class);
        TermosService termos = mock(TermosService.class);
        PoliticaDeAcesso politica = mock(PoliticaDeAcesso.class);
        when(alunos.findById(alunoId)).thenReturn(Optional.of(aluno));
        when(aluno.isAtivo()).thenReturn(true);
        when(aluno.getUsuarioId()).thenReturn(UUID.randomUUID());
        var exames = new ExameService(null, null, null, alunos, null, null, null, null, null, null,
                mock(ImportacaoApelidoConsultoriaRepository.class),
                new SaudeNaIa(termos, politica, mock(br.com.treinos.api.alunos.AlunoRepository.class)));

        assertThat(exames.reconferirLeitura(alunoId, UUID.randomUUID(), true).impedimento()).isNull();
        when(politica.encerrado(any(), any())).thenReturn(true);
        assertThat(exames.reconferirLeitura(alunoId, UUID.randomUUID(), true).impedimento()).isEqualTo(SaudeNaIa.Impedimento.PRAZO_ENCERRADO);
    }
}
