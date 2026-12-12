package br.com.treinos.api.numeros;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Datas de uma atualização, com a pasta a que pertence: é o que o relatório precisa para classificar no prazo ou atrasada.
 * {@code pastaId}, {@code alunoId} e {@code pastaFim} servem só para saber se a pasta era a vigente no prazo original
 * ({@link VigenciaNaData}); nunca vão para a resposta. As datas de situação do aluno dizem se ele estava ativo no prazo.
 * {@code tipo}: a frequência do item da ocorrência (a vigência da recorrente é conferida na data dela, não no fim da pasta).
 */
public record LinhaPrazo(UUID pastaId, UUID alunoId, LocalDate pastaFim, LocalDate dataAtualizacao, LocalDate atrasoAte,
                         Instant enviadaEm, Instant alunoCriadoEm, Instant alunoInativadoEm, Instant alunoAnonimizadoEm,
                         br.com.treinos.api.atualizacoes.AtualizacaoItem.Tipo tipo) {

    /** A data em que a pasta precisa ser a vigente: o fim, no "No fim do período" (a regra de sempre); a da ocorrência, nas outras. */
    public LocalDate dataDaVigencia() {
        return tipo == br.com.treinos.api.atualizacoes.AtualizacaoItem.Tipo.FIM && pastaFim != null ? pastaFim : dataAtualizacao;
    }
}
