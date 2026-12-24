package br.com.treinos.api.agente.fontes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/** Uma fonte do treinador (V360). Campos visíveis só ao pacote. O texto e o nome são DADO, nunca instrução; nunca vão a log. */
@Entity
@Table(name = "agente_fonte")
public class AgenteFonte {

    public enum Tipo { PDF, DOCX, PLANILHA, TEXTO, IMAGEM, PDF_ESCANEADO }

    public enum Situacao { LENDO, PRONTA, FALHOU }

    /** O que ainda falta em segundo plano; nulo = nada. */
    public enum Tarefa { LEITURA, RESUMO }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    UUID consultoriaId;
    @Column(name = "pedido_id", nullable = false, updatable = false)
    UUID pedidoId;
    String nome;
    @Enumerated(EnumType.STRING)
    Tipo tipo;
    @Enumerated(EnumType.STRING)
    Situacao situacao;
    String motivo;
    String resumo;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    String perguntas = "[]";
    @Column(name = "usar_em_treinos")
    boolean usarEmTreinos;
    @Column(name = "usar_em_dietas")
    boolean usarEmDietas;
    @Column(name = "usar_em_posts")
    boolean usarEmPosts;
    boolean ligada = true;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    String ocultado = "{}";
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "nomes_a_conferir", columnDefinition = "jsonb")
    String nomesAConferir = "[]";
    @Column(name = "confirmado_por", updatable = false)
    UUID confirmadoPor;
    @Column(name = "confirmado_em", updatable = false)
    Instant confirmadoEm;
    int caracteres;
    Integer paginas;
    @Column(name = "creditos_gastos")
    long creditosGastos;
    @Enumerated(EnumType.STRING)
    Tarefa tarefa;
    int tentativas;
    @Column(name = "reserva_id")
    UUID reservaId;
    @Column(name = "reservada_ate")
    Instant reservadaAte;
    @Column(name = "enviada_em", updatable = false)
    Instant enviadaEm;
    @Version
    long versao;

    protected AgenteFonte() {
    }

    AgenteFonte(UUID pedidoId, String nome, Tipo tipo, UUID confirmadoPor, Instant agora) {
        this.pedidoId = pedidoId;
        this.nome = nome;
        this.tipo = tipo;
        this.confirmadoPor = confirmadoPor;
        this.confirmadoEm = agora;
        this.enviadaEm = agora;
    }

    /** A tarefa acabou (ou mudou): zera a reserva e as tentativas. */
    void proxima(Tarefa proxima) {
        tarefa = proxima;
        tentativas = 0;
        reservaId = null;
        reservadaAte = null;
    }

    void falhou(String porque) {
        situacao = Situacao.FALHOU;
        motivo = porque;
        proxima(null);
    }
}
