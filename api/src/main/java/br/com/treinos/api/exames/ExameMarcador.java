package br.com.treinos.api.exames;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Um valor do laudo (V170; dado de saúde): nome, valor como está escrito, unidade e a faixa que o PRÓPRIO laudo traz. O
 * {@code foraDaFaixaNoLaudo} só é verdadeiro quando o laudo marca; o app nunca calcula nem interpreta. Nunca em log, auditoria,
 * erro nem {@code toString}.
 */
@Entity
@Table(name = "exame_marcador")
public class ExameMarcador {

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "exame_id", nullable = false, updatable = false)
    private UUID exameId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(nullable = false)
    private short ordem;
    @Column(nullable = false)
    private String nome;
    @Column(name = "nome_chave", nullable = false)
    private String nomeChave;
    @Column(nullable = false)
    private String valor;
    @Column(name = "valor_numerico", precision = 14, scale = 4)
    private BigDecimal valorNumerico;
    private String unidade;
    @Column(name = "faixa_do_laudo")
    private String faixaDoLaudo;
    @Column(name = "fora_da_faixa_no_laudo", nullable = false)
    private boolean foraDaFaixaNoLaudo;

    protected ExameMarcador() {
    }

    ExameMarcador(UUID exameId, UUID alunoId, int ordem, String nome, String nomeChave, String valor, BigDecimal valorNumerico,
                  String unidade, String faixaDoLaudo, boolean foraDaFaixaNoLaudo) {
        this.id = UUID.randomUUID();
        this.exameId = exameId;
        this.alunoId = alunoId;
        this.ordem = (short) ordem;
        this.nome = nome;
        this.nomeChave = nomeChave;
        this.valor = valor;
        this.valorNumerico = valorNumerico;
        this.unidade = unidade;
        this.faixaDoLaudo = faixaDoLaudo;
        this.foraDaFaixaNoLaudo = foraDaFaixaNoLaudo;
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getExameId() { return exameId; }
    public UUID getAlunoId() { return alunoId; }
    public short getOrdem() { return ordem; }
    public String getNome() { return nome; }
    public String getNomeChave() { return nomeChave; }
    public String getValor() { return valor; }
    public BigDecimal getValorNumerico() { return valorNumerico; }
    public String getUnidade() { return unidade; }
    public String getFaixaDoLaudo() { return faixaDoLaudo; }
    public boolean isForaDaFaixaNoLaudo() { return foraDaFaixaNoLaudo; }

    @Override
    public String toString() {
        return "ExameMarcador[" + id + "]";
    }
}
