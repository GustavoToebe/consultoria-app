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

/** Cuidado de saúde do aluno (V627). Dado sensível (LGPD): nunca em log, auditoria, URL ou mensagem de erro. */
@Entity
@Table(name = "cuidado_saude")
public class CuidadoSaude {

    /** Os rótulos (aqui e no alérgeno) são os de {@code dominio/cuidados.ts}, para o título que sai da API. */
    public enum Tipo {
        ALERGIA_ALIMENTAR("Alergia alimentar"), INTOLERANCIA("Intolerância"), OUTRA_ALERGIA("Outra alergia"), LESAO("Lesão"),
        DOR("Dor"), CONDICAO_DE_SAUDE("Condição de saúde"), CIRURGIA("Cirurgia"), MEDICAMENTO("Medicamento"),
        GESTACAO_E_POS_PARTO("Gestação e pós-parto"), OUTRA_RESTRICAO("Outra restrição");

        private final String rotulo;

        Tipo(String rotulo) {
            this.rotulo = rotulo;
        }

        String rotulo() {
            return rotulo;
        }
    }

    public enum Situacao { INFORMADO, CONFIRMADO, RESOLVIDO, DESCARTADO }

    public enum Nivel { NAO_USAR, COM_CUIDADO, SO_INFORMAR }

    public enum Regiao {
        OMBRO("Ombro"), COTOVELO("Cotovelo"), PUNHO("Punho"), CERVICAL("Cervical"), TORACICA("Torácica"), LOMBAR("Lombar"),
        QUADRIL("Quadril"), JOELHO("Joelho"), TORNOZELO("Tornozelo"), PE("Pé"), OUTRA("Outra");

        private final String rotulo;

        Regiao(String rotulo) {
            this.rotulo = rotulo;
        }

        String rotulo() {
            return rotulo;
        }
    }

    public enum Lado { DIREITO, ESQUERDO, AMBOS }

    /** RDC 727/2022 (Anexo III) sem o látex, mais os pedidos pelo Gustavo, e lactose e glúten, que são advertências próprias. */
    public enum Alergeno {
        TRIGO("Trigo"), CENTEIO("Centeio"), CEVADA("Cevada"), AVEIA("Aveia"), CRUSTACEOS("Crustáceos"), OVOS("Ovos"),
        PEIXES("Peixes"), AMENDOIM("Amendoim"), SOJA("Soja"), LEITE("Leite"), AMENDOA("Amêndoa"), AVELA("Avelã"),
        CASTANHA_DE_CAJU("Castanha-de-caju"), CASTANHA_DO_PARA("Castanha-do-pará"), MACADAMIA("Macadâmia"), NOZES("Nozes"),
        PECA("Pecã"), PISTACHE("Pistache"), PINOLI("Pinoli"), CASTANHA_PORTUGUESA("Castanha-portuguesa"), GERGELIM("Gergelim"),
        TREMOCO("Tremoço"), MOSTARDA("Mostarda"), AIPO("Aipo"), MOLUSCOS("Moluscos"), TRIGO_SARRACENO("Trigo-sarraceno"),
        LACTOSE("Lactose"), GLUTEN("Glúten");

        private final String rotulo;

        Alergeno(String rotulo) {
            this.rotulo = rotulo;
        }

        String rotulo() {
            return rotulo;
        }
    }

    /** {@code FICHA}: a equipe; {@code ALUNO}: o aluno pelo app; {@code TREINO}: "Senti dor" durante o treino. */
    public enum Origem { FICHA, ALUNO, TREINO }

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

    /** Observação trazida da lesão antiga, que ninguém releu: a ficha avisa até o treinador salvar o cuidado. */
    @Column(name = "anotacao_a_revisar", nullable = false)
    private boolean anotacaoARevisar;

    @Version
    private long versao;

    /** A chave do cadastro, nascida no aparelho: o reenvio não duplica. */
    @Column(name = "id_no_aparelho", updatable = false)
    private UUID pedidoId;

    protected CuidadoSaude() {
    }

    /** Registrado pela equipe: já nasce confirmado por quem registrou. */
    public CuidadoSaude(UUID alunoId, DadosDoCuidado dados, UUID usuarioId, Instant agora, UUID pedidoId) {
        this.pedidoId = pedidoId;
        this.alunoId = alunoId;
        this.dados = dados;
        this.origem = Origem.FICHA;
        this.informadoPor = usuarioId;
        this.informadoEm = agora;
        this.confirmadoPor = usuarioId;
        this.confirmadoEm = agora;
        this.revisao = 1;
    }

    /** Informado pelo aluno: fica "Falta confirmar" até alguém da equipe olhar. */
    static CuidadoSaude informado(UUID alunoId, DadosDoCuidado dados, Origem origem, UUID usuarioId, Instant agora, UUID pedidoId) {
        CuidadoSaude c = new CuidadoSaude(alunoId, dados.comSituacao(Situacao.INFORMADO), usuarioId, agora, pedidoId);
        c.origem = origem;
        c.confirmadoPor = null;
        c.confirmadoEm = null;
        return c;
    }

    /** Quem da equipe salva um cuidado informado também o confirma. */
    void confirmadoPor(UUID usuarioId, Instant agora) {
        if (confirmadoEm == null && dados.ativo()) {
            confirmadoPor = usuarioId;
            confirmadoEm = agora;
        }
    }

    public void alterar(DadosDoCuidado novos) {
        if (!dados.mesmoAlerta(novos)) {
            revisao++;
        }
        dados = novos;
        anotacaoARevisar = false;
    }

    public boolean isAnotacaoARevisar() {
        return anotacaoARevisar;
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
