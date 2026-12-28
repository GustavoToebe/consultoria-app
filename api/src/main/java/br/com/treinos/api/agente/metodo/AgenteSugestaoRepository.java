package br.com.treinos.api.agente.metodo;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AgenteSugestaoRepository extends JpaRepository<AgenteSugestao, UUID> {

    List<AgenteSugestao> findAllByOrderByCriadaEmAsc();

    Optional<AgenteSugestao> findByChave(String chave);

    void deleteByFonteIdAndSituacao(UUID fonteId, AgenteSugestao.Situacao situacao);
}
