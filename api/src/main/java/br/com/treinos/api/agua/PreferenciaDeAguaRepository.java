package br.com.treinos.api.agua;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

/** Leitura da preferência (id = aluno). Já filtrada pela consultoria ({@code @TenantId}). */
public interface PreferenciaDeAguaRepository extends JpaRepository<PreferenciaDeAgua, UUID> {
}
