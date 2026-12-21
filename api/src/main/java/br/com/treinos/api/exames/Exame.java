package br.com.treinos.api.exames;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Um exame de sangue do aluno (V169; dado de saúde, LGPD). Guarda só a data, o laboratório, quem enviou, se os valores já foram
 * conferidos e o tipo do original no bucket; os valores ficam em {@link ExameMarcador}. Nunca em log, auditoria, erro nem
 * {@code toString}. O app não interpreta nada: ver {@code docs/planos/exames-de-sangue-21-12.md}.
 */
@Entity
@Table(name = "exame")
public class Exame {

    public static final String ORIGEM_ALUNO = "ALUNO";
    public static final String ORIGEM_TREINADOR = "TREINADOR";
    public static final String ENVIADO_PELO_ALUNO = "ENVIADO_PELO_ALUNO";
    public static final String CONFERIDO = "CONFERIDO";

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(name = "data_coleta", nullable = false)
    private LocalDate dataColeta;
    private String laboratorio;
    @Column(nullable = false, updatable = false)
    private String origem;
    @Column(nullable = false)
    private String situacao;
    @Column(name = "conferido_em")
    private Instant conferidoEm;
    @Column(name = "arquivo_tipo")
    private String arquivoTipo;
    @Column(name = "arquivo_tamanho")
    private Integer arquivoTamanho;
    @Version
    @Column(nullable = false)
    private Long versao;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;

    protected Exame() {
    }

    /** O treinador que cadastra já nasce conferindo; o aluno nasce {@code ENVIADO_PELO_ALUNO}. */
    Exame(UUID alunoId, LocalDate dataColeta, String laboratorio, String origem, Instant agora) {
        this.id = UUID.randomUUID();
        this.alunoId = alunoId;
        this.dataColeta = dataColeta;
        this.laboratorio = laboratorio;
        this.origem = origem;
        this.criadoEm = agora;
        this.atualizadoEm = agora;
        if (ORIGEM_TREINADOR.equals(origem)) {
            this.situacao = CONFERIDO;
            this.conferidoEm = agora;
        } else {
            this.situacao = ENVIADO_PELO_ALUNO;
        }
    }

    void alterarDados(LocalDate dataColeta, String laboratorio, Instant agora) {
        this.dataColeta = dataColeta;
        this.laboratorio = laboratorio;
        this.atualizadoEm = agora;
    }

    void conferir(Instant agora) {
        this.situacao = CONFERIDO;
        this.conferidoEm = agora;
        this.atualizadoEm = agora;
    }

    void guardarArquivo(String tipo, int tamanho, Instant agora) {
        this.arquivoTipo = tipo;
        this.arquivoTamanho = tamanho;
        this.atualizadoEm = agora;
    }

    boolean estaConferido() {
        return CONFERIDO.equals(situacao);
    }

    boolean temArquivo() {
        return arquivoTipo != null;
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getAlunoId() { return alunoId; }
    public LocalDate getDataColeta() { return dataColeta; }
    public String getLaboratorio() { return laboratorio; }
    public String getOrigem() { return origem; }
    public String getSituacao() { return situacao; }
    public Instant getConferidoEm() { return conferidoEm; }
    public String getArquivoTipo() { return arquivoTipo; }
    public Integer getArquivoTamanho() { return arquivoTamanho; }
    public Instant getCriadoEm() { return criadoEm; }

    @Override
    public String toString() {
        return "Exame[" + id + "]";
    }
}
