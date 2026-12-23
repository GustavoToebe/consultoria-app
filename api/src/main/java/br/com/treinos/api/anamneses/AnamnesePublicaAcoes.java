package br.com.treinos.api.anamneses;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.anamneses.AnamneseDtos.AnamnesePublica;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.fotos.FotoService;
import br.com.treinos.api.questionarios.QuestionarioImagemService;
import br.com.treinos.api.questionarios.QuestionarioResolver;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.util.UUID;

/**
 * As leituras da página pública da anamnese, cada uma numa transação curta e já dentro da consultoria do código
 * ({@link AnamnesePublicaService} abre o {@code TenantContext}). Devolvem só o necessário para responder: a marca, o primeiro nome, a
 * versão fixa e as perguntas; nunca as respostas salvas nem dado do cadastro (D9). Código inexistente, já usado, de anamnese que não é
 * mais pendente ou de aluno inativo ou anonimizado: sempre o mesmo 404. O envio mora em {@link AnamneseService#enviarPorLink}.
 */
@Service
public class AnamnesePublicaAcoes {

    private final AnamneseRepository anamneses;
    private final AlunoRepository alunos;
    private final QuestionarioResolver resolver;
    private final MarcaService marcas;
    private final FotoService fotos;
    private final QuestionarioImagemService imagens;
    private final JsonMapper json;

    public AnamnesePublicaAcoes(AnamneseRepository anamneses, AlunoRepository alunos, QuestionarioResolver resolver,
                                MarcaService marcas, FotoService fotos, QuestionarioImagemService imagens, JsonMapper json) {
        this.imagens = imagens;
        this.anamneses = anamneses;
        this.alunos = alunos;
        this.resolver = resolver;
        this.marcas = marcas;
        this.fotos = fotos;
        this.json = json;
    }

    /** A anamnese do link e o aluno dela, para as fotos (o upload confere a pendente de novo, dentro da própria transação). */
    public record Alvo(UUID alunoId, UUID anamneseId) {
        @Override
        public String toString() {
            return "Alvo[...]";
        }
    }

    @Transactional(readOnly = true)
    public AnamnesePublica consultar(String hash) {
        Anamnese a = pendente(hash);
        Aluno aluno = aluno(a);
        var v = resolver.fixa(a.getQuestionarioVersaoId());
        return new AnamnesePublica(marcas.marcaSemLogin(a.getConsultoriaId()), primeiroNome(aluno.getNome()), a.getId(), v.versaoId(),
                json.readTree(v.conteudo()), fotos.ligadas());
    }

    @Transactional(readOnly = true)
    public Alvo alvoDasFotos(String hash) {
        Anamnese a = pendente(hash);
        return new Alvo(aluno(a).getId(), a.getId());
    }

    /** Imagem de pergunta ou opção, só se a versão da anamnese a cita (senão 404, como se não existisse). */
    @Transactional(readOnly = true)
    public QuestionarioImagemService.Imagem imagem(String hash, UUID imagemId) {
        Anamnese a = pendente(hash);
        aluno(a);
        if (!QuestionarioImagemService.citadas(resolver.fixa(a.getQuestionarioVersaoId()).conteudo()).contains(imagemId)) {
            throw new NaoEncontradoException("Imagem não encontrada.");
        }
        return imagens.ler(imagemId);
    }

    private Anamnese pendente(String hash) {
        return anamneses.pendentePorCodigo(hash).orElseThrow(AnamnesePublicaAcoes::linkInvalido);
    }

    private Aluno aluno(Anamnese a) {
        return alunos.findById(a.getAlunoId()).filter(x -> x.isAtivo() && !x.isAnonimizado())
                .orElseThrow(AnamnesePublicaAcoes::linkInvalido);
    }

    private static String primeiroNome(String nome) {
        String limpo = nome.trim();
        int espaco = limpo.indexOf(' ');
        return espaco < 0 ? limpo : limpo.substring(0, espaco);
    }

    /** Inexistente, usado, dispensado, vencido por outra razão ou de aluno que saiu: sempre o mesmo 404, sem dizer qual. */
    static NaoEncontradoException linkInvalido() {
        return new NaoEncontradoException("Link inválido ou já usado. Peça um novo ao seu treinador.");
    }
}
