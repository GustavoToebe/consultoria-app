package br.com.treinos.api.cardio;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

interface RegistroCardioRepository extends JpaRepository<RegistroCardio, UUID> {

    List<RegistroCardio> findByAlunoIdAndRemovidoFalseAndDataBetweenOrderByDataDescAlteradoNoAparelhoEmDesc(UUID alunoId,
                                                                                                          LocalDate de, LocalDate ate);

    List<RegistroCardio> findByAlunoIdOrderByDataDescAlteradoNoAparelhoEmDesc(UUID alunoId);
}
