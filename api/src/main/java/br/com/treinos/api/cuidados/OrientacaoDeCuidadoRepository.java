package br.com.treinos.api.cuidados;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

/** Já filtrado pela consultoria ({@code @TenantId}). */
public interface OrientacaoDeCuidadoRepository extends JpaRepository<OrientacaoDeCuidado, java.util.UUID> {

    Optional<OrientacaoDeCuidado> findByAlvoTipoAndAlvoCodigo(OrientacaoDeCuidado.Alvo alvoTipo, String alvoCodigo);
}
