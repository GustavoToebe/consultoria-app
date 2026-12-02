package br.com.treinos.api.placas;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.execucao.RegrasDePlacas;
import br.com.treinos.api.placas.PlacasDtos.Placas;
import br.com.treinos.api.placas.PlacasDtos.PlacasDoAlunoRequest;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

/**
 * Placas por exercício (V131, {@code docs/planos/placas-no-aluno.md}, D5 e D6). Quem grava trava o aluno
 * ({@code buscarParaAlterar}): 404 de outra consultoria, serializa com a anonimização (que apaga as linhas) e com outro PUT
 * que criaria a mesma linha. Exercício só da biblioteca da consultoria (arquivado vale; outro = 404). Peso fora de 0,5 a 50 kg
 * com até 2 casas = 422 no campo, sem repetir o valor. Mudar o peso nunca reescreve séries já registradas.
 */
@Service
public class PlacasDoExercicioService {

    private static final String CODIGO = "PLACAS_INVALIDAS";
    /** Mesma folga do sincronizador para o relógio do aparelho adiantado. */
    private static final Duration FOLGA_DO_RELOGIO = Duration.ofDays(2);

    private final PlacasDoExercicioRepository placas;
    private final AlunoRepository alunos;
    private final ExercicioRepository exercicios;
    private final Auditoria auditoria;

    public PlacasDoExercicioService(PlacasDoExercicioRepository placas, AlunoRepository alunos, ExercicioRepository exercicios,
                                    Auditoria auditoria) {
        this.placas = placas;
        this.alunos = alunos;
        this.exercicios = exercicios;
        this.auditoria = auditoria;
    }

    /** Do aluno da sessão ou, pela equipe, de um aluno da consultoria (senão 404). */
    @Transactional(readOnly = true)
    public List<Placas> doAluno(UUID alunoId) {
        if (alunos.findById(alunoId).isEmpty()) {
            throw alunoNaoEncontrado();
        }
        return placas.findByAlunoIdOrderByExercicioId(alunoId).stream().map(Placas::de).toList();
    }

    /**
     * O aluno muda a escolha ou o peso: campo nulo mantém; {@code alteradoNoAparelhoEm} anterior ao gravado é ignorado e
     * devolve o gravado (o mais novo vence, como nas séries); depois de agora + 2 dias = 422.
     */
    @Transactional
    public Placas doAlunoAlterar(UUID alunoId, UUID exercicioId, PlacasDoAlunoRequest r) {
        Instant quando = r.alteradoNoAparelhoEm() == null ? null : r.alteradoNoAparelhoEm().truncatedTo(ChronoUnit.MICROS);
        if (quando == null || quando.isAfter(Instant.now().plus(FOLGA_DO_RELOGIO))) {
            throw invalido("alteradoNoAparelhoEm", "Informe quando a mudança foi feita no aparelho.");
        }
        if (r.pesoDaPlacaKg() != null) {
            exigirPesoValido(r.pesoDaPlacaKg());
        }
        PlacasDoExercicio linha = linhaParaAlterar(alunoId, exercicioId, quando);
        if (!quando.isBefore(linha.getAlteradoEm())) {
            // Anda o alteradoEm mesmo sem mudança: uma intenção mais antiga de outro aparelho não pode vencer depois.
            linha.aplicarDoAparelho(r.emPlacas(), r.pesoDaPlacaKg(), quando);
            placas.saveAndFlush(linha);
        }
        return Placas.de(linha);
    }

    /** O treinador ajusta só o peso (vale dali em diante). Auditado só quando muda, com resumo fixo (sem o valor). */
    @Transactional
    public Placas ajustarPeso(UUID alunoId, UUID exercicioId, BigDecimal peso) {
        exigirPesoValido(peso);
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MICROS);
        PlacasDoExercicio linha = linhaParaAlterar(alunoId, exercicioId, agora);
        // O aluno grava com o relógio do aparelho (até +2 dias): o ajuste do treinador precisa ficar depois, senão o app o ignora.
        Instant quando = linha.getAlteradoEm().isBefore(agora) ? agora : linha.getAlteradoEm().plusMillis(1);
        if (linha.alterar(null, peso, quando)) {
            placas.saveAndFlush(linha);
            auditoria.registrarEvento("PESO_DA_PLACA_ALTERADO", "ALUNO", alunoId, "Ajustou o peso da placa de um exercício do aluno.");
        }
        return Placas.de(linha);
    }

    /** Remove as escolhas do aluno (anonimização e "Excluir minha conta"); consultoria explícita. */
    @Transactional
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        placas.apagarDoAluno(consultoriaId, alunoId);
    }

    /** Aluno travado (404, 409 anonimizado), exercício da consultoria (404) e a linha gravada ou uma nova (ainda não salva). */
    private PlacasDoExercicio linhaParaAlterar(UUID alunoId, UUID exercicioId, Instant quando) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(PlacasDoExercicioService::alunoNaoEncontrado);
        AlunoService.exigirNaoAnonimizado(aluno);
        if (exercicios.findById(exercicioId).isEmpty()) {
            throw new NaoEncontradoException("Exercício não encontrado.");
        }
        return placas.findById(new PlacasDoExercicio.Chave(alunoId, exercicioId))
                .orElseGet(() -> new PlacasDoExercicio(alunoId, exercicioId, quando));
    }

    private static void exigirPesoValido(BigDecimal peso) {
        if (!RegrasDePlacas.pesoValido(peso)) {
            throw invalido("pesoDaPlacaKg", "O peso da placa vai de 0,5 a 50 kg, com até 2 casas.");
        }
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira as placas do exercício.", CODIGO, List.of(new ApiError.FieldError(campo, mensagem)));
    }

    private static NaoEncontradoException alunoNaoEncontrado() {
        return new NaoEncontradoException("Aluno não encontrado.");
    }
}
