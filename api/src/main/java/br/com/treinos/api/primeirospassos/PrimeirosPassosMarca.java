package br.com.treinos.api.primeirospassos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.io.Serializable;
import java.time.Instant;
import java.util.UUID;

/** O que os Primeiros passos não conseguem ler do dado real (V291): chave {@code (usuario_id, marca)}. */
@Entity
@Table(name = "primeiros_passos_marca")
@IdClass(PrimeirosPassosMarca.Chave.class)
public class PrimeirosPassosMarca {

    /** {@code DISPENSADO} vale só para a pessoa; as outras são "já conferi" e valem para a consultoria toda. */
    public enum Marca { DISPENSADO, VER_COMO_ALUNO, FREQUENCIA, ACESSO, METODOLOGIA, ALIMENTOS }

    /** Chave composta; os nomes são os dos campos {@code @Id}. */
    public record Chave(UUID usuarioId, Marca marca) implements Serializable {
    }

    @Id
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;
    @Id
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Marca marca;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected PrimeirosPassosMarca() {
    }

    PrimeirosPassosMarca(UUID usuarioId, Marca marca, Instant agora) {
        this.usuarioId = usuarioId;
        this.marca = marca;
        this.criadoEm = agora;
    }
}
