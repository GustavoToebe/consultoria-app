package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.MensagemDoWhatsAppExportada;
import br.com.treinos.api.conversas.ConversasDtos.Origem;
import br.com.treinos.api.whatsapp.NumeroDoWhatsApp;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * As conversas de um aluno para a LGPD: as ligadas a ele ou à inscrição dele e, sem aluno, as do telefone dele. Vale com a chave
 * desligada. shortcut: contato que a Meta só identifica pelo id de usuário (sem telefone) e nunca foi ligado não é achado; o
 * vínculo à mão é o PR 5.
 */
@Service
public class PrivacidadeDasConversas {

    private static final UUID NENHUMA = new UUID(0, 0);

    private final ConversaRepository conversas;
    private final MensagemRepository mensagens;
    private final CifraDasConversas cifra;

    PrivacidadeDasConversas(ConversaRepository conversas, MensagemRepository mensagens, CifraDasConversas cifra) {
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.cifra = cifra;
    }

    /** Na anonimização, antes de apagar o telefone e a inscrição (é por eles que se acha). As mensagens vão junto pelo banco. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID alunoId) {
        conversas.deleteAll(doAluno(alunoId));
        conversas.flush();
    }

    /** A sem cadastro (mesmo telefone em dois cadastros) só sai para o dono do número. */
    @Transactional(readOnly = true)
    public List<MensagemDoWhatsAppExportada> exportar(UUID alunoId, UUID eu, int limite) {
        Map<UUID, Conversa> visiveis = new HashMap<>();
        doAluno(alunoId).stream().filter(c -> c.getAlunoId() != null || c.getInscricaoId() != null || c.getDonoId().equals(eu))
                .forEach(c -> visiveis.put(c.getId(), c));
        if (visiveis.isEmpty()) {
            return List.of();
        }
        return mensagens.findByConversaIdInOrderByEnviadaEmAsc(visiveis.keySet(), Limit.of(limite)).stream().map(m -> {
            Conversa c = visiveis.get(m.getConversaId());
            return new MensagemDoWhatsAppExportada(c.getContatoTelefone(), m.getOrigem() != Origem.CONTATO, m.getTipo(),
                    cifra.decifrar(c.getConsultoriaId(), m.getTextoCifrado()), m.getEnviadaEm(), m.getEditadaEm(), m.getApagadaEm());
        }).toList();
    }

    private List<Conversa> doAluno(UUID alunoId) {
        Set<String> telefones = new HashSet<>();
        telefones.add("-");
        for (Object[] a : conversas.telefonesDoCadastro(alunoId)) {
            incluir(telefones, (String) a[0]);
            incluir(telefones, (String) a[1]);
        }
        UUID inscricao = NENHUMA;
        for (Object[] i : conversas.inscricaoDoAluno(alunoId)) {
            inscricao = (UUID) i[0];
            incluir(telefones, (String) i[1]);
        }
        return conversas.doAluno(alunoId, inscricao, telefones);
    }

    private static void incluir(Set<String> telefones, String telefone) {
        NumeroDoWhatsApp.de(telefone).ifPresent(n -> telefones.addAll(NumeroDoWhatsApp.variantes(n)));
    }
}
