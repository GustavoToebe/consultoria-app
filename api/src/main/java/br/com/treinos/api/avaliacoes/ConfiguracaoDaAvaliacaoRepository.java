package br.com.treinos.api.avaliacoes;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

/** {@code findAll} já devolve só a linha da consultoria ({@code @TenantId}). */
public interface ConfiguracaoDaAvaliacaoRepository extends JpaRepository<ConfiguracaoDaAvaliacao, UUID> { }
