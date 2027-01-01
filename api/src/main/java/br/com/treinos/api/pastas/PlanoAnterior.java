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
 * "Feito no plano anterior" (D6 de {@code docs/planos/pedidos-saraiva-01-12.md}, revista em 29/12): o que o aluno fez no plano
 * antigo que ainda estava no aparelho é <b>aceito</b>, na versão que ele fez, e só fica marcado para o treinador. Vale para
 * séries ({@code SincronizacaoService}), cardio do plano ({@code CardioService}) e mobilidade ({@code MobilidadeRegistroService}).
 *
 * <p>Marca quando a pasta do plano executado está concluída, <b>não é a atual</b> do aluno e a data do registro é <b>depois do
 * dia-limite</b>: o maior entre o dia da conclusão e a véspera do {@code inicio} da pasta atual, quando houver ("Copiar e
 * agendar" com "Finalizar" conclui a origem dias antes de a nova começar; no dia em que ela começa o antigo já é o plano
 * anterior). A pasta concluída que ainda é a atual (renovou, mas a nova não
 * foi publicada) não marca (D5). A decisão é a do primeiro recebimento e fica gravada no registro: reenvio, edição ou outra
 * pasta depois não a mudam.</p>
 *
 * <p>Dia: a data do registro já é o dia do treino no aparelho, e a conclusão ({@code concluida_em}, um instante) vira o dia de
 * Brasília ({@link Fuso#BRASILIA}).</p>
 *
 * <p>"Atual" = a pasta do plano ativo do aluno: a do treino, senão a da dieta, senão a da mobilidade (a mesma noção da lista
 * {@code GET /aluno/pastas} e do pacote offline), calculada no momento do envio. Plano sem pasta nunca marca.</p>
 */
@Component
public class PlanoAnterior {

    private final PastaRepository pastas;
    private final PlanoTreinoService treinos;
    private final PlanoDietaService dietas;
    private final PlanoMobilidadeService mobilidades;

    public PlanoAnterior(PastaRepository pastas, PlanoTreinoService treinos, PlanoDietaService dietas,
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
     * calculada se alguma estiver concluída. Vazio = nada a marcar. Chamar dentro de uma transação.
     */
    public Map<UUID, LocalDate> limites(UUID alunoId, Collection<UUID> pastaIds) {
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
                        concluidas.replaceAll((id, dia) -> dia.isBefore(inicio) ? inicio.minusDays(1) : dia));
            }
        }
        return concluidas;
    }

    /** O registro desta pasta, nesta data, foi feito no plano anterior? ({@code limites} vem de {@link #limites}.) */
    public static boolean marca(Map<UUID, LocalDate> limites, UUID pastaId, LocalDate data) {
        LocalDate dia = pastaId == null ? null : limites.get(pastaId);
        return dia != null && data.isAfter(dia);
    }

    /** O dia de Brasília em que a pasta foi concluída. */
    public static LocalDate diaDaConclusao(Instant concluidaEm) {
        return concluidaEm.atZone(Fuso.BRASILIA).toLocalDate();
    }
}
