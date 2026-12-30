package br.com.treinos.api.inscricoes;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.inscricoes.Crm.ResultadoDoContato;
import br.com.treinos.api.inscricoes.InscricaoDtos.ContatoRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoDetalhe;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * "Como foi?": registra o resultado de um contato (WhatsApp, ligação ou presencial). Nunca muda etapa, responsável nem
 * marca retorno. "Depois" não chama a API.
 */
@Service
public class ContatosService {

    private final InscricaoRepository inscricoes;
    private final InscricaoContatoRepository contatos;
    private final HistoricoDaInscricao historico;
    private final DetalheDaInscricao detalhes;

    ContatosService(InscricaoRepository inscricoes, InscricaoContatoRepository contatos, HistoricoDaInscricao historico,
                    DetalheDaInscricao detalhes) {
        this.inscricoes = inscricoes;
        this.contatos = contatos;
        this.historico = historico;
        this.detalhes = detalhes;
    }

    /** Só em atendimento (409 {@code INSCRICAO_ENCERRADA}); o mesmo {@code pedidoId} não grava outra tentativa. */
    @Transactional
    public InscricaoDetalhe registrar(UUID id, ContatoRequest r, UUID quem) {
        // Trava a linha antes de olhar o pedido: dois envios iguais ficam em série (e o de fora da consultoria é 404).
        historico.atividade(id);
        Inscricao i = inscricoes.findById(id).orElseThrow(InscricaoService::naoEncontrada);
        var anterior = contatos.findByPedidoId(r.pedidoId());
        if (anterior.isPresent()) {
            // A exceção desfaz a atividade acima: pedido de outra inscrição não adia a retenção desta.
            if (!anterior.get().getInscricaoId().equals(id)) {
                throw new ConflictException("Este registro já foi usado em outra inscrição. Recarregue a tela.",
                        "PEDIDO_JA_USADO");
            }
            return detalhes.detalhe(i);
        }
        if (!i.getSituacao().aberta()) {
            throw new ConflictException("Contato só em inscrição em atendimento. Reabra o atendimento antes.",
                    "INSCRICAO_ENCERRADA");
        }
        contatos.saveAndFlush(new InscricaoContato(i, r.canal(), r.resultado(), quem, r.pedidoId()));
        return detalhes.detalhe(i);
    }

    /** "Não respondeu" seguidos desde a última resposta, no ciclo atual; uma consulta para a página inteira. */
    static Map<UUID, Integer> semResposta(InscricaoContatoRepository contatos, Collection<Inscricao> lista) {
        if (lista.isEmpty()) return Map.of();
        Map<UUID, Inscricao> porId = lista.stream().collect(Collectors.toMap(Inscricao::getId, Function.identity()));
        Map<UUID, Integer> tentativas = new HashMap<>();
        List<InscricaoContato> todos = contatos.findByInscricaoIdInOrderByCriadoEmAsc(porId.keySet());
        for (InscricaoContato c : todos) {
            if (c.getCiclo() != porId.get(c.getInscricaoId()).getCiclo()) continue;
            if (c.getResultado() == ResultadoDoContato.RESPONDEU) tentativas.remove(c.getInscricaoId());
            else tentativas.merge(c.getInscricaoId(), 1, Integer::sum);
        }
        return tentativas;
    }
}
