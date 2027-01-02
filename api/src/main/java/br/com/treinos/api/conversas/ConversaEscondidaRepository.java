package br.com.treinos.api.conversas;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

interface ConversaEscondidaRepository extends JpaRepository<ConversaEscondida, UUID> {
}
