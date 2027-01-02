package br.com.treinos.api.pastas;

import br.com.treinos.api.planos.dto.PlanoDtos.PlanoResumo;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Contratos HTTP das pastas de plano. */
public final class PastaDtos {

    private PastaDtos() { }

    public record PastaRequest(@NotBlank @Size(max = 120) String titulo, LocalDate inicio, LocalDate fim) {
    }

    /**
     * Replicar a pasta (Renovar e Copiar para outro período). {@code finalizarOrigem}: conclui a pasta de origem no mesmo
     * passo, sem registrar peso; ausente ou nulo = não finaliza. Origem já concluída fica como está.
     * {@code iniciar}: publica a pasta nova na mesma transação (início depois de hoje, em Brasília, agenda para ele);
     * ausente ou nulo = planos em rascunho. {@code avisarAluno} (ausente = avisa) e {@code confirmarAvisos} (ausente =
     * não) só valem com {@code iniciar} e têm o sentido do publicar da pasta.
     */
    public record ReplicarPastaRequest(@NotBlank @Size(max = 120) String titulo, LocalDate inicio, LocalDate fim,
                                       Boolean finalizarOrigem, Boolean iniciar, Boolean avisarAluno,
                                       Boolean confirmarAvisos, @Size(max = 64) String assinaturaDosAlertas) {
    }

    /**
     * {@code liberarEm}: o dia em que o aluno passa a ver o plano novo desta pasta (o menor entre os planos agendados dela);
     * nulo = nada agendado (o selo "Agendado para dd/mm"). {@code atualizacoes}: os itens vivos da lista de atualizações da
     * pasta. {@code questionarioId}: o do item "No fim do período" (nulo = o do aluno, ou sem esse item); shortcut: fica pelo
     * app instalado sem OTA (D15), que lê o questionário da pasta aqui; sai no passo 5. Só o {@code PastaService} monta.
     */
    public record PastaResumo(UUID id, UUID alunoId, String titulo, LocalDate inicio, LocalDate fim,
                              Instant concluidaEm, UUID questionarioId, LocalDate liberarEm, List<ItemDeAtualizacao> atualizacoes,
                              boolean atualizacaoRespondida) {
        public static PastaResumo de(PastaPlano p, LocalDate liberarEm, List<ItemDeAtualizacao> atualizacoes, boolean respondida) {
            UUID doFim = atualizacoes.stream().filter(i -> "FIM".equals(i.tipo())).findFirst()
                    .map(ItemDeAtualizacao::questionarioId).orElse(null);
            return new PastaResumo(p.getId(), p.getAlunoId(), p.getTitulo(), p.getInicio(), p.getFim(),
                    p.getConcluidaEm(), doFim, liberarEm, atualizacoes, respondida);
        }
    }

    /**
     * Item vivo da lista de atualizações da pasta: {@code tipo} FIM, SEMANAS, MENSAL ou DATA; {@code semanas} só em SEMANAS;
     * {@code data} só em DATA; {@code questionarioId} nulo = o do aluno.
     */
    public record ItemDeAtualizacao(UUID id, String tipo, Integer semanas, LocalDate data, UUID questionarioId) {
    }

    /** Pasta vigente do aluno; {@code pasta} nulo = nenhuma. */
    public record PastaVigenteResposta(PastaResumo pasta) {
    }

