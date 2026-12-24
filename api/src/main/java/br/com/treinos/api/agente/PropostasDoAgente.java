package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agente.AgenteDtos.AcaoProposta;
import br.com.treinos.api.agente.AgenteDtos.Requisicao;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * As ações sensíveis do assistente saíram: ele não propõe, não confirma e não executa. Sobram as assinaturas que as rotas e a
 * conversa ainda chamam, para o app instalado: a conversa vem sem cartão e o cartão antigo é recusado com 409, igual para
 * qualquer pessoa e qualquer id (nada é lido do banco, então nada vaza).
 */
@Service
public class PropostasDoAgente {

    public Map<UUID, List<AcaoProposta>> dasMensagens(Collection<UUID> mensagemIds) {
        return Map.of();
    }

    public AcaoProposta ver(UUID id) {
        throw aposentada();
    }

    public AcaoProposta confirmar(UUID id) {
        throw aposentada();
    }

    public Requisicao reconfirmar(UUID id, String nomeDigitado) {
        throw aposentada();
    }

    public AcaoProposta recusar(UUID id) {
        throw aposentada();
    }

    /** {@code PROPOSTA_EXPIRADA}: o app instalado já a trata como "não foi feito". */
    static ConflictException aposentada() {
        return new ConflictException("O assistente não executa mais esta ação. Faça pela tela; nada foi alterado.", "PROPOSTA_EXPIRADA");
    }
}
