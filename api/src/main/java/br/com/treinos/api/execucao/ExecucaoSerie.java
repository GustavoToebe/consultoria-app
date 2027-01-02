package br.com.treinos.api.execucao;

import br.com.treinos.api.execucao.dto.ExecucaoDtos.AnilhaNoSuporte;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.CargaExtra;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ComponenteDeCarga;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Formula;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Série registrada pelo aluno. Só leitura pelo JPA: a gravação é o upsert idempotente do {@link ExecucaoUpsert}
 * (SQL nativo, com a consultoria e o aluno sempre explícitos). {@code exercicioId} e {@code serieTrabalho} vêm da versão
 * do plano, nunca do cliente.
 */
@Entity
@Immutable
@Table(name = "execucao_serie")
public class ExecucaoSerie {

    private static final JsonMapper JSON = JsonMapper.builder().build();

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

    @Column(name = "exercicio_uid", nullable = false)
    private UUID exercicioUid;

    @Column(name = "serie_uid", nullable = false)
    private UUID serieUid;

    @Column(name = "exercicio_id")
    private UUID exercicioId;

    /** A ligação (item 52) que pôs {@code exercicioId}; nula = o registro já o tinha. Só o SQL de etiqueta e o upsert gravam. */
    @Column(name = "ligacao_id", insertable = false, updatable = false)
    private UUID ligacaoId;

    @Column(name = "serie_trabalho", nullable = false)
    private boolean serieTrabalho;

    @Column(nullable = false)
    private LocalDate data;

    private BigDecimal carga;

    @Column(nullable = false)
    private String unidade;

    private Integer repeticoes;

    @Column(nullable = false)
    private boolean concluida;

    private String observacao;

    @Column(name = "alterado_no_aparelho_em", nullable = false)
    private Instant alteradoNoAparelhoEm;

    @Column(name = "recebido_em", nullable = false)
    private Instant recebidoEm;

    @Column(name = "conta_no_progresso", nullable = false)
    private boolean contaNoProgresso;

    /** Etapas registradas (JSON, lido pelo {@code HistoricoService}); nulo = a série registrada inteira. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String etapas;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String montagem;

    /**
     * O grupo de comparação derivado da montagem (só leitura): {@code aparelhoId} e, se informada, {@code |posição}. Recordes e
     * histórico só comparam o mesmo grupo; nulo = sem aparelho ou a primeira máquina do exercício (id {@code padrao-}) sem
     * alavanca, que é a de sempre do aluno. Espelho de {@code grupoDaMontagem} no app.
     */
    @Formula("nullif(concat_ws('|', case when jsonb_extract_path_text(montagem, 'perfil', 'id') is null and "
            + "jsonb_extract_path_text(montagem, 'aparelhoId') like 'padrao-%' then null "
            + "else jsonb_extract_path_text(montagem, 'aparelhoId') end, jsonb_extract_path_text(montagem, 'perfil', 'id')), '')")
    private String perfilId;

    @Column(name = "referencia_carga")
    private BigDecimal referenciaCarga;

    @Column(name = "referencia_origem")
    private String referenciaOrigem;

    /** Registro em placas (V131): quantas e o peso de cada uma naquele registro; as duas nulas = em kg. */
    private Short placas;

    @Column(name = "peso_da_placa_kg")
    private BigDecimal pesoDaPlacaKg;

    /** Carga extra (V168): base e adicional como digitados; as quatro colunas vêm juntas ou nenhuma (o serviço confere). */
    @Column(name = "carga_base_valor")
    private BigDecimal cargaBaseValor;

    @Column(name = "carga_base_unidade")
    private String cargaBaseUnidade;

    @Column(name = "carga_adicional_valor")
    private BigDecimal cargaAdicionalValor;

    @Column(name = "carga_adicional_unidade")
    private String cargaAdicionalUnidade;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "carga_adicional_anilhas", columnDefinition = "jsonb")
    private String cargaAdicionalAnilhas;

    /** Feita no plano anterior ({@code pastas/PlanoAnterior}): gravada no primeiro recebimento. */
    @Column(name = "plano_anterior", nullable = false)
    private boolean planoAnterior;

    protected ExecucaoSerie() {
    }

    public UUID getId() {
        return id;
    }

    public UUID getConsultoriaId() {
        return consultoriaId;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public UUID getPlanoVersaoId() {
        return planoVersaoId;
    }

    public UUID getSessaoUid() {
        return sessaoUid;
    }

    public UUID getExercicioUid() {
        return exercicioUid;
    }

    public UUID getSerieUid() {
        return serieUid;
    }

    public UUID getExercicioId() {
        return exercicioId;
    }

    public UUID getLigacaoId() {
        return ligacaoId;
    }

    public boolean isSerieTrabalho() {
        return serieTrabalho;
    }

    public LocalDate getData() {
        return data;
    }

    public BigDecimal getCarga() {
        return carga;
    }

    public String getUnidade() {
        return unidade;
    }

    public Integer getRepeticoes() {
        return repeticoes;
    }

    public boolean isPlanoAnterior() {
        return planoAnterior;
    }

    public boolean isConcluida() {
        return concluida;
    }

    public String getObservacao() {
        return observacao;
    }

    public Instant getAlteradoNoAparelhoEm() {
        return alteradoNoAparelhoEm;
    }

    public Instant getRecebidoEm() {
        return recebidoEm;
    }

    public boolean isContaNoProgresso() {
        return contaNoProgresso;
    }

    public String getEtapas() {
        return etapas;
    }

    /** A montagem do aparelho (V202) em JSON, ou nulo. */
    public String getMontagem() {
        return montagem;
    }

    public String getPerfilId() {
        return perfilId;
    }

    public BigDecimal getReferenciaCarga() {
        return referenciaCarga;
    }

    public String getReferenciaOrigem() {
        return referenciaOrigem;
    }

    public Integer getPlacas() {
        return placas == null ? null : placas.intValue();
    }

    public BigDecimal getPesoDaPlacaKg() {
        return pesoDaPlacaKg;
    }

    /** A composição da carga (V168), ou nulo quando a carga é simples. */
    public CargaExtra getCargaExtra() {
        return cargaBaseValor == null ? null : new CargaExtra(new ComponenteDeCarga(cargaBaseValor, cargaBaseUnidade),
                new ComponenteDeCarga(cargaAdicionalValor, cargaAdicionalUnidade),
                cargaAdicionalAnilhas == null ? null : List.of(JSON.readValue(cargaAdicionalAnilhas, AnilhaNoSuporte[].class)));
    }
}
