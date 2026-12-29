package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.InscricaoDtos.ContatoExportado;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoExportada;
import br.com.treinos.api.inscricoes.InscricaoDtos.NotaExportada;
import br.com.treinos.api.inscricoes.InscricaoDtos.PropostaExportada;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.UUID;

/**
 * A inscrição que virou o aluno, para a privacidade: a exportação do aluno a leva (revisão de segurança de 19/10: antes
 * ficava fora, e o arquivo não trazia tudo o que a consultoria guarda da pessoa) e, ao anonimizar o aluno, ela (nome,
 * WhatsApp, e-mail, objetivo, observação, texto de "Outro" do plano, respostas às perguntas do treinador e notas) é apagada inteira, dentro da
 * transação da anonimização. As respostas vão na exportação com o id da versão respondida, como as da anamnese.
 */
@Service
public class InscricaoDoAluno {

    private final InscricaoRepository inscricoes;
    private final InscricaoNotaRepository notas;
    private final InscricaoContatoRepository contatos;
    private final JsonMapper json;

    public InscricaoDoAluno(InscricaoRepository inscricoes, InscricaoNotaRepository notas,
                            InscricaoContatoRepository contatos, JsonMapper json) {
        this.contatos = contatos;
        this.inscricoes = inscricoes;
        this.notas = notas;
        this.json = json;
    }

    /** Zero ou uma (uma inscrição vira no máximo um aluno, e um aluno vem de no máximo uma inscrição). */
    @Transactional(readOnly = true)
    public List<InscricaoExportada> exportar(UUID alunoId) {
        return inscricoes.findByAlunoId(alunoId).map(i -> List.of(new InscricaoExportada(i.getCriadaEm(), i.getNome(),
                i.getWhatsapp(), i.getEmail(), i.getObjetivo(), i.getObservacao(), i.getCienciaEm(), i.getCienciaTexto(),
                notas.findByInscricaoIdOrderByCriadaEmAsc(i.getId()).stream()
                        .map(n -> new NotaExportada(n.getCriadaEm(), n.getTexto())).toList(),
                i.getSexo() == null ? null : i.getSexo().name(), i.getInteresse(), i.getModalidadeDesejada(),
                i.getPrevisaoInicio(), i.getOrigemInformada(), i.temProposta() ? new PropostaExportada(
                        i.getPropostaPlanoNome(), i.getPropostaModalidade(), i.getPropostaPeriodicidade(),
                        i.getPropostaValorCentavos(), i.getPropostaCondicoes()) : null,
                i.getQuestionarioVersaoId(), i.getRespostas() == null ? null : json.readTree(i.getRespostas()), i.getInstagram(),
                i.getPlanoOutroTexto(), i.getOrigemCadastro(),
                contatos.findByInscricaoIdInOrderByCriadoEmAsc(List.of(i.getId())).stream()
                        .map(c -> new ContatoExportado(c.getCriadoEm(), c.getCanal(), c.getResultado())).toList())))
                .orElse(List.of());
    }

    /** Quem é a pessoa na inscrição que virou o aluno: o que a reserva online precisa para achar as dela. */
    public record Contato(UUID inscricaoId, String email) { }

    @Transactional(readOnly = true)
    public Contato contato(UUID alunoId) {
        return inscricoes.findByAlunoId(alunoId).map(i -> new Contato(i.getId(), i.getEmail())).orElse(new Contato(null, null));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID alunoId) {
        inscricoes.findByAlunoId(alunoId).ifPresent(i -> {
            notas.apagarDaInscricao(i.getId());
            inscricoes.delete(i);
            inscricoes.flush();
        });
    }
}
