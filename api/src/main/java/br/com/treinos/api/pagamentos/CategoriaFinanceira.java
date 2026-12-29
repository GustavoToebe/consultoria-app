package br.com.treinos.api.pagamentos;

import br.com.treinos.api.web.Buscas;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Categoria de receita, despesa ou retirada. {@code codigo} só nas prontas. */
@Entity
@Table(name = "categoria_financeira")
public class CategoriaFinanceira {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(updatable = false)
    private String codigo;
    @Column(nullable = false)
    private String nome;
    @Column(nullable = false)
    private String chave;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private GrupoDeCategoria grupo;
    @Column(name = "arquivada_em")
    private Instant arquivadaEm;
    @Version
    private Long versao;

    protected CategoriaFinanceira() {
    }

    CategoriaFinanceira(String codigo, String nome, GrupoDeCategoria grupo) {
        this.codigo = codigo;
        renomear(nome);
        this.grupo = grupo;
    }

    void renomear(String nome) {
        this.nome = nome;
        this.chave = Buscas.semAcento(nome);
    }

    void mudarGrupo(GrupoDeCategoria grupo) {
        this.grupo = grupo;
    }

    void arquivar(boolean arquivar) {
        this.arquivadaEm = arquivar ? Instant.now() : null;
    }

    public UUID getId() { return id; }
    public String getCodigo() { return codigo; }
    public String getNome() { return nome; }
    public String getChave() { return chave; }
    public GrupoDeCategoria getGrupo() { return grupo; }
    public boolean arquivada() { return arquivadaEm != null; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "CategoriaFinanceira[" + id + "]";
    }
}
