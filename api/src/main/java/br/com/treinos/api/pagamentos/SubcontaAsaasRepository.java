package br.com.treinos.api.pagamentos;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}): no máximo uma subconta Asaas por consultoria. */
public interface SubcontaAsaasRepository extends JpaRepository<SubcontaAsaas, UUID> {

    @Query("select s from SubcontaAsaas s")
    Optional<SubcontaAsaas> daConsultoria();

    /** Gravar um link pré-aceite e remover a conta ficam em série: nenhum link nasce numa conta que está saindo. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SubcontaAsaas s")
    Optional<SubcontaAsaas> daConsultoriaParaAlterar();

    @Query("select count(s) > 0 from SubcontaAsaas s where s.situacao = :situacao")
    boolean existeNaSituacao(SubcontaAsaas.Situacao situacao);

    default boolean estaAtiva() {
        return existeNaSituacao(SubcontaAsaas.Situacao.ATIVA);
    }
}
