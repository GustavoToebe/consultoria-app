package br.com.treinos.api.atualizacoes;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Uma linha por ocorrência de atualização da pasta vigente de cada aluno ativo, lida numa consulta só (painel e listas). Toda
 * ocorrência é gravada (V153): a linha com {@code atualizacaoId} nulo é só a do aluno de pasta vigente sem nenhum item, que
 * conta como "com pasta" e não entra nas abas. {@code responsavelId} é o do aluno, para os filtros de responsável da lista
 * (vários de uma vez e "sem responsável"). {@code tipo}/{@code semanas}: a frequência do item. {@code pastaAnterior} só é
 * verdadeiro nas linhas de {@link AtualizacaoRepository#ENVIADAS} de pasta que não é mais a vigente; {@code enviadaEm} só vem nelas.
 */
public record LinhaAtualizacao(UUID alunoId, String nomeAluno, UUID pastaId, LocalDate fimDaPasta,
        UUID atualizacaoId, LocalDate dataAtualizacao, LocalDate atrasoAte, String estado, UUID responsavelId,
        AtualizacaoItem.Tipo tipo, Short semanas, boolean pastaAnterior, Instant enviadaEm) {

    /** A linha da pasta vigente ({@code linhasDoPainel}, {@code linhasDosAlunos}). */
    public LinhaAtualizacao(UUID alunoId, String nomeAluno, UUID pastaId, LocalDate fimDaPasta,
            UUID atualizacaoId, LocalDate dataAtualizacao, LocalDate atrasoAte, String estado, UUID responsavelId,
            AtualizacaoItem.Tipo tipo, Short semanas) {
        this(alunoId, nomeAluno, pastaId, fimDaPasta, atualizacaoId, dataAtualizacao, atrasoAte, estado, responsavelId, tipo, semanas, false, null);
    }

    public LocalDate data() {
        return dataAtualizacao;
    }

    /** Há ocorrência (o aluno de pasta sem itens vem com tudo nulo). */
    public boolean temOcorrencia() {
        return atualizacaoId != null;
    }
}
