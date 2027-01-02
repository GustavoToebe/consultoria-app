package br.com.treinos.api.ligacoes;

import br.com.treinos.api.execucao.HistoricoService;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Regra pura da ligação guardada ao lado do plano (item 52). Vale por NOME dentro de um plano ou modelo: item sem
 * {@code exercicioId}, com o mesmo nome e o mesmo tipo (cardio ou não). Trocar o nome ou o exercício do item basta para a
 * ligação deixar de valer para ele. Nada aqui grava: a versão publicada continua como foi publicada.
 */
public final class RegrasDeLigacao {

    /** {@code ativa} falso = desfeita: não preenche nada, mas o aparelho atrasado ainda pode mandar o id dela. */
    public record Ligacao(UUID id, String chave, boolean cardio, UUID exercicioId, boolean ativa) {
        public Nome nome() {
            return new Nome(chave, cardio);
        }
    }

    /** O que identifica um nome sem ligação. */
    public record Nome(String chave, boolean cardio) {
    }

    private RegrasDeLigacao() {
    }

    /** Sem acento, caixa e espaço sobrando: a mesma chave do histórico. Nulo = sem nome. */
    public static String chave(String nome) {
        return HistoricoService.chaveDoNome(nome);
    }

    /** O nome do item, se ele está sem ligação com a biblioteca no próprio conteúdo; senão nulo. */
    public static Nome nomeSemLigacao(ExercicioPlano e) {
        String chave = e.exercicioId() == null ? chave(e.nome()) : null;
        return chave == null ? null : new Nome(chave, e.deCardio());
    }

    /** Preenche {@code exercicioId} dos itens cobertos pelas ligações ativas; sem nenhuma, devolve o próprio conteúdo. */
    public static ConteudoTreino aplicar(ConteudoTreino conteudo, Collection<Ligacao> ligacoes) {
        Map<Nome, UUID> ativas = new HashMap<>();
        ligacoes.stream().filter(Ligacao::ativa).forEach(l -> ativas.put(l.nome(), l.exercicioId()));
        if (ativas.isEmpty()) {
            return conteudo;
        }
        return conteudo.comExercicios(e -> {
            UUID id = ativas.get(nomeSemLigacao(e));
            return id == null ? e : e.comExercicioId(id);
        });
    }

    /**
     * No modelo o id vai para o conteúdo: liga os itens sem exercício com o nome de {@code ligacao} e junta os uids deles em
     * {@code marcados} (item sem uid ganha um), para o desfazer tirar só esses.
     */
    static ConteudoTreino marcar(ConteudoTreino conteudo, Ligacao ligacao, Collection<UUID> marcados) {
        return conteudo.comExercicios(e -> {
            if (!ligacao.nome().equals(nomeSemLigacao(e))) {
                return e;
            }
            UUID uid = e.uid() == null ? UUID.randomUUID() : e.uid();
            marcados.add(uid);
            return e.comSeries(uid, e.series()).comExercicioId(ligacao.exercicioId());
        });
    }

    /** O desfazer do modelo: tira o exercício só dos itens marcados que seguem com o mesmo nome, tipo e exercício. */
    static ConteudoTreino desmarcar(ConteudoTreino conteudo, Ligacao ligacao, Collection<UUID> marcados) {
        return conteudo.comExercicios(e -> e.uid() != null && marcados.contains(e.uid())
                && ligacao.exercicioId().equals(e.exercicioId()) && ligacao.cardio() == e.deCardio()
                && ligacao.chave().equals(chave(e.nome())) ? e.comExercicioId(null) : e);
    }

    /**
     * Antes de gravar o rascunho: o editor devolve o que recebeu, e o id que veio de uma ligação de {@code ligacoes} não pode
     * ser gravado no conteúdo. Fica o id que o item (mesmo uid) já tinha gravado em {@code atual}.
     */
    public static ConteudoTreino retirar(ConteudoTreino novo, ConteudoTreino atual, Collection<Ligacao> ligacoes) {
        if (ligacoes.isEmpty()) {
            return novo;
        }
        Map<UUID, UUID> gravados = new HashMap<>();
        atual.todasAsSessoes().forEach(s -> s.exerciciosOuVazio().forEach(e -> {
            if (e.uid() != null && e.exercicioId() != null) {
                gravados.put(e.uid(), e.exercicioId());
            }
        }));
        return novo.comExercicios(e -> {
            String chave = e.exercicioId() == null ? null : chave(e.nome());
            if (chave == null || Objects.equals(gravados.get(e.uid()), e.exercicioId())) {
                return e;
            }
            boolean daLigacao = ligacoes.stream().anyMatch(l -> l.exercicioId().equals(e.exercicioId())
                    && l.cardio() == e.deCardio() && l.chave().equals(chave));
            return daLigacao ? e.comExercicioId(null) : e;
        });
    }
}
