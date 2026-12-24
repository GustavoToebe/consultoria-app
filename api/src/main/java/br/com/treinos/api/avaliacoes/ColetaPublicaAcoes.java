package br.com.treinos.api.avaliacoes;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.avaliacoes.ColetaDtos.Confirmacao;
import br.com.treinos.api.avaliacoes.ColetaDtos.Convite;
import br.com.treinos.api.avaliacoes.ColetaDtos.FormularioExterno;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * As transações curtas do convite externo, já dentro da consultoria do código. Nunca devolvem avaliação anterior nem dado do
 * cadastro. Convite inexistente, vencido, usado, esgotado ou de aluno que saiu: o mesmo 404.
 */
@Service
public class ColetaPublicaAcoes {

    static final int TENTATIVAS_MAXIMAS = 5;

    private final ColetaDeAvaliacaoRepository coletas;
    private final AlunoRepository alunos;
    private final MarcaService marcas;
    private final ColetaDeAvaliacaoService servico;

    public ColetaPublicaAcoes(ColetaDeAvaliacaoRepository coletas, AlunoRepository alunos, MarcaService marcas,
                              ColetaDeAvaliacaoService servico) {
        this.coletas = coletas;
        this.alunos = alunos;
        this.marcas = marcas;
        this.servico = servico;
    }

    /** Quem o convite confirmado abre. */
    public record Alvo(UUID alunoId, UUID coletaId) {
        @Override
        public String toString() {
            return "Alvo[...]";
        }
    }

    @Transactional
    public Convite consultar(String hash) {
        ColetaDeAvaliacao c = viva(hash);
        return new Convite(marcas.marcaSemLogin(c.getConsultoriaId()), ColetaDeAvaliacaoService.confirmacaoDe(aluno(c)));
    }

    /** Vazio = confirmação errada, e a tentativa fica gravada (quem chama recusa depois do commit). */
    @Transactional
    public Optional<Alvo> confirmar(String hash, String confirmacao) {
        ColetaDeAvaliacao c = viva(hash);
        Aluno aluno = aluno(c);
        Confirmacao tipo = ColetaDeAvaliacaoService.confirmacaoDe(aluno);
        String esperado = tipo == Confirmacao.DATA_DE_NASCIMENTO
                ? aluno.getDataNascimento().toString() : aluno.getEmail().trim().toLowerCase(Locale.ROOT);
        if (!esperado.equals(confirmacao.trim().toLowerCase(Locale.ROOT))) {
            c.errarConfirmacao(TENTATIVAS_MAXIMAS);
            return Optional.empty();
        }
        return Optional.of(new Alvo(aluno.getId(), c.getId()));
    }

    @Transactional(readOnly = true)
    public FormularioExterno formulario(Alvo alvo) {
        ColetaDeAvaliacao c = coletas.findById(alvo.coletaId()).orElseThrow(ColetaPublicaAcoes::linkInvalido);
        String nome = alunos.findById(alvo.alunoId()).map(a -> a.getNome().trim().split(" ", 2)[0]).orElse(null);
        return new FormularioExterno(nome, servico.resposta(c, List.of()));
    }

    private ColetaDeAvaliacao viva(String hash) {
        return coletas.buscarPorCodigoParaAlterar(hash).orElseThrow(ColetaPublicaAcoes::linkInvalido);
    }

    private Aluno aluno(ColetaDeAvaliacao c) {
        return alunos.findById(c.getAlunoId())
                .filter(a -> a.isAtivo() && !a.isAnonimizado() && ColetaDeAvaliacaoService.confirmacaoDe(a) != null)
                .orElseThrow(ColetaPublicaAcoes::linkInvalido);
    }

    static NaoEncontradoException linkInvalido() {
        return new NaoEncontradoException("Convite inválido, vencido ou já usado. Peça um novo ao seu treinador.");
    }
}
