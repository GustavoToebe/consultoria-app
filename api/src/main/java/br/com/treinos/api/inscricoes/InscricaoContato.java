package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.Crm.CanalDoContato;
import br.com.treinos.api.inscricoes.Crm.ResultadoDoContato;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Resultado de uma tentativa de contato (V421): como foi e se a pessoa respondeu. Só se acrescenta; sai junto com a
 * inscrição. Sem texto livre. Aparece no histórico do detalhe como evento {@code CONTATO}.
 */
@Entity
@Immutable
@Table(name = "inscricao_contato")
public class InscricaoContato {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "inscricao_id", nullable = false)
    private UUID inscricaoId;

    @Column(nullable = false)
    private int ciclo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private CanalDoContato canal;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ResultadoDoContato resultado;

    @Column(name = "autor_id")
    private UUID autorId;

    /** Um por pergunta "Como foi?": reenviar não registra outra tentativa. */
    @Column(name = "pedido_id", nullable = false)
    private UUID pedidoId;

    @Column(name = "criado_em", nullable = false)
    private Instant criadoEm = Instant.now();

    protected InscricaoContato() {
    }

    InscricaoContato(Inscricao i, CanalDoContato canal, ResultadoDoContato resultado, UUID autorId, UUID pedidoId) {
        this.inscricaoId = i.getId();
        this.ciclo = i.getCiclo();
        this.canal = canal;
        this.resultado = resultado;
        this.autorId = autorId;
        this.pedidoId = pedidoId;
    }

    public UUID getId() { return id; }
    public UUID getInscricaoId() { return inscricaoId; }
    public int getCiclo() { return ciclo; }
    public CanalDoContato getCanal() { return canal; }
    public ResultadoDoContato getResultado() { return resultado; }
    public UUID getAutorId() { return autorId; }
    public Instant getCriadoEm() { return criadoEm; }
}
