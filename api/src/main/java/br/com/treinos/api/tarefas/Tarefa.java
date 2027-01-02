package br.com.treinos.api.tarefas;

import br.com.treinos.api.agenda.RecorrenciaDeEvento;
import br.com.treinos.api.web.Fuso;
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

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Set;
import java.util.UUID;

/**
 * Tarefa de um membro da equipe: só o dono a vê e altera, e o dono vem sempre da sessão. Título e observação são texto livre que
 * pode citar aluno: nunca em log, auditoria ou erro (por isso não há {@code toString}).
 */
@Entity
@Table(name = "tarefa")
public class Tarefa {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "dono_id", nullable = false, updatable = false)
    private UUID donoId;

    @Column(name = "pedido_id", nullable = false, updatable = false)
    private UUID pedidoId;

    @Column(nullable = false)
    private String titulo;

    private String observacao;
    private LocalDate data;
    private LocalTime hora;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Repeticao repeticao = Repeticao.NUNCA;

    /** Máscara de 7 bits (bit 0 = segunda), só na semanal. */
    @Column(name = "dias_semana")
    private Short diasSemana;

    @Column(name = "aluno_id")
    private UUID alunoId;

    @Column(name = "inscricao_id")
    private UUID inscricaoId;

    @Column(name = "gerada_de_id", updatable = false)
    private UUID geradaDeId;

    @Column(name = "concluida_em")
    private Instant concluidaEm;

    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm = Instant.now();

    @Version
    private Long versao;

    protected Tarefa() {
    }

    Tarefa(UUID donoId, UUID pedidoId) {
        this.donoId = donoId;
        this.pedidoId = pedidoId;
    }

    /** Os campos já validados pelo serviço. */
    void escrever(String titulo, String observacao, LocalDate data, LocalTime hora, Repeticao repeticao, Set<DayOfWeek> dias) {
        this.titulo = titulo;
        this.observacao = observacao;
        this.data = data;
        this.hora = hora;
        this.repeticao = repeticao;
        this.diasSemana = repeticao == Repeticao.SEMANAL ? (short) RecorrenciaDeEvento.mascara(dias) : null;
    }

    void ligar(UUID alunoId, UUID inscricaoId) {
        this.alunoId = alunoId;
        this.inscricaoId = inscricaoId;
    }

    void concluir(Instant agora) {
        this.concluidaEm = agora;
    }

    void reabrir() {
        this.concluidaEm = null;
    }

    /** A próxima desta, para o mesmo dono e a mesma pessoa. {@code agora} vira o dia de Brasília, não o do servidor. */
    Tarefa seguinte(Instant agora) {
        LocalDate hoje = LocalDate.ofInstant(agora, Fuso.BRASILIA);
        Tarefa t = new Tarefa(donoId, UUID.randomUUID());
        t.escrever(titulo, observacao, repeticao.proxima(data, getDiasDaSemana(), hoje), hora, repeticao, getDiasDaSemana());
        t.ligar(alunoId, inscricaoId);
        t.geradaDeId = id;
        return t;
    }

    /** Nem concluída nem editada desde que nasceu. */
    boolean intocada() {
        return concluidaEm == null && versao == 0;
    }

    public UUID getId() { return id; }
    public String getTitulo() { return titulo; }
    public String getObservacao() { return observacao; }
    public LocalDate getData() { return data; }
    public LocalTime getHora() { return hora; }
    public Repeticao getRepeticao() { return repeticao; }
    public Set<DayOfWeek> getDiasDaSemana() { return diasSemana == null ? Set.of() : RecorrenciaDeEvento.dias(diasSemana); }
    public UUID getAlunoId() { return alunoId; }
    public UUID getInscricaoId() { return inscricaoId; }
    public Instant getConcluidaEm() { return concluidaEm; }
    public Instant getCriadaEm() { return criadaEm; }
    public Long getVersao() { return versao; }
}
