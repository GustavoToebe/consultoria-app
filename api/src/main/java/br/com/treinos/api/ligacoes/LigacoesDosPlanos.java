package br.com.treinos.api.ligacoes;

import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** O que quem lê ou copia o plano (e quem calcula recordes) usa das ligações. Sempre pelo {@code @TenantId}, numa transação. */
@Component
public class LigacoesDosPlanos {

    private final LigacaoDeExercicioRepository ligacoes;

    public LigacoesDosPlanos(LigacaoDeExercicioRepository ligacoes) {
        this.ligacoes = ligacoes;
    }

    /** Ativas e desfeitas de cada plano; plano sem ligação não aparece no mapa. */
    public Map<UUID, List<RegrasDeLigacao.Ligacao>> dos(Collection<UUID> planoIds) {
        return planoIds.isEmpty() ? Map.of() : ligacoes.findByPlanoIdIn(planoIds).stream().collect(Collectors.groupingBy(
                LigacaoDeExercicio::getPlanoId, Collectors.mapping(LigacaoDeExercicio::regra, Collectors.toList())));
    }

    public List<RegrasDeLigacao.Ligacao> doPlano(UUID planoId) {
        return planoId == null ? List.of() : dos(List.of(planoId)).getOrDefault(planoId, List.of());
    }

    /**
     * O que um rascunho gravado desde {@code rascunhoAlteradoEm} pode estar devolvendo: as ativas e as desfeitas depois (o
     * editor aberto antes do desfazer ainda tem o id).
     */
    public List<RegrasDeLigacao.Ligacao> queOEditorPodeDevolver(UUID planoId, Instant rascunhoAlteradoEm) {
        List<RegrasDeLigacao.Ligacao> lista = new ArrayList<>();
        for (LigacaoDeExercicio l : ligacoes.findByPlanoIdIn(List.of(planoId))) {
            if (l.getDesfeitaEm() == null || l.getDesfeitaEm().isAfter(rascunhoAlteradoEm)) {
                lista.add(l.regra());
            }
        }
        return lista;
    }

    /** Replicar e copiar: o plano novo nasce com as ligações ativas da origem, em linhas próprias. */
    public void copiar(UUID origemId, UUID novoAlunoId, UUID novoPlanoId) {
        ligacoes.saveAll(ligacoes.findByPlanoIdIn(List.of(origemId)).stream().filter(l -> l.getDesfeitaEm() == null)
                .map(l -> l.para(novoAlunoId, novoPlanoId)).toList());
    }

    public List<LigacaoDtos.LigacaoExportada> exportar(UUID alunoId) {
        return ligacoes.findByAlunoIdIn(List.of(alunoId)).stream()
                .map(l -> new LigacaoDtos.LigacaoExportada(l.getNome(), l.isCardio(), l.getExercicioId(), l.getCriadaEm(),
                        l.getDesfeitaEm())).toList();
    }

    /** Dia (Brasília) de cada ligação dos alunos: as séries etiquetadas até ele não geram recorde. */
    public Map<UUID, LocalDate> dias(Collection<UUID> alunoIds) {
        Map<UUID, LocalDate> dias = new HashMap<>();
        if (!alunoIds.isEmpty()) {
            ligacoes.findByAlunoIdIn(alunoIds)
                    .forEach(l -> dias.put(l.getId(), LocalDate.ofInstant(l.getCriadaEm(), Fuso.BRASILIA)));
        }
        return dias;
    }
}
