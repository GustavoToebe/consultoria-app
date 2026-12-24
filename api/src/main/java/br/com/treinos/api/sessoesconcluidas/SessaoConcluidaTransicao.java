package br.com.treinos.api.sessoesconcluidas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Quando a sessão passou a contar como treino concluído, ou deixou de contar (V236). Só leitura pelo JPA: grava o
 * {@link SessaoConcluidaUpsert}, na transação do registro. {@code emExato} falso = registro anterior à V236, em que {@code em} é a
 * última gravação conhecida (o treino estava concluído até ali; o instante da conclusão não existe).
 */
@Entity
@Immutable
@Table(name = "sessao_concluida_transicao")
class SessaoConcluidaTransicao {

    @Id
    private Long id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "sessao_concluida_id", nullable = false)
    private UUID sessaoConcluidaId;

    @Column(name = "treino_concluido", nullable = false)
    private boolean treinoConcluido;

    @Column(nullable = false)
    private Instant em;

    @Column(name = "em_exato", nullable = false)
    private boolean emExato;

    protected SessaoConcluidaTransicao() {}
}
