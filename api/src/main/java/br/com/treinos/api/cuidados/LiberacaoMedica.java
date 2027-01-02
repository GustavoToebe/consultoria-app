package br.com.treinos.api.cuidados;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Liberação médica: só registro, com validade. O id é também o do anexo no bucket, por isso nasce no serviço. */
@Entity
@Table(name = "liberacao_medica")
public class LiberacaoMedica {

    @Id
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    private LocalDate data;

    private LocalDate validade;

    @Column(name = "arquivo_tipo")
    private String arquivoTipo;

    @Column(name = "arquivo_tamanho")
    private Integer arquivoTamanho;

    @Column(name = "registrado_por", nullable = false, updatable = false)
    private UUID registradoPor;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    /** A chave do registro, nascida no aparelho: o reenvio não duplica. */
    @Column(name = "id_no_aparelho", updatable = false)
    private UUID pedidoId;

    protected LiberacaoMedica() {
    }

    public LiberacaoMedica(UUID id, UUID alunoId, LocalDate data, LocalDate validade, String arquivoTipo, Integer arquivoTamanho,
                           UUID registradoPor, UUID pedidoId) {
        this.pedidoId = pedidoId;
        this.id = id;
        this.alunoId = alunoId;
        this.data = data;
        this.validade = validade;
        this.arquivoTipo = arquivoTipo;
        this.arquivoTamanho = arquivoTamanho;
        this.registradoPor = registradoPor;
        this.criadoEm = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public LocalDate getData() {
        return data;
    }

    public LocalDate getValidade() {
        return validade;
    }

    public String getArquivoTipo() {
        return arquivoTipo;
    }

    public Integer getArquivoTamanho() {
        return arquivoTamanho;
    }

    public UUID getRegistradoPor() {
        return registradoPor;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }
}
