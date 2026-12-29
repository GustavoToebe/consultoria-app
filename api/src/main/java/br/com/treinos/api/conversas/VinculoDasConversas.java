package br.com.treinos.api.conversas;

import br.com.treinos.api.inscricoes.SituacaoInscricao;
import br.com.treinos.api.whatsapp.NumeroDoWhatsApp;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * De quem é a conversa: casa o telefone, com e sem o nono dígito, com aluno e interessado da mesma consultoria. Com dois
 * candidatos não escolhe (fica sem cadastro, só para o dono). Também leva a conversa do interessado aceito para o aluno.
 */
@Component
public class VinculoDasConversas {

    private final ConversaRepository conversas;

    VinculoDasConversas(ConversaRepository conversas) {
        this.conversas = conversas;
    }

    void casar(Conversa c) {
        if (c.getAlunoId() != null) {
            return;
        }
        if (c.getInscricaoId() != null) {
            conversas.alunoDaInscricao(c.getInscricaoId()).stream().filter(java.util.Objects::nonNull).findFirst()
                    .ifPresent(c::vincularAluno);
            return;
        }
        String telefone = c.getContatoTelefone();
        if (telefone == null || telefone.length() < 8) {
            return;
        }
        Set<String> mesmos = NumeroDoWhatsApp.variantes(telefone);
        String fim = "%" + telefone.substring(telefone.length() - 4);
        Set<UUID> alunos = new HashSet<>();
        List<UUID> interessados = new ArrayList<>();
        for (Object[] a : conversas.alunosComFinal(fim)) {
            if (casa(mesmos, (String) a[1]) || casa(mesmos, (String) a[2])) {
                alunos.add((UUID) a[0]);
            }
        }
        Set<SituacaoInscricao> situacoes = new HashSet<>(SituacaoInscricao.ABERTAS);
        situacoes.add(SituacaoInscricao.ACEITA);
        for (Object[] i : conversas.inscricoesComFinal(fim, situacoes)) {
            if (!casa(mesmos, (String) i[1])) {
                continue;
            }
            if (i[2] == null) {
                interessados.add((UUID) i[0]);
            } else {
                alunos.add((UUID) i[2]);
            }
        }
        if (alunos.size() + interessados.size() != 1) {
            return;
        }
        if (alunos.isEmpty()) {
            c.vincularInteressado(interessados.getFirst());
        } else {
            c.vincularAluno(alunos.iterator().next());
        }
    }

    /** No aceite da inscrição, na mesma transação. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void interessadoVirouAluno(UUID inscricaoId, UUID alunoId) {
        conversas.findByInscricaoId(inscricaoId).forEach(c -> c.vincularAluno(alunoId));
    }

    private static boolean casa(Set<String> mesmos, String telefone) {
        return NumeroDoWhatsApp.de(telefone).filter(mesmos::contains).isPresent();
    }
}
