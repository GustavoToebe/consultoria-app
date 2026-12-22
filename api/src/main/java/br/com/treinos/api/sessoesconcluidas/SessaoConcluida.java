package br.com.treinos.api.sessoesconcluidas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Sessão do treino que o aluno concluiu (ou reabriu) num dia. Só leitura pelo JPA: a gravação é o upsert idempotente do
 * {@link SessaoConcluidaUpsert} (SQL nativo, com a consultoria e o aluno sempre explícitos). O {@code comentario} e o {@code nome} são dado
 * sensível do aluno: não vai a {@code toString}, log nem auditoria.
 */
@Entity
@Immutable
@Table(name = "sessao_concluida")
public class SessaoConcluida {

    @Id
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false)
    private UUID alunoId;

    @Column(name = "plano_versao_id", nullable = false)
    private UUID planoVersaoId;

    @Column(name = "sessao_uid", nullable = false)
    private UUID sessaoUid;

    @Column(nullable = false)
    private LocalDate data;

    @Column(nullable = false)
    private boolean concluida;

    private String resultado;

    @Column(name = "duracao_segundos")
    private Integer duracaoSegundos;

    private String comentario;

    /** Nome do treino que o aluno deu no registro (V199, até 120); nulo = o da sessão do plano. Texto livre: nunca em log. */
    private String nome;

    /** Quando o treino começou de verdade (V199); a {@code data} da sessão não muda. */
    @Column(name = "inicio_em")
    private Instant inicioEm;

    /** Esforço percebido de 0 a 10 (V199), opcional. */
    private Short esforco;

    @Column(nullable = false)
    private String situacao;

    /** V183: conclusão de sessão só de guia sem série marcada; não conta como treino com carga. Só a API a grava (upsert); só leitura aqui. */
    @Column(name = "so_guia", nullable = false, insertable = false, updatable = false)
    private boolean soGuia;

    /** Instante em que o servidor gravou a última mudança (a conclusão, enquanto ela vale); só leitura. */
    @Column(name = "atualizado_em", nullable = false, insertable = false, updatable = false)
    private Instant atualizadoEm;

    /** Quando o servidor recebeu o registro pela primeira vez (o prazo para sincronizar dos desafios); só leitura. */
    @Column(name = "criado_em", nullable = false, insertable = false, updatable = false)
    private Instant criadoEm;

    protected SessaoConcluida() {
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getAlunoId() { return alunoId; }
    public UUID getPlanoVersaoId() { return planoVersaoId; }
    public UUID getSessaoUid() { return sessaoUid; }
    public LocalDate getData() { return data; }
    public boolean isConcluida() { return concluida; }
    public String getResultado() { return resultado; }
    public Integer getDuracaoSegundos() { return duracaoSegundos; }
    public String getComentario() { return comentario; }
    public String getNome() { return nome; }
    public Instant getInicioEm() { return inicioEm; }
    public Short getEsforco() { return esforco; }
    public String getSituacao() { return situacao; }
    public boolean isSoGuia() { return soGuia; }
    public Instant getAtualizadoEm() { return atualizadoEm; }
    public Instant getCriadoEm() { return criadoEm; }

    @Override
    public String toString() {
        return "SessaoConcluida[id=" + id + "]";
    }
}