    /**
     * Publicar tudo. {@code confirmarAvisos} tem o mesmo sentido da publicação de um plano só. {@code versoes} é
     * {@code {planoId: versao}} (a {@code versao} do lock otimista de cada plano) dos planos da pasta que a tela viu:
     * obrigatório, pode ser vazio. Plano pendente cuja versão atual difira da enviada, ou que não esteja no mapa, dá 409
     * {@code CONFLITO_EDICAO} e nada é publicado. Ids a mais no mapa são ignorados.
     * {@code liberarEm} (dia de Brasília, de amanhã em diante) vale para todos os planos publicados agora; vazio libera na hora.
     * {@code avisarAluno}: avisa o aluno (aviso no app e push) quando liberar; ausente = avisa.
     */
    public record PublicarPastaRequest(boolean confirmarAvisos, @NotNull Map<UUID, @NotNull Long> versoes,
                                       LocalDate liberarEm, Boolean avisarAluno, @Size(max = 64) String assinaturaDosAlertas) {
        public PublicarPastaRequest(boolean confirmarAvisos, Map<UUID, Long> versoes) {
            this(confirmarAvisos, versoes, null, null, null);
        }
    }

    /** {@code tipo}: {@code treino}, {@code dieta} ou {@code mobilidade}. {@code liberarEm} nulo = liberado na hora. */
    public record PlanoPublicadoNaPasta(String tipo, UUID planoId, int versao, LocalDate liberarEm) {
    }

    /**
     * Plano que ficou como estava: já publicado e sem alteração no rascunho depois disso. Só aparecem os tipos que a
     * pessoa pode ler ({@code TREINO_LER} para treino e mobilidade, {@code DIETA_LER} para dieta).
     */
    public record PlanoPuladoNaPasta(String tipo, UUID planoId) {
    }

    public record PublicarPastaResposta(List<PlanoPublicadoNaPasta> publicados, List<PlanoPuladoNaPasta> pulados) {
    }

    /** Copia a pasta para outro aluno: o destino recebe uma pasta nova com este título e período. */
    public record CopiarPastaRequest(@NotNull UUID alunoId, @NotBlank @Size(max = 120) String titulo,
                                     LocalDate inicio, LocalDate fim) {
    }

    public record PlanoCopiadoDaPasta(String tipo, UUID planoId) {
    }

    /**
     * Tipo de plano da origem que a cópia não levou. {@code tipo} em minúsculas, como em {@link PlanoCopiadoDaPasta};
     * {@code motivo} é um código fixo ({@link PastaService#MOTIVO_FORA_DO_PLANO}). Sem dado de pessoa.
     */
    public record PlanoPuladoNaCopia(String tipo, String motivo) {
    }

    /** {@code pulados}: o que existia na origem e não foi copiado (mobilidade com a funcionalidade desligada no plano). */
    public record CopiarPastaResposta(UUID pastaId, List<PlanoCopiadoDaPasta> planos, List<PlanoPuladoNaCopia> pulados) {
    }

    /**
     * Mover um plano para outra pasta aberta do mesmo aluno. {@code versao} é o lock otimista do plano que a tela leu (outra
     * aba que salvou, publicou ou já moveu = 409 {@code CONFLITO_EDICAO}). {@code inicio} e {@code fim} são o período do destino
     * que a confirmação mostrou (nulos = sem data); se a pasta mudou, também é 409.
     */
    public record MoverPlanoRequest(@NotNull UUID pastaId, @NotNull Long versao, LocalDate inicio, LocalDate fim) {
    }

    /** {@code origemVazia}: a pasta de onde o plano saiu ficou sem plano de nenhum tipo (a tela oferece excluí-la). */
    public record MoverPlanoResposta(PlanoResumo plano, boolean origemVazia) {
    }

    /** Peso (e a data dele) que a atualização enviada da pasta gravou; ambos nulos quando não há. Nunca zero. */
    public record PesoSugeridoDaPasta(BigDecimal pesoKg, LocalDate data) {
    }

    /**
     * Finalizar a pasta. Peso e observação são opcionais e vão para o registro de peso do aluno; a observação só vale
     * junto com o peso. {@code data} vazia = hoje.
     */
    public record FinalizarRequest(
            LocalDate data,
            @DecimalMin(value = "0", inclusive = false) @DecimalMax(value = "500", inclusive = false)
            @Digits(integer = 3, fraction = 2) BigDecimal pesoKg,
            @Size(max = 300) String observacao) {
    }
}
