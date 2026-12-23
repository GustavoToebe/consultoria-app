package br.com.treinos.api.agenda;

import br.com.treinos.api.web.LinkExterno;
import br.com.treinos.api.web.LinksExternos;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Contratos da agenda presencial. Data e hora entram e saem no horário de Brasília; {@code inicio}/{@code fim} são instantes. */
public final class AgendaDtos {

    private AgendaDtos() { }

    /** Limites da API, espelhados em {@code app/src/dominio/agendaPresencial.ts}. */
    public static final int DURACAO_MINIMA = 5;
    public static final int DURACAO_MAXIMA = 480;
    public static final int LOCAL_MAXIMO = 120;
    public static final int OBSERVACAO_MAXIMA = 500;

    /** Máximo de alunos num compromisso (D11). */
    public static final int ALUNOS_MAXIMO = 20;

    /**
     * Marcar ou remarcar. {@code alunoIds} é a lista inteira de participantes (1 a {@value #ALUNOS_MAXIMO}, sem repetir): no
     * PUT, quem entra nasce {@code AGENDADO} e quem sai é apagado do compromisso. {@code data} e {@code hora} são do horário
     * de Brasília (nunca do fuso do servidor nem do aparelho). {@code versao} é obrigatória só ao remarcar (PUT).
     * {@code observacao} só é gravada por quem tem {@code ALUNO_SENSIVEL_ALTERAR}; sem ela é ignorada (a gravada fica).
     * {@code lembretesMinutos}: antecedências dos lembretes em minutos (0 a 5, de 1 a 40320, sem repetir; vazia = sem
     * lembrete; validada no serviço, 422 {@code COMPROMISSO_INVALIDO}); ausente (nula) vale 30 ao marcar e mantém a lista
     * gravada ao remarcar. {@code tipo} ausente: {@code OUTRO} ao marcar e o gravado ao remarcar. {@code avisarAluno} falso
     * (só no PUT) remarca sem avisar quem continua no compromisso; entrar e sair sempre avisam. {@code aceitarConflito}
     * verdadeiro grava mesmo com o responsável ocupado: a tela já avisou (sem ele, 409 {@code HORARIO_OCUPADO}).
     * {@code linkChamada}: endereço {@code https://} da chamada; ausente mantém o gravado, vazio apaga.
     */
    public record CompromissoRequest(@NotNull @Size(min = 1, max = ALUNOS_MAXIMO) List<@NotNull UUID> alunoIds,
                                     @NotNull UUID responsavelId, @NotNull LocalDate data, @NotNull LocalTime hora,
                                     @NotNull @Min(DURACAO_MINIMA) @Max(DURACAO_MAXIMA) Integer duracaoMinutos,
                                     @Size(max = LOCAL_MAXIMO) String local,
                                     @Size(max = OBSERVACAO_MAXIMA) String observacao, Long versao,
                                     @Valid Repeticao repeticao, List<Integer> lembretesMinutos, TipoDeCompromisso tipo,
                                     Boolean avisarAluno, Boolean aceitarConflito,
                                     @LinkExterno @Size(max = LinksExternos.TAMANHO_MAXIMO) String linkChamada) { }

    /** Máximo de ocorrências de uma série (D17); a primeira conta. */
    public static final int OCORRENCIAS_MAXIMO = 52;
    public static final int OCORRENCIAS_MINIMO = 2;

    /**
     * Repetição de um compromisso novo (só no POST; no PUT é 400): cria as ocorrências de verdade. O fim é obrigatório e
     * exatamente um dos dois: {@code ate} (data de Brasília, inclusive) ou {@code vezes} (de {@value #OCORRENCIAS_MINIMO} a
     * {@value #OCORRENCIAS_MAXIMO}, a primeira conta). A primeira ocorrência é a {@code data} do compromisso e a regra precisa
     * incluí-la (semanal: o dia da semana dela está em {@code diasDaSemana}; dias úteis: ela é de segunda a sexta).
     * {@code diasDaSemana} só em {@code SEMANAL}, com os nomes de {@link java.time.DayOfWeek} ({@code MONDAY}...): texto, nunca
     * número (o Jackson leria 1 como o ordinal do enum, TUESDAY, sem aviso).
     */
    public record Repeticao(@NotNull TipoDeRepeticao tipo, Set<String> diasDaSemana, LocalDate ate,
                            Integer vezes) { }

    /** Cancelar o compromisso inteiro ({@code true}, todos os participantes) ou reabrir ({@code false}). */
    public record CancelamentoRequest(@NotNull Boolean cancelado, @NotNull Long versao) { }

    /** A situação de um participante: realizado e falta só depois do início do compromisso. */
    public record SituacaoDoAlunoRequest(@NotNull SituacaoCompromisso situacao, @NotNull Long versao) { }

    /** Um participante para a equipe: {@code id} é o do aluno (é o da rota da situação dele). */
    public record Participante(UUID id, String nome, SituacaoCompromisso situacao, ConfirmacaoDePresenca confirmacao) { }

