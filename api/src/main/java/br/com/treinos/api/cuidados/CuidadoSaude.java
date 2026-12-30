package br.com.treinos.api.cuidados;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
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

/** Cuidado de saúde do aluno (V700). Dado sensível (LGPD): nunca em log, auditoria, URL ou mensagem de erro. */
@Entity
@Table(name = "cuidado_saude")
public class CuidadoSaude {

    public enum Tipo {
        ALERGIA_ALIMENTAR, INTOLERANCIA, OUTRA_ALERGIA, LESAO, DOR, CONDICAO_DE_SAUDE, CIRURGIA, MEDICAMENTO, GESTACAO_E_POS_PARTO,
        OUTRA_RESTRICAO
    }

    public enum Situacao { INFORMADO, CONFIRMADO, RESOLVIDO, DESCARTADO }

    public enum Nivel { NAO_USAR, COM_CUIDADO, SO_INFORMAR }

    public enum Regiao { OMBRO, COTOVELO, PUNHO, CERVICAL, TORACICA, LOMBAR, QUADRIL, JOELHO, TORNOZELO, PE, OUTRA }

    public enum Lado { DIREITO, ESQUERDO, AMBOS }

    /** RDC 727/2022 (Anexo III) sem o látex, mais os pedidos pelo Gustavo, e lactose e glúten, que são advertências próprias. */
    public enum Alergeno {
        TRIGO, CENTEIO, CEVADA, AVEIA, CRUSTACEOS, OVOS, PEIXES, AMENDOIM, SOJA, LEITE, AMENDOA, AVELA, CASTANHA_DE_CAJU,
        CASTANHA_DO_PARA, MACADAMIA, NOZES, PECA, PISTACHE, PINOLI, CASTANHA_PORTUGUESA, GERGELIM, TREMOCO, MOSTARDA, AIPO, MOLUSCOS,
        LACTOSE, GLUTEN
    }

    /** As outras origens (aluno, anamnese, atualização, treino) são da entrega A2. */
    public enum Origem { FICHA }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Embedded
    private DadosDoCuidado dados;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Origem origem;

    @Column(name = "informado_por", nullable = false, updatable = false)
    private UUID informadoPor;

    @Column(name = "informado_em", nullable = false, updatable = false)
    private Instant informadoEm;

    @Column(name = "confirmado_por")
    private UUID confirmadoPor;

    @Column(name = "confirmado_em")
    private Instant confirmadoEm;

    @Column(nullable = false)
    private int revisao;

    @Version
    private long versao;

    protected CuidadoSaude() {
    }

    /** Registrado pela equipe: já nasce confirmado por quem registrou. */
    public CuidadoSaude(UUID alunoId, DadosDoCuidado dados, UUID usuarioId, Instant agora) {
        this.alunoId = alunoId;
        this.dados = dados;
        this.origem = Origem.FICHA;
        this.informadoPor = usuarioId;
        this.informadoEm = agora;
        this.confirmadoPor = usuarioId;
        this.confirmadoEm = agora;
        this.revisao = 1;
    }

    public void alterar(DadosDoCuidado novos) {
        if (!dados.mesmoAlerta(novos)) {
            revisao++;
        }
        dados = novos;
    }

    public UUID getId() {
        return id;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public DadosDoCuidado getDados() {
        return dados;
    }

    public Origem getOrigem() {
        return origem;
    }

    public UUID getInformadoPor() {
        return informadoPor;
    }

    public Instant getInformadoEm() {
        return informadoEm;
    }

    public Instant getConfirmadoEm() {
        return confirmadoEm;
    }

    public int getRevisao() {
        return revisao;
    }

    public long getVersao() {
        return versao;
    }
}
