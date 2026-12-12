package br.com.treinos.api.atualizacoes;

import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Item da lista de atualizações (V152): um questionário e uma frequência. {@code pastaId} nulo = item da lista padrão da
 * consultoria, que toda pasta nova recebe. Item de pasta removido fica (as enviadas continuam apontando para ele).
 */
@Entity @Table(name = "atualizacao_item")
public class AtualizacaoItem {
    public enum Tipo { FIM, SEMANAS, MENSAL, DATA }

    @Id private UUID id;
    @TenantId @Column(name = "consultoria_id", nullable = false, updatable = false) private UUID consultoriaId;
    @Column(name = "pasta_id", updatable = false) private UUID pastaId;
    @Enumerated(EnumType.STRING) @Column(nullable = false, updatable = false) private Tipo tipo;
    @Column(updatable = false) private Short semanas;
    @Column(updatable = false) private LocalDate data;
    /** Nulo = o questionário do aluno. */
    @Column(name = "questionario_id") private UUID questionarioId;
    /** "Vale desde" das recorrentes: ocorrência anterior a este dia não nasce. */
    @Column(name = "criado_em", nullable = false, updatable = false) private Instant criadoEm;
    @Column(name = "removido_em") private Instant removidoEm;

    protected AtualizacaoItem() { }

    public AtualizacaoItem(UUID pastaId, Tipo tipo, Integer semanas, LocalDate data, UUID questionarioId, Instant criadoEm) {
        this.id = UUID.randomUUID();
        this.pastaId = pastaId;
        this.tipo = tipo;
        this.semanas = semanas == null ? null : semanas.shortValue();
        this.data = data;
        this.questionarioId = questionarioId;
        this.criadoEm = criadoEm;
    }

    public void trocarQuestionario(UUID questionarioId) { this.questionarioId = questionarioId; }
    public void remover(Instant quando) { this.removidoEm = quando; }

    public UUID getId() { return id; }
    public UUID getPastaId() { return pastaId; }
    public Tipo getTipo() { return tipo; }
    public Integer getSemanas() { return semanas == null ? null : semanas.intValue(); }
    public LocalDate getData() { return data; }
    public UUID getQuestionarioId() { return questionarioId; }
    public Instant getCriadoEm() { return criadoEm; }
    public Instant getRemovidoEm() { return removidoEm; }
    public boolean isVivo() { return removidoEm == null; }
}
