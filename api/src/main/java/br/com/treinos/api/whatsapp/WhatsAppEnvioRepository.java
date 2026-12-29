package br.com.treinos.api.whatsapp;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Só leitura (exportação do aluno e histórico do treinador); filtrada pela consultoria da sessão ({@code @TenantId}). */
public interface WhatsAppEnvioRepository extends JpaRepository<WhatsAppEnvio, UUID>,
        JpaSpecificationExecutor<WhatsAppEnvio> {

    List<WhatsAppEnvio> findByAlunoIdAndTipoInOrderByCriadoEmAscIdAsc(UUID alunoId, List<TipoDeAviso> tipos);

    Optional<WhatsAppEnvio> findFirstByAlunoIdAndTipoInOrderByCriadoEmDescIdDesc(UUID alunoId, List<TipoDeAviso> tipos);
}
