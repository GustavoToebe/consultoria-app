package br.com.treinos.api.gamificacao;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface XpLancamentoRepository extends JpaRepository<XpLancamento, UUID> {
    List<XpLancamento> findByAlunoId(UUID alunoId);

    List<XpLancamento> findByAlunoIdAndData(UUID alunoId, LocalDate data);

    Slice<XpLancamento> findByAlunoIdAndDataGreaterThanEqualOrderByDataDescChaveAsc(UUID alunoId, LocalDate desde, Pageable pagina);
}
