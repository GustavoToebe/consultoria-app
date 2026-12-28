package br.com.treinos.api.relatorio;

import br.com.treinos.api.avaliacoes.Medidas;
import br.com.treinos.api.avaliacoes.Origem;
import br.com.treinos.api.avaliacoes.Unidade;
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
     * {@code pausasConhecidasDesde}: antes deste dia uma pausa pode não aparecer (auditoria já apagada, mudança de situação de quando o
     * evento não dizia o sentido, ou prazo de acesso já trocado por outro).
     */
    public record Relatorio(LocalDate de, LocalDate ate, Instant geradoEm, List<TrechoDoPlano> programacao, List<PausaDeAcesso> pausas,
                            LocalDate pausasConhecidasDesde, List<DiaDeTreino> dias, List<TreinoFeito> feitos,
                            List<RecordeDoPeriodo> recordes, List<MedidasDoDia> avaliacoes, List<PesoDoDia> pesos) {
    }

    /**
     * Dias seguidos com a mesma versão publicada valendo, das semanas inteiras (segunda a domingo) que tocam o período.
     * {@code planoVersaoId} nulo = plano excluído sem o dia da exclusão guardado: não dá base para o previsto. {@code semanas} tem um
     * item no treino comum e um por semana no treino separado por semanas, contadas a partir de {@code inicioDoPlano} (nulo = plano sem
     * início: com mais de uma semana, não dá para saber qual valia).
     */
    public record TrechoDoPlano(LocalDate de, LocalDate ate, UUID planoVersaoId, String titulo, Integer numero, LocalDate inicioDoPlano,
                                List<List<SessaoPrescrita>> semanas) {
    }

    public record SessaoPrescrita(UUID uid, String nome, String tipo, Integer diaSemana, Integer frequenciaSemanal) {
    }

    /** Dias sem acesso (pausa, aluno inativo ou prazo encerrado), sem o motivo: ele diria do financeiro. {@code ate} nulo = segue. */
    public record PausaDeAcesso(LocalDate de, LocalDate ate) {
    }

    /**
     * Um treino feito: série marcada que conta como treino ({@code IndiceVersao.contaComoTreino}) ou, na sessão só de guia, a conclusão.
     * {@code nome} é o da versão executada. Descanso, descanso ativo e acessórios não vêm.
     */
    public record TreinoFeito(LocalDate data, UUID planoVersaoId, UUID sessaoUid, String nome) {
    }

    public record RecordeDoPeriodo(LocalDate data, UUID exercicioId, String exercicio, List<Recorde> recordes) {
    }

    /** Circunferências de um dia, sem a observação da equipe; só a mesma origem e unidade se comparam. */
    public record MedidasDoDia(LocalDate data, Medidas medidas, Unidade unidade, Origem origem) {
    }

    public record PesoDoDia(LocalDate data, BigDecimal pesoKg) {
    }
}
