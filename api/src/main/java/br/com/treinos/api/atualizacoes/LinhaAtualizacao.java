package br.com.treinos.api.atualizacoes;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Uma linha por aluno ativo com pasta vigente, lida numa consulta só (painel e listas). A atualização nasce no primeiro
 * envio ou aviso de atraso: sem ela os campos de atualização vêm nulos e a data é o fim da pasta. {@code responsavelId} é o
 * do aluno, para os filtros de responsável da lista (vários de uma vez e "sem responsável"). {@code pastaAnterior} só é
 * verdadeiro nas linhas de {@link AtualizacaoRepository#ENVIADAS} de pasta que não é mais a vigente.
 */
public record LinhaAtualizacao(UUID alunoId, String nomeAluno, UUID pastaId, LocalDate fimDaPasta,
        UUID atualizacaoId, LocalDate dataAtualizacao, LocalDate atrasoAte, String estado, UUID responsavelId,
        boolean pastaAnterior) {

    /** A linha da pasta vigente ({@code linhasDoPainel}, {@code linhasDosAlunos}). */
    public LinhaAtualizacao(UUID alunoId, String nomeAluno, UUID pastaId, LocalDate fimDaPasta,
            UUID atualizacaoId, LocalDate dataAtualizacao, LocalDate atrasoAte, String estado, UUID responsavelId) {
        this(alunoId, nomeAluno, pastaId, fimDaPasta, atualizacaoId, dataAtualizacao, atrasoAte, estado, responsavelId, false);
    }

    public LocalDate data() {
        return dataAtualizacao != null ? dataAtualizacao : fimDaPasta;
    }
}
