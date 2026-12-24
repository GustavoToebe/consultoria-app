package br.com.treinos.api.alunos;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.pagamentos.PagamentosDoAluno;
import br.com.treinos.api.pagamentos.PagamentosProperties;
import br.com.treinos.api.web.FaixaDeData;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.UUID;

/**
 * "Até quando acessa" na ficha: lê o que bloqueia, o prazo que vale e o contrato, e define ou tira o prazo. Mudar o prazo
 * nunca gera cobrança nem mexe no contrato.
 */
@Service
public class PrazoDeAcessoService {

    static final String RESUMO = "Alterou o prazo de acesso do aluno ao app.";

    private final AlunoRepository alunos;
    private final PoliticaDeAcesso politica;
    private final PagamentosDoAluno pagamentos;
    private final PagamentosProperties financeiro;
    private final Auditoria auditoria;

    public PrazoDeAcessoService(AlunoRepository alunos, PoliticaDeAcesso politica, PagamentosDoAluno pagamentos,
                                PagamentosProperties financeiro, Auditoria auditoria) {
        this.alunos = alunos;
        this.politica = politica;
        this.pagamentos = pagamentos;
        this.financeiro = financeiro;
        this.auditoria = auditoria;
    }

    /**
     * {@code motivoBloqueio}: o que barra o aluno hoje ({@code MANUAL}, {@code ATRASO}, {@code TESTE}, {@code LIBERACAO}; nulo =
     * entra). {@code ate}/{@code origem}: o prazo que vale, mesmo que ainda não tenha vencido. {@code contrato} só com o
     * Financeiro ligado e {@code FINANCEIRO_LER} ({@code financeiroVisivel}).
     */
    public record AcessoDoAluno(String motivoBloqueio, LocalDate ate, PoliticaDeAcesso.Origem origem,
                                PagamentosDoAluno.ContratoDoAcesso contrato, boolean financeiroVisivel) {
    }

    @Transactional(readOnly = true)
    public AcessoDoAluno ler(UUID alunoId) {
        return de(alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado.")));
    }

    /** {@code ate} nulo tira o prazo; no passado encerra o acesso já. O último dia é inclusivo. */
    @Transactional
    public AcessoDoAluno definir(UUID alunoId, LocalDate ate, PoliticaDeAcesso.Origem origem) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId)
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        if (!aluno.isAtivo()) {
            throw new ConflictException("Aluno inativo. Reative o aluno antes de mudar o prazo de acesso.", "ALUNO_INATIVO");
        }
        FaixaDeData.exigir("PRAZO_INVALIDO", FaixaDeData.PLANEJAMENTO.campo("ate", "Último dia de acesso", ate));
        politica.definir(aluno.getConsultoriaId(), alunoId, ate,
                origem == null ? PoliticaDeAcesso.Origem.LIBERACAO : origem);
        auditoria.registrarEvento("ALUNO_ACESSO_PRAZO_ALTERADO", "ALUNO", alunoId, RESUMO);
        return de(aluno);
    }

    private AcessoDoAluno de(Aluno aluno) {
        var prazo = politica.prazo(aluno.getConsultoriaId(), aluno.getId()).orElse(null);
        String motivo = MotivoDoAcessoDesativado.paraEquipe(aluno.getAcessoDesativadoMotivo());
        if (motivo == null && prazo != null && prazo.encerrado(PoliticaDeAcesso.hoje())) {
            motivo = prazo.origem().name();
        }
        boolean financeiroVisivel = financeiro.habilitado() && AcessoAtual.pode("FINANCEIRO_LER");
        return new AcessoDoAluno(motivo, prazo == null ? null : prazo.ate(), prazo == null ? null : prazo.origem(),
                financeiroVisivel ? pagamentos.contratoDoAcesso(aluno.getId()).orElse(null) : null, financeiroVisivel);
    }
}
