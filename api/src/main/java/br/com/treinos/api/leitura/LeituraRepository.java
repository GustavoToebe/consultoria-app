package br.com.treinos.api.leitura;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface LeituraRepository extends JpaRepository<Leitura, UUID> {

    long countByUsuarioIdAndEstadoInAndCriadaEmAfter(UUID usuarioId, List<Leitura.Estado> estados, Instant depois);

    @Modifying
    @Query("delete from Leitura l where l.expiraEm < :agora")
    int apagarVencidas(Instant agora);

    @Modifying
    @Query("delete from Leitura l where l.consultoriaId = :consultoriaId and l.alunoId = :alunoId")
    void apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
