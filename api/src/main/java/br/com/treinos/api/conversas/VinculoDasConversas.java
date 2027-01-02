package br.com.treinos.api.conversas;

import br.com.treinos.api.inscricoes.SituacaoInscricao;
import br.com.treinos.api.whatsapp.NumeroDoWhatsApp;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * De quem é a conversa. Pelo telefone (com e sem o nono dígito, na mesma consultoria) só o aluno é ligado sozinho, e com dois
 * candidatos não escolhe (fica sem cadastro, só para o dono). A inscrição é só sugestão, que o dono confirma à mão. Também leva a
 * conversa do interessado aceito para o aluno.
 */
@Component
public class VinculoDasConversas {

    /** Uma inscrição com o telefone da conversa; {@code alunoId}: nulo enquanto é só interessado. */
    record InscricaoDoTelefone(UUID id, UUID alunoId) {
    }

    private final ConversaRepository conversas;

    VinculoDasConversas(ConversaRepository conversas) {
        this.conversas = conversas;
    }

    /** Só para a conversa que está nascendo: a que já existe sem cadastro continua só do dono. */
    void casar(Conversa c) {
        String telefone = c.getContatoTelefone();
        if (curto(telefone)) {
            return;
        }
        Set<UUID> alunos = alunosDoNumero(telefone);
        if (alunos.size() == 1) {
            c.vincularAluno(alunos.iterator().next());
        }
    }

    /**
     * As inscrições, abertas ou aceitas, que o dono pode ligar à conversa deste telefone. Número que já é de aluno só sugere a
     * inscrição que virou esse mesmo aluno; de mais de um aluno, nada.
     */
    List<InscricaoDoTelefone> sugeridas(String telefone) {
        if (curto(telefone)) {
            return List.of();
        }
        Set<SituacaoInscricao> situacoes = new HashSet<>(SituacaoInscricao.ABERTAS);
        situacoes.add(SituacaoInscricao.ACEITA);
        List<InscricaoDoTelefone> achadas = inscricoes(telefone, situacoes);
        Set<UUID> alunos = alunosDoNumero(telefone);
        boolean cabe = alunos.isEmpty()
                || (alunos.size() == 1 && achadas.stream().allMatch(i -> alunos.contains(i.alunoId())));
        return cabe ? achadas : List.of();
    }

    /** A confirmação do dono: a inscrição que já virou aluno leva ao aluno. */
    void ligar(Conversa c, InscricaoDoTelefone inscricao) {
        if (inscricao.alunoId() == null) {
            c.vincularInteressado(inscricao.id());
        } else {
            c.vincularAluno(inscricao.alunoId());
        }
    }

    /** Se o telefone também está em inscrição que não é uma destas, em qualquer situação. */
    boolean emOutraInscricao(String telefone, Set<UUID> destas) {
        return inscricoes(telefone, EnumSet.allOf(SituacaoInscricao.class)).stream().anyMatch(i -> !destas.contains(i.id()));
    }

    private List<InscricaoDoTelefone> inscricoes(String telefone, Set<SituacaoInscricao> situacoes) {
        if (curto(telefone)) {
            return List.of();
        }
        Set<String> mesmos = NumeroDoWhatsApp.variantes(telefone);
        return conversas.inscricoesComFinal(fim(telefone), situacoes).stream().filter(i -> casa(mesmos, (String) i[1]))
                .map(i -> new InscricaoDoTelefone((UUID) i[0], (UUID) i[2])).toList();
    }

    /** Pelo telefone do cadastro do aluno ou pelo da inscrição aceita que o trouxe. */
    Set<UUID> alunosDoNumero(String telefone) {
        if (curto(telefone)) {
            return Set.of();
        }
        Set<String> mesmos = NumeroDoWhatsApp.variantes(telefone);
        Set<UUID> alunos = new HashSet<>();
        for (Object[] a : conversas.alunosComFinal(fim(telefone))) {
            if (casa(mesmos, (String) a[1]) || casa(mesmos, (String) a[2])) {
                alunos.add((UUID) a[0]);
            }
        }
        inscricoes(telefone, Set.of(SituacaoInscricao.ACEITA)).stream().map(InscricaoDoTelefone::alunoId)
                .filter(Objects::nonNull).forEach(alunos::add);
        return alunos;
    }

    /**
     * Conversa de aluno fica até o cadastro sair: ligada a ele, à inscrição que virou aluno ou só com o telefone dele (o cadastro
     * feito depois não liga a conversa sozinho).
     */
    boolean deAluno(Conversa c) {
        return c.getAlunoId() != null
                || (c.getInscricaoId() != null && conversas.contatoDaInscricao(c.getInscricaoId()).stream().anyMatch(i -> i[1] != null))
                || finalDeAluno(c.getContatoTelefone());
    }

    /**
     * Só para decidir se apaga: os 8 últimos dígitos iguais aos de um aluno já contam. O WhatsApp põe ou tira dígito no meio do
     * número (9 no Brasil e na Argentina, 1 no México) e, na dúvida, a conversa é de aluno.
     */
    private boolean finalDeAluno(String telefone) {
        if (curto(telefone)) {
            return false;
        }
        String final8 = telefone.substring(telefone.length() - 8);
        // Um % entre os dígitos porque o cadastro vem formatado ("11 5555-00 00").
        String entreEspacos = "%" + String.join("%", telefone.substring(telefone.length() - 4).split(""));
        return conversas.alunosComFinal(entreEspacos).stream()
                .anyMatch(a -> termina((String) a[1], final8) || termina((String) a[2], final8))
                || conversas.inscricoesComFinal(fim(telefone), Set.of(SituacaoInscricao.ACEITA)).stream()
                        .anyMatch(i -> i[2] != null && termina((String) i[1], final8));
    }

    private static boolean termina(String telefone, String final8) {
        return telefone != null && telefone.replaceAll("\\D", "").endsWith(final8);
    }

    /** Os do cadastro do aluno e os das inscrições dele, com e sem o nono dígito. */
    Set<String> telefonesDoAluno(UUID alunoId) {
        Set<String> telefones = new HashSet<>();
        for (Object[] a : conversas.telefonesDoCadastro(alunoId)) {
            telefones.addAll(formas((String) a[0]));
            telefones.addAll(formas((String) a[1]));
        }
        conversas.inscricaoDoAluno(alunoId).forEach(i -> telefones.addAll(formas((String) i[1])));
        return telefones;
    }

    static Set<String> formas(String telefone) {
        return NumeroDoWhatsApp.de(telefone).map(NumeroDoWhatsApp::variantes).orElse(Set.of());
    }

    private static boolean curto(String telefone) {
        return telefone == null || telefone.length() < 8;
    }

    /** O final do número só reduz o que se compara em Java. */
    private static String fim(String telefone) {
        return "%" + telefone.substring(telefone.length() - 4);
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
