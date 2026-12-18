package br.com.treinos.api.marcacaodieta;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

/** Leitura da preferência (id = aluno). Já filtrada pela consultoria ({@code @TenantId}). */
public interface PreferenciaDeMarcacaoRepository extends JpaRepository<PreferenciaDeMarcacao, UUID> {
}
