package br.com.treinos.api.inscricoes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.util.UUID;

/**
 * Só a coluna {@code questionario.perguntar_plano} (V139): a página do link mostra a seção "Qual plano combinou?" ou não. É uma
 * segunda visão da tabela {@code questionario} de propósito, para o pacote das inscrições ler e gravar a coluna sem mexer na
 * entidade {@code Questionario} (do pacote dos questionários): nunca se carrega nem se salva por aqui, só as consultas
 * dirigidas de {@link PerguntarPlanoDoLinkRepository} (filtradas pela consultoria da sessão pelo {@code @TenantId}).
 */
@Entity
@Table(name = "questionario")
class PerguntarPlanoDoLink {

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "perguntar_plano", nullable = false)
    private boolean perguntarPlano;

    protected PerguntarPlanoDoLink() {
    }

    UUID getId() { return id; }
    UUID getConsultoriaId() { return consultoriaId; }
    boolean isPerguntarPlano() { return perguntarPlano; }
}
