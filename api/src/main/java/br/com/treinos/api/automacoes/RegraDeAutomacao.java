package br.com.treinos.api.automacoes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;
import org.springframework.data.domain.Persistable;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Uma regra das Automações (V222). Nasce desligada: nada sai até o treinador ativar. O evento não muda depois de criada. */
@Entity
@Table(name = "automacao_regra")
public class RegraDeAutomacao implements Persistable<UUID> {

    public enum Modo { REVISAR, AUTOMATICO }

    public enum Publico { TODOS, TAG, ALUNOS }

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    private String nome;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Evento evento;
    private Integer dias;
    @Column(name = "dia_da_semana")
    private Integer diaDaSemana;
    private int hora;
    @Enumerated(EnumType.STRING)
    private Modo modo;
    @Enumerated(EnumType.STRING)
    private Publico publico;
    @Column(name = "tag_id")
    private UUID tagId;
    private UUID[] alunos;
    private String texto;
    private boolean ativa;
    @Column(name = "ativada_em")
    private Instant ativadaEm;
    /** Gravado só pela rotina (SQL nativo, sem mexer na versão). */
    @Column(name = "falhou_em", insertable = false, updatable = false)
    private Instant falhouEm;
    @Version
    private long versao;
    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm;

    protected RegraDeAutomacao() {
    }

    RegraDeAutomacao(Evento evento) {
        this.id = UUID.randomUUID();
        this.evento = evento;
        this.criadaEm = Instant.now();
    }

    void definir(String nome, Integer dias, Integer diaDaSemana, int hora, Modo modo, Publico publico, UUID tagId, List<UUID> alunos,
                 String texto) {
        this.nome = nome;
        this.dias = dias;
        this.diaDaSemana = diaDaSemana;
        this.hora = hora;
        this.modo = modo;
        this.publico = publico;
        this.tagId = tagId;
        this.alunos = alunos.toArray(UUID[]::new);
        this.texto = texto;
    }

    /** Quem recebe, quando e o quê: mudar isto numa regra ligada a desliga. */
    List<Object> alcance() {
        return Arrays.asList(modo, publico, tagId, Set.copyOf(getAlunos()), dias, texto);
    }

    void ativar(Instant agora) {
        ativa = true;
        ativadaEm = agora;
    }

    void pausar() {
        ativa = false;
    }

    @Override
    public UUID getId() { return id; }

    /** Id dado pelo app: sem isto o {@code save} faria um SELECT antes de cada inserção. */
    @Override
    public boolean isNew() { return consultoriaId == null; }

    public UUID getConsultoriaId() { return consultoriaId; }
    public String getNome() { return nome; }
    public Evento getEvento() { return evento; }
    public Integer getDias() { return dias; }
    public Integer getDiaDaSemana() { return diaDaSemana; }
    public int getHora() { return hora; }
    public Modo getModo() { return modo; }
    public Publico getPublico() { return publico; }
    public UUID getTagId() { return tagId; }
    public List<UUID> getAlunos() { return alunos == null ? List.of() : List.of(alunos); }
    public String getTexto() { return texto; }
    public boolean isAtiva() { return ativa; }
    public Instant getAtivadaEm() { return ativadaEm; }
    public Instant getFalhouEm() { return falhouEm; }
    public long getVersao() { return versao; }
}
