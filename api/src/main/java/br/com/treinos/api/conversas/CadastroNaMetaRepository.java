package br.com.treinos.api.conversas;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.UUID;

interface CadastroNaMetaRepository extends JpaRepository<CadastroNaMeta, String> {

    /** Consome o {@code state}: 1 só na primeira vez, de quem o pediu e dentro do prazo. */
    @Modifying
    @Query("""
            update CadastroNaMeta c set c.usadoEm = :agora where c.stateHash = :hash and c.consultoriaId = :consultoria
            and c.usuarioId = :usuario and c.usadoEm is null and c.expiraEm > :agora""")
    int usar(UUID consultoria, UUID usuario, String hash, Instant agora);

    @Modifying
    @Query("delete from CadastroNaMeta c where c.consultoriaId = :consultoria and c.expiraEm < :agora")
    void apagarVencidos(UUID consultoria, Instant agora);
}