    /**
     * Um compromisso para a equipe. {@code observacao} sai nula sem {@code ALUNO_SENSIVEL_LER}. {@code data} e
     * {@code hora} ("HH:mm") são do início em Brasília. A situação de cada aluno está em {@code participantes} (por nome);
     * {@code cancelado} é o compromisso inteiro. Numa série, {@code serieId} liga as ocorrências, {@code ocorrenciaDaSerie}
     * é a posição desta (1 a N, por início, contando as canceladas) e {@code totalDaSerie} é N; os três são nulos no
     * compromisso avulso. {@code lembretesMinutos} são as antecedências dos lembretes (vazia = sem lembrete).
     */
    public record CompromissoResponse(UUID id, UUID responsavelId, String responsavelNome, Instant inicio, Instant fim,
                                      LocalDate data, String hora, String horaFim, int duracaoMinutos, String local,
                                      String observacao, boolean cancelado, List<Participante> participantes,
                                      long versao, UUID serieId, Integer ocorrenciaDaSerie, Integer totalDaSerie,
                                      List<Integer> lembretesMinutos, TipoDeCompromisso tipo, String linkChamada) { }

    /**
     * Um fato do histórico do compromisso (V200), só para a equipe que já o vê: {@code porNome} é o membro que fez (nulo se
     * saiu ou foi o sistema), {@code em} quando, {@code de} o início anterior (só {@code REMARCADO}) e {@code alunoNome} o
     * aluno (só {@code REALIZADO} e {@code FALTOU}). Nunca a observação.
     */
    public record EventoDoHistorico(TipoDoHistorico tipo, String porNome, Instant em, Instant de, String alunoNome) { }

    /** O histórico de um compromisso, do mais antigo ao mais novo; vazio nos anteriores à V200. */
    public record HistoricoDoCompromissoResponse(List<EventoDoHistorico> eventos) { }

    /** Aluno que já tem outro compromisso sobreposto (só aviso): id e nome, sem horário nem observação do outro. */
    public record AlunoOcupado(UUID id, String nome) { }

    /**
     * O que o aluno vê dos próprios compromissos: quando, onde, com quem e a situação DELE. Sem a observação (texto de
     * trabalho da equipe), sem a lista de participantes e sem ids de aluno ou da equipe (o {@code id} é o do compromisso).
     * {@code lembretesMinutos} são as antecedências dos lembretes (o app agenda a notificação local).
     */
    public record CompromissoDoAluno(UUID id, Instant inicio, Instant fim, LocalDate data, String hora, String horaFim,
                                     int duracaoMinutos, String local, SituacaoCompromisso situacao,
                                     String responsavelNome, List<Integer> lembretesMinutos, String linkChamada,
                                     ConfirmacaoDePresenca confirmacao) { }

    /** A resposta do aluno ({@code POST /aluno/compromissos/{id}/confirmacao}); {@code inicio} é o horário que ele viu. */
    public record ConfirmacaoRequest(@NotNull ConfirmacaoDePresenca resposta, @NotNull Instant inicio) { }

    /** De onde vem um item das agendas extras de leitura. */
    public enum TipoExtra { COBRANCA, CONTRATO, ANIVERSARIO }

    /**
     * Um dia das agendas extras (leitura): cobrança a vencer, fim de contrato ou aniversário. {@code valorCentavos} só na
     * cobrança. Sem ano nem idade no aniversário. Dado pessoal e financeiro: nunca em log.
     */
    public record ItemExtra(TipoExtra tipo, LocalDate data, UUID alunoId, String alunoNome, Long valorCentavos) {
        @Override
        public String toString() {
            return "ItemExtra[" + tipo + "]";
        }
    }

    /**
     * Seção {@code compromissos} da exportação do aluno (LGPD): o compromisso com a situação DELE, sem os nomes dos outros
     * participantes. Com mais de um participante a {@code observacao} sai nula (texto compartilhado da equipe, pode citar
     * outro aluno).
     */
    public record CompromissoExportado(UUID id, Instant inicio, LocalDate data, String hora, int duracaoMinutos,
                                       String local, String observacao, SituacaoCompromisso situacao,
                                       String responsavelNome, Instant criadoEm, TipoDeCompromisso tipo,
                                       String linkChamada, ConfirmacaoDePresenca confirmacao) { }

    /**
     * Um aviso de compromisso para o aluno (D12): só o que o app precisa para montar o texto (tipo, quando e com quem). O
     * {@code inicio} e o {@code responsavelNome} são a cópia do momento do aviso; {@code responsavelNome} nulo = "a equipe".
     * Nunca traz observação, local, id de compromisso, de aluno ou da equipe, nem o nome de outro aluno.
     */
    public record AvisoDeCompromisso(UUID id, TipoAvisoCompromisso tipo, Instant inicio, String responsavelNome) { }

    /**
     * Seção {@code avisosDeCompromisso} da exportação do aluno (LGPD): o tipo, a data do compromisso no aviso e as datas de
     * criação e de visto ({@code vistoEm} nulo = ainda não visto). Nada de ids, do responsável nem de outros alunos.
     */
    public record AvisoExportado(TipoAvisoCompromisso tipo, Instant inicio, Instant criadoEm, Instant vistoEm) { }
}
