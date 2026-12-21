package br.com.treinos.api.biblioteca;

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
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Exercício da biblioteca da consultoria. Excluir = inativar: planos antigos continuam com a cópia do nome. */
@Entity
@Table(name = "exercicio")
public class Exercicio {
    public enum Finalidade { MUSCULACAO, CARDIO, MOBILIDADE }

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(name = "finalidade")
    private Finalidade finalidade;

    public Finalidade getFinalidade() {
        return finalidade;
    }

    void definirFinalidade(Finalidade valor) {
        finalidade = valor;
    }

    @Column(name = "criado_na_montagem", nullable = false)
    private boolean criadoNaMontagem;

    public boolean isCriadoNaMontagem() {
        return criadoNaMontagem;
    }

    void marcarCriadoNaMontagem(boolean criadoNaMontagem) {
        this.criadoNaMontagem = criadoNaMontagem;
    }


    public enum Modalidade { LIVRE, MAQUINA, ELASTICO, PESO_CORPORAL, CARDIO, OUTRO }

    public enum Origem { MANUAL, CATALOGO, IMPORTACAO }

    /**
     * Tipo do exercício de cardio (V113; só com modalidade {@code CARDIO}, CHECK no banco). O rótulo de equipamento é o
     * que a publicação copia para o plano ({@code PlanoTreinoService.equipamentoDe}); nulo = sem equipamento.
     */
    public enum TipoDeCardio {
        ESTEIRA("Esteira"), BIKE("Bike"), ELIPTICO("Elíptico"), ESCADA("Escada"), REMO("Remo"),
        CORRIDA_AO_AR_LIVRE(null), NATACAO(null), OUTRO(null);

        private final String rotuloDeEquipamento;

        TipoDeCardio(String rotuloDeEquipamento) {
            this.rotuloDeEquipamento = rotuloDeEquipamento;
        }

        public String rotuloDeEquipamento() {
            return rotuloDeEquipamento;
        }
    }

    /** Medidas que fazem sentido no cardio; duração e zona aparecem sempre. Só o editor as usa. */
    public enum MedidaDeCardio { DISTANCIA, RITMO }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(nullable = false)
    private String nome;

    @Column(name = "grupo_muscular")
    private String grupoMuscular;

    private String equipamento;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Modalidade modalidade;

    @Column(name = "video_url")
    private String videoUrl;

    private String observacoes;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_de_cardio")
    private TipoDeCardio tipoDeCardio;

    // true por padrão (como no banco): o exercício antigo e o de fora do cardio mostram as duas medidas.
    @Column(name = "cardio_mede_distancia", nullable = false)
    private boolean cardioMedeDistancia = true;

    @Column(name = "cardio_mede_ritmo", nullable = false)
    private boolean cardioMedeRitmo = true;

    @Column(nullable = false)
    private boolean ativo = true;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Origem origem;

    /** Exercício do catálogo de onde veio (nulo = não veio do catálogo). Só a importação preenche; o corpo nunca traz. */
    @Column(name = "catalogo_id", updatable = false)
    private UUID catalogoId;

    /**
     * Importação da planilha completa que criou a linha (V049); nulo = criada à mão. O "Desfazer" da importação só olha
     * as linhas com este id. Gravado só na criação.
     */
    @Column(name = "importacao_id", updatable = false)
    private UUID importacaoId;

    public UUID getImportacaoId() {
        return importacaoId;
    }

    /** Antes de gravar a linha nova: liga à importação que a cria. */
    public void marcarImportacao(UUID importacao) {
        this.importacaoId = importacao;
    }

    @Column(name = "criado_em", insertable = false, updatable = false)
    private Instant criadoEm;

    @Version
    private Long versao;

    protected Exercicio() {
    }

    public Exercicio(String nome, String grupoMuscular, String equipamento, Modalidade modalidade, String videoUrl,
                     String observacoes, Origem origem) {
        this.nome = nome;
        this.grupoMuscular = grupoMuscular;
        this.equipamento = equipamento;
        this.modalidade = modalidade;
        this.videoUrl = videoUrl;
        this.observacoes = observacoes;
        this.origem = origem;
    }

    public Exercicio(String nome, String grupoMuscular, String equipamento, Modalidade modalidade, String videoUrl,
                     String observacoes, Origem origem, UUID catalogoId) {
        this(nome, grupoMuscular, equipamento, modalidade, videoUrl, observacoes, origem);
        this.catalogoId = catalogoId;
    }

    public void alterar(String nome, String grupoMuscular, String equipamento, Modalidade modalidade, String videoUrl,
                        String observacoes) {
        this.nome = nome;
        this.grupoMuscular = grupoMuscular;
        this.equipamento = equipamento;
        this.modalidade = modalidade;
        this.videoUrl = videoUrl;
        this.observacoes = observacoes;
    }

    /**
     * Tipo e medidas do cardio. Fora do {@code CARDIO} o tipo fica nulo e as medidas voltam ao padrão (as duas), para a
     * troca de modalidade nunca violar o CHECK do banco. {@code medidas} nulo mantém as gravadas.
     */
    public void definirCardio(TipoDeCardio tipo, Collection<MedidaDeCardio> medidas) {
        if (modalidade != Modalidade.CARDIO) {
            this.tipoDeCardio = null;
            this.cardioMedeDistancia = true;
            this.cardioMedeRitmo = true;
            return;
        }
        this.tipoDeCardio = tipo;
        if (medidas != null) {
            this.cardioMedeDistancia = medidas.contains(MedidaDeCardio.DISTANCIA);
            this.cardioMedeRitmo = medidas.contains(MedidaDeCardio.RITMO);
        }
    }

    public void inativar() {
        this.ativo = false;
    }

    /** Unir grupos musculares: só o grupo muda; o plano publicado não guarda o grupo e o histórico o lê daqui (retroativo). */
    public void renomearGrupo(String grupo) {
        this.grupoMuscular = grupo;
    }

    public UUID getId() {
        return id;
    }

    public UUID getConsultoriaId() {
        return consultoriaId;
    }

    public String getNome() {
        return nome;
    }

    public String getGrupoMuscular() {
        return grupoMuscular;
    }

    public String getEquipamento() {
        return equipamento;
    }

    public Modalidade getModalidade() {
        return modalidade;
    }

    public String getVideoUrl() {
        return videoUrl;
    }

    public String getObservacoes() {
        return observacoes;
    }

    public TipoDeCardio getTipoDeCardio() {
        return tipoDeCardio;
    }

    /** Medidas do cardio na ordem do enum; vazia fora do {@code CARDIO}. */
    public List<MedidaDeCardio> getMedidasDeCardio() {
        if (modalidade != Modalidade.CARDIO) {
            return List.of();
        }
        List<MedidaDeCardio> medidas = new ArrayList<>();
        if (cardioMedeDistancia) {
            medidas.add(MedidaDeCardio.DISTANCIA);
        }
        if (cardioMedeRitmo) {
            medidas.add(MedidaDeCardio.RITMO);
        }
        return List.copyOf(medidas);
    }

    public boolean isAtivo() {
        return ativo;
    }

    public Origem getOrigem() {
        return origem;
    }

    public UUID getCatalogoId() {
        return catalogoId;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }

    public Long getVersao() {
        return versao;
    }
}
