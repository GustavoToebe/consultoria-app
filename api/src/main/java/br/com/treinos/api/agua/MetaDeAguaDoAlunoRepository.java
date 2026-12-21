package br.com.treinos.api.agua;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

/** Meta do treinador (id = aluno). Já filtrada pela consultoria ({@code @TenantId}); a limpeza da anonimização está no {@link AguaDoDiaUpsert}. */
public interface MetaDeAguaDoAlunoRepository extends JpaRepository<MetaDeAguaDoAluno, UUID> {
}
