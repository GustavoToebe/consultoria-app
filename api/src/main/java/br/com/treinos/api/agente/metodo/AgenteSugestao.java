package br.com.treinos.api.agente.metodo;

import br.com.treinos.api.agente.identidade.Secao;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Uma sugestão do "O que o Over percebeu" (V365). Muda só com a consultoria travada. */
@Entity
@Table(name = "agente_sugestao")
public class AgenteSugestao {

    public enum Origem { PLANOS, AJUSTE, RECUSA, FONTE }

    public enum Situacao { PENDENTE, ACEITA, RECUSADA }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    UUID consultoriaId;
    /** O texto sem acento nem caixa: única por consultoria, para a recusada não voltar. */
    @Column(updatable = false)
    String chave;
    @Enumerated(EnumType.STRING)
    Secao secao;
    String texto;
    /** Na origem FONTE é só a página ou a parte: o nome da fonte é lido na hora. */
    String motivo;
    @Enumerated(EnumType.STRING)
    Origem origem;
    @Column(name = "fonte_id")
    UUID fonteId;
    @Enumerated(EnumType.STRING)
    Situacao situacao = Situacao.PENDENTE;
    @Column(name = "criada_em", updatable = false)
    Instant criadaEm;
    @Column(name = "decidida_em")
    Instant decididaEm;

    protected AgenteSugestao() {
    }

    AgenteSugestao(String chave, Secao secao, String texto, String motivo, Origem origem, UUID fonteId, Instant agora) {
        this.chave = chave;
        this.secao = secao;
        this.texto = texto;
        this.motivo = motivo;
        this.origem = origem;
        this.fonteId = fonteId;
        this.criadaEm = agora;
    }

    void decidir(Situacao nova, Instant agora) {
        situacao = nova;
        decididaEm = agora;
    }
}
