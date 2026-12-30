package br.com.treinos.api.pagamentos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * O link de pagamento de um interessado, antes do aceite (V212). O {@code id} é a referência que vai ao provedor e volta no
 * aviso. Toda escrita roda com a linha da inscrição travada (a exceção é o cancelamento em lote de quem troca a credencial).
 * PAGA não muda mais, só ganha a cobrança do aluno no aceite. A URL e a transação nunca vão a log nem à auditoria.
 */
@Entity
@Table(name = "inscricao_cobranca")
public class CobrancaPreAceite {

    public enum Situacao { ABERTA, PAGA, CANCELADA, EXPIRADA }

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "inscricao_id", nullable = false, updatable = false)
    private UUID inscricaoId;
    @Column(name = "plano_comercial_id", updatable = false)
    private UUID planoComercialId;
    @Column(nullable = false, updatable = false)
    private String provedor;
    @Column(name = "referencia_externa", nullable = false, updatable = false)
    private String referenciaExterna;
    @Column(name = "url_pagamento", nullable = false, updatable = false)
    private String urlPagamento;
    @Column(updatable = false)
    private String slug;
    @Column(name = "valor_centavos", nullable = false, updatable = false)
    private long valorCentavos;
    @Column(name = "valor_liquido_centavos")
    private Long valorLiquidoCentavos;
    @Column(name = "retencao_centavos")
    private Long retencaoCentavos;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Situacao situacao = Situacao.ABERTA;
    @Column(name = "valido_ate", updatable = false)
    private Instant validoAte;
    @Column(name = "paga_em")
    private LocalDate pagaEm;
    @Enumerated(EnumType.STRING)
    private FormaDePagamento forma;
    private String transacao;
    @Column(name = "cobranca_aluno_id")
    private UUID cobrancaAlunoId;
    @Column(name = "criada_por", updatable = false)
    private UUID criadaPor;
    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm = Instant.now();
    @Column(name = "atualizada_em", nullable = false)
    private Instant atualizadaEm = criadaEm;
    @Version
    private Long versao;

    protected CobrancaPreAceite() {
    }

    CobrancaPreAceite(UUID id, UUID inscricaoId, UUID planoComercialId, String provedor, String referenciaExterna,
                      String urlPagamento, String slug, long valorCentavos, Instant validoAte, UUID criadaPor) {
        this.id = id;
        this.inscricaoId = inscricaoId;
        this.planoComercialId = planoComercialId;
        this.provedor = provedor;
        this.referenciaExterna = referenciaExterna;
        this.urlPagamento = urlPagamento;
        this.slug = slug;
        this.valorCentavos = valorCentavos;
        this.validoAte = validoAte;
        this.criadaPor = criadaPor;
    }

    void reter(Long retencaoCentavos) {
        this.retencaoCentavos = retencaoCentavos;
    }

    void pagar(String transacao, FormaDePagamento forma, LocalDate pagaEm, Long valorLiquidoCentavos) {
        mudar(Situacao.PAGA);
        this.transacao = transacao;
        this.forma = forma;
        this.pagaEm = pagaEm;
        this.valorLiquidoCentavos = valorLiquidoCentavos != null && valorLiquidoCentavos >= 0 ? valorLiquidoCentavos : null;
    }

    void cancelar() {
        mudar(Situacao.CANCELADA);
    }

    void expirar() {
        mudar(Situacao.EXPIRADA);
    }

    private void mudar(Situacao nova) {
        if (situacao != Situacao.ABERTA) {
            throw new IllegalStateException("Só um link em aberto muda de situação.");
        }
        this.situacao = nova;
        this.atualizadaEm = Instant.now();
    }

    /** No aceite: a primeira cobrança do aluno, já paga com este pagamento. */
    void vincular(UUID cobrancaAlunoId) {
        this.cobrancaAlunoId = cobrancaAlunoId;
        this.atualizadaEm = Instant.now();
    }

    /** O provedor já não aceita mais o link (só o da InfinitePay com chave vence). */
    boolean venceu() {
        return situacao == Situacao.ABERTA && validoAte != null && !validoAte.isAfter(Instant.now());
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getInscricaoId() { return inscricaoId; }
    public UUID getPlanoComercialId() { return planoComercialId; }
    public String getProvedor() { return provedor; }
    public String getReferenciaExterna() { return referenciaExterna; }
    public String getUrlPagamento() { return urlPagamento; }
    public String getSlug() { return slug; }
    public long getValorCentavos() { return valorCentavos; }
    public Long getValorLiquidoCentavos() { return valorLiquidoCentavos; }
    public Long getRetencaoCentavos() { return retencaoCentavos; }
    public Situacao getSituacao() { return situacao; }
    public LocalDate getPagaEm() { return pagaEm; }
    public FormaDePagamento getForma() { return forma; }
    public String getTransacao() { return transacao; }
    public UUID getCobrancaAlunoId() { return cobrancaAlunoId; }

    @Override
    public String toString() {
        return "CobrancaPreAceite[" + id + "]";
    }
}
