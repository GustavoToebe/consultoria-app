package br.com.treinos.api.inscricoes;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

/** Leituras filtradas pela consultoria ({@code @TenantId}). */
interface OfertaDeInscricaoRepository extends JpaRepository<OfertaDeInscricao, UUID> {

    Optional<OfertaDeInscricao> findFirstByQuestionarioIdOrderByVersaoDesc(UUID questionarioId);
}
