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
import java.util.stream.Collectors;

/**
 * As conversas de um aluno para a LGPD: as ligadas a ele ou à inscrição dele e, sem aluno, as do telefone dele. Vale com a chave
 * desligada. shortcut: contato que a Meta só identifica pelo id de usuário (sem telefone) e nunca foi ligado não é achado; o
 * vínculo à mão é o PR 5.
 */
@Service
public class PrivacidadeDasConversas {

    private static final UUID NENHUMA = new UUID(0, 0);

    /** {@code retidas}: há conversa achada pelo aluno que não sai no arquivo (não se diz de quem). */
    public record Exportadas(List<MensagemDoWhatsAppExportada> mensagens, boolean retidas) {
    }

    private final ConversaRepository conversas;
    private final MensagemRepository mensagens;
    private final CifraDasConversas cifra;
    private final VinculoDasConversas vinculo;

    PrivacidadeDasConversas(ConversaRepository conversas, MensagemRepository mensagens, CifraDasConversas cifra,
                            VinculoDasConversas vinculo) {
        this.vinculo = vinculo;
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.cifra = cifra;
    }

    /**
     * Na anonimização, antes de apagar o telefone e a inscrição (é por eles que se acha). As mensagens vão junto pelo banco. Lado
     * conservador: apaga também a sem aluno com o mesmo telefone, mesmo ligada à inscrição de outra pessoa com esse número.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID alunoId) {
        conversas.deleteAll(doAluno(alunoId, conversas.inscricaoDoAluno(alunoId)));
        conversas.flush();
    }

    /**
     * Nunca a da inscrição de outra pessoa, ligada ou não; as outras sem cadastro (mesmo telefone em dois cadastros) só saem para o
     * dono do número.
     */
    @Transactional(readOnly = true)
    public Exportadas exportar(UUID alunoId, UUID eu, int limite) {
        List<Object[]> inscricoes = conversas.inscricaoDoAluno(alunoId);
        Set<UUID> dele = inscricoes.stream().map(i -> (UUID) i[0]).collect(Collectors.toSet());
        Map<UUID, Conversa> visiveis = new HashMap<>();
        List<Conversa> achadas = doAluno(alunoId, inscricoes);
        achadas.stream().filter(c -> c.getAlunoId() != null || (c.getInscricaoId() != null ? dele.contains(c.getInscricaoId())
                        : c.getDonoId().equals(eu) && !vinculo.emOutraInscricao(c.getContatoTelefone(), dele)))
                .forEach(c -> visiveis.put(c.getId(), c));
        boolean retidas = visiveis.size() < achadas.size();
        if (visiveis.isEmpty()) {
            return new Exportadas(List.of(), retidas);
        }
        return new Exportadas(mensagens.findByConversaIdInOrderByEnviadaEmAsc(visiveis.keySet(), Limit.of(limite)).stream().map(m -> {
            Conversa c = visiveis.get(m.getConversaId());
            return new MensagemDoWhatsAppExportada(c.getContatoTelefone(), m.getOrigem() != Origem.CONTATO, m.getTipo(),
                    cifra.decifrar(c.getConsultoriaId(), m.getTextoCifrado()), m.getEnviadaEm(), m.getEditadaEm(), m.getApagadaEm());
        }).toList(), retidas);
    }

    private List<Conversa> doAluno(UUID alunoId, List<Object[]> inscricoes) {
        Set<String> telefones = new HashSet<>();
        telefones.add("-");
        for (Object[] a : conversas.telefonesDoCadastro(alunoId)) {
            incluir(telefones, (String) a[0]);
            incluir(telefones, (String) a[1]);
        }
        Set<UUID> ids = new HashSet<>();
        ids.add(NENHUMA);
        for (Object[] i : inscricoes) {
            ids.add((UUID) i[0]);
            incluir(telefones, (String) i[1]);
        }
        return conversas.doAluno(alunoId, ids, telefones);
    }

    private static void incluir(Set<String> telefones, String telefone) {
        NumeroDoWhatsApp.de(telefone).ifPresent(n -> telefones.addAll(NumeroDoWhatsApp.variantes(n)));
    }
}
