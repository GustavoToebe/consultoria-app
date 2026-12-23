package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.Calculo.Lancamento;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Uma linha do extrato de XP; {@code chave} diz de onde veio e não se repete por aluno. */
@Entity
@Table(name = "xp_lancamento")
public class XpLancamento {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Column(nullable = false, updatable = false)
    private String origem;

    @Column(nullable = false, updatable = false)
    private String chave;

    @Column(nullable = false)
    private int pontos;

    @Column(nullable = false)
    private LocalDate data;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm = Instant.now();

    protected XpLancamento() {
    }

    XpLancamento(UUID alunoId, Lancamento l) {
        this.alunoId = alunoId;
        this.origem = l.origem();
        this.chave = l.chave();
        this.pontos = l.pontos();
        this.data = l.data();
    }

    void corrigir(Lancamento l) {
        this.pontos = l.pontos();
        this.data = l.data();
    }

    public String getOrigem() { return origem; }
    public String getChave() { return chave; }
    public int getPontos() { return pontos; }
    public LocalDate getData() { return data; }
}
