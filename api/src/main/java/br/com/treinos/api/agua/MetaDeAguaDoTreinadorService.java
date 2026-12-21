package br.com.treinos.api.agua;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.agua.AguaDoDiaDtos.MetaDoTreinador;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

/**
 * A meta de água que o treinador define para o aluno sem depender da dieta (V167). Quem escreve trava o aluno
 * ({@code buscarParaAlterar}): 404 de outra consultoria, 409 se anonimizado, e serializa dois PUT que criariam a mesma linha.
 * Faixa de 100 a 20.000 ml (o teto da dieta); fora dela, 422 no campo {@code metaMl} sem repetir o valor. Auditoria só quando
 * muda, com resumo fixo (nunca o valor).
 */
@Service
public class MetaDeAguaDoTreinadorService {

    static final int META_MINIMA_ML = 100;
    static final int META_MAXIMA_ML = 20_000;

    private final MetaDeAguaDoAlunoRepository metas;
    private final AlunoRepository alunos;
    private final Auditoria auditoria;

    public MetaDeAguaDoTreinadorService(MetaDeAguaDoAlunoRepository metas, AlunoRepository alunos, Auditoria auditoria) {
        this.metas = metas;
        this.alunos = alunos;
        this.auditoria = auditoria;
    }

    /** Sem meta definida, {@code metaMl} e {@code atualizadaEm} vêm nulos. */
    @Transactional(readOnly = true)
    public MetaDoTreinador doAluno(UUID alunoId) {
        if (alunos.findById(alunoId).isEmpty()) {
            throw alunoNaoEncontrado();
        }
        return metas.findById(alunoId).map(MetaDoTreinador::de).orElse(MetaDoTreinador.SEM_META);
    }

    /** Define ou troca a meta. Mesmo valor = sem gravar nem auditar (idempotente). */
    @Transactional
    public MetaDoTreinador definir(UUID alunoId, Integer metaMl, UUID autorId) {
        if (metaMl == null || metaMl < META_MINIMA_ML || metaMl > META_MAXIMA_ML) {
            throw new ValidacaoException("Confira a meta de água.", "META_DE_AGUA_INVALIDA",
                    List.of(new ApiError.FieldError("metaMl", "A meta de água vai de 100 ml a 20 L.")));
        }
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(MetaDeAguaDoTreinadorService::alunoNaoEncontrado);
        AlunoService.exigirNaoAnonimizado(aluno);
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MICROS);
        MetaDeAguaDoAluno linha = metas.findById(alunoId).orElse(null);
        boolean mudou;
        if (linha == null) {
            linha = new MetaDeAguaDoAluno(alunoId, metaMl, autorId, agora);
            mudou = true;
        } else {
            mudou = linha.alterar(metaMl, autorId, agora);
        }
        if (mudou) {
            metas.saveAndFlush(linha);
            auditoria.registrarEvento("AGUA_META_ALTERADA", "ALUNO", alunoId, "Definiu a meta de água do aluno.");
        }
        return MetaDoTreinador.de(linha);
    }

    /** Remove a meta. Sem meta = nada a fazer, sem erro nem auditoria (idempotente). */
    @Transactional
    public void remover(UUID alunoId) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(MetaDeAguaDoTreinadorService::alunoNaoEncontrado);
        AlunoService.exigirNaoAnonimizado(aluno);
        metas.findById(alunoId).ifPresent(linha -> {
            metas.delete(linha);
            metas.flush();
            auditoria.registrarEvento("AGUA_META_REMOVIDA", "ALUNO", alunoId, "Removeu a meta de água do aluno.");
        });
    }

    private static NaoEncontradoException alunoNaoEncontrado() {
        return new NaoEncontradoException("Aluno não encontrado.");
    }
}
