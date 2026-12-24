package br.com.treinos.api.relatorio;

import br.com.treinos.api.avaliacoes.AvaliacaoFisicaDtos.Medidas;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.DiaDeTreino;
import br.com.treinos.api.recordes.RecordesPessoais.Recorde;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contrato do relatório da ficha. Espelho em {@code app/src/api/relatorioTipos.ts}. */
public final class RelatorioDtos {

    private RelatorioDtos() { }

    /**
     * Tudo o que a prévia e o PDF mostram, de uma leitura só. {@code programacao} e {@code pausas} nulas = sem {@code TREINO_LER};
     * {@code avaliacoes} e {@code pesos} nulas = sem {@code ALUNO_SENSIVEL_LER}. Lista vazia é "nada no período".
     * {@code pausasConhecidasDesde}: antes deste dia a auditoria já foi apagada e uma pausa não apareceria.
     */
    public record Relatorio(LocalDate de, LocalDate ate, Instant geradoEm, List<TrechoDoPlano> programacao, List<PausaDeAcesso> pausas,
                            LocalDate pausasConhecidasDesde, List<DiaDeTreino> dias, List<Conclusao> conclusoes,
                            List<RecordeDoPeriodo> recordes, List<MedidasDoDia> avaliacoes, List<PesoDoDia> pesos) {
    }

    /**
     * Dias seguidos com a mesma versão publicada valendo, das semanas inteiras (segunda a domingo) que tocam o período.
     * {@code planoVersaoId} nulo = plano excluído sem o dia da exclusão guardado: não dá base para o previsto. {@code semanas} tem um
     * item no treino comum e um por semana no treino separado por semanas, contadas a partir de {@code inicioDoPlano}.
     */
    public record TrechoDoPlano(LocalDate de, LocalDate ate, UUID planoVersaoId, String titulo, Integer numero, LocalDate inicioDoPlano,
                                List<List<SessaoPrescrita>> semanas) {
    }

    public record SessaoPrescrita(UUID uid, String nome, String tipo, Integer diaSemana, Integer frequenciaSemanal) {
    }

    /** Dias sem acesso, sem o motivo (ele diria do financeiro). {@code ate} nulo = segue pausado. */
    public record PausaDeAcesso(LocalDate de, LocalDate ate) {
    }

    /** Treino que o aluno concluiu; {@code soGuia} = só o cardio ou a orientação, sem série marcada. */
    public record Conclusao(LocalDate data, UUID planoVersaoId, UUID sessaoUid, boolean soGuia) {
    }

    public record RecordeDoPeriodo(LocalDate data, UUID exercicioId, String exercicio, List<Recorde> recordes) {
    }

    /** Circunferências de um dia, sem a observação da equipe. */
    public record MedidasDoDia(LocalDate data, Medidas medidas) {
    }

    public record PesoDoDia(LocalDate data, BigDecimal pesoKg) {
    }
}
