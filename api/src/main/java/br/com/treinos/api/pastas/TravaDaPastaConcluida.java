package br.com.treinos.api.pastas;

import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.mobilidade.PlanoMobilidadeService;
import br.com.treinos.api.treino.PlanoTreinoService;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Trava da pasta concluída (D5 e D6 de {@code docs/planos/pedidos-saraiva-01-12.md}) para o que o aluno registra pela fila do
 * aparelho: séries do treino ({@code SincronizacaoService}) e itens da mobilidade ({@code MobilidadeRegistroService}).
 *
 * <p>Regra: o registro é recusado ({@code RECUSADO}, {@link #CODIGO}, {@link #MOTIVO}, sem derrubar o lote) quando a pasta do
 * plano executado está concluída, <b>não é a atual</b> do aluno e a data do registro é <b>depois do dia-limite</b>: o maior
 * entre o dia da conclusão e o {@code inicio} da pasta atual, quando houver ("Copiar e agendar" com "Finalizar" conclui a
 * origem dias antes de a nova começar). O que foi feito até o dia-limite, inclusive, entra mesmo sincronizado depois (treino
 * offline nunca se perde), e a pasta concluída que ainda é a atual (renovou, mas a pasta nova ainda não foi publicada) segue
 * aceitando tudo (D5).</p>
 *
 * <p>Dia: a data do registro já é o dia do treino no aparelho, e a conclusão ({@code concluida_em}, um instante) vira o dia de
 * Brasília ({@link Fuso#BRASILIA}), o mesmo fuso do "hoje" da janela de 60 dias dos lotes. Comparar por dia, e não pelo
 * instante, aceita o treino da noite do dia em que a pasta foi finalizada.</p>
 *
 * <p>"Atual" = a pasta do plano ativo do aluno: a do treino, senão a da dieta, senão a da mobilidade (a mesma noção da lista
 * {@code GET /aluno/pastas} e do pacote offline), calculada no momento do envio. Plano sem pasta nunca trava. Reabrir a pasta
 * ({@code concluida_em} nulo) solta a trava; o que o aparelho já marcou como falha só volta pelo "tentar de novo".</p>
 */
@Component
public class TravaDaPastaConcluida {

    public static final String CODIGO = "PASTA_CONCLUIDA";
    public static final String MOTIVO = "Pasta concluída: registro com data depois da conclusão não é aceito.";

    private final PastaRepository pastas;
    private final PlanoTreinoService treinos;
    private final PlanoDietaService dietas;
    private final PlanoMobilidadeService mobilidades;

    public TravaDaPastaConcluida(PastaRepository pastas, PlanoTreinoService treinos, PlanoDietaService dietas,
                                 PlanoMobilidadeService mobilidades) {
        this.pastas = pastas;
        this.treinos = treinos;
        this.dietas = dietas;
        this.mobilidades = mobilidades;
    }

    /** A pasta atual do aluno (a do plano ativo: treino, dieta, mobilidade); nula = nenhuma. Chamar dentro de uma transação. */
    public UUID pastaAtual(UUID alunoId) {
        return treinos.versaoAtiva(alunoId).map(a -> a.plano().getPastaId())
                .or(() -> dietas.versaoAtiva(alunoId).map(a -> a.plano().getPastaId()))
                .or(() -> mobilidades.versaoAtiva(alunoId).map(a -> a.plano().getPastaId())).orElse(null);
    }

    /**
     * Das pastas de um lote (já conferidas como do aluno), o dia-limite das concluídas que não são a atual. A atual só é
     * calculada se alguma estiver concluída. Vazio = nada trava. Chamar dentro de uma transação.
     */
    public Map<UUID, LocalDate> travadas(UUID alunoId, Collection<UUID> pastaIds) {
        Map<UUID, LocalDate> concluidas = new HashMap<>();
        for (PastaPlano p : pastas.findAllById(pastaIds.stream().filter(Objects::nonNull).distinct().toList())) {
            if (p.getConcluidaEm() != null && alunoId.equals(p.getAlunoId())) {
                concluidas.put(p.getId(), diaDaConclusao(p.getConcluidaEm()));
            }
        }
        if (!concluidas.isEmpty()) {
            UUID atual = pastaAtual(alunoId);
            concluidas.remove(atual);
            if (atual != null) {
                pastas.findById(atual).map(PastaPlano::getInicio).ifPresent(inicio ->
                        concluidas.replaceAll((id, dia) -> dia.isBefore(inicio) ? inicio : dia));
            }
        }
        return concluidas;
    }

    /** Recusa o registro desta pasta nesta data? ({@code travadas} vem de {@link #travadas}.) */
    public static boolean recusa(Map<UUID, LocalDate> travadas, UUID pastaId, LocalDate data) {
        LocalDate dia = pastaId == null ? null : travadas.get(pastaId);
        return dia != null && data.isAfter(dia);
    }

    /** O dia de Brasília em que a pasta foi concluída. */
    public static LocalDate diaDaConclusao(Instant concluidaEm) {
        return concluidaEm.atZone(Fuso.BRASILIA).toLocalDate();
    }
}
