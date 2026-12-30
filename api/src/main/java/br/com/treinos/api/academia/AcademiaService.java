package br.com.treinos.api.academia;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.academia.AcademiaDtos.Academia;
import br.com.treinos.api.academia.AcademiaDtos.AcademiaInformada;
import br.com.treinos.api.academia.AcademiaDtos.Cadastro;
import br.com.treinos.api.academia.AcademiaDtos.Envio;
import br.com.treinos.api.academia.AcademiaDtos.Resposta;
import br.com.treinos.api.academia.AcademiaDtos.Situacao;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * A academia do aluno na conta dele (V611). Quem grava trava o aluno ({@code buscarParaAlterar}): serializa dois celulares e a
 * anonimização. Reenviar o que já está gravado não muda nada; mudança sobre uma versão antiga devolve {@code CONFLITO} com a
 * cópia do servidor, para o celular juntar e reenviar.
 */
@Service
public class AcademiaService {

    static final int ANILHAS_MAXIMO = 12;
    static final int SOLTOS_MAXIMO = 6;
    static final int HALTERES_MAXIMO = 60;
    static final int EQUIPAMENTOS_MAXIMO = 500;

    private final AcademiaDoAlunoRepository academias;
    private final AlunoRepository alunos;
    private final JsonMapper json;

    public AcademiaService(AcademiaDoAlunoRepository academias, AlunoRepository alunos, JsonMapper json) {
        this.academias = academias;
        this.alunos = alunos;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Academia doAluno(UUID alunoId) {
        return academias.findByAlunoId(alunoId).map(this::resposta).orElseGet(() -> new Academia(0, null, Map.of()));
    }

    /** Vazia ou com uma linha, para a exportação dos dados do aluno. */
    @Transactional(readOnly = true)
    public List<Academia> paraExportar(UUID alunoId) {
        return academias.findByAlunoId(alunoId).map(this::resposta).stream().toList();
    }

    @Transactional
    public Resposta gravar(UUID alunoId, Envio envio) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        exigirValida(envio);
        Cadastro novo = new Cadastro(envio.academia(), envio.equipamentos());
        AcademiaDoAluno atual = academias.findByAlunoId(alunoId).orElse(null);
        if (atual != null && novo.equals(cadastro(atual))) {
            return new Resposta(Situacao.ACEITO, resposta(atual));
        }
        if (envio.versaoBase() != (atual == null ? 0 : atual.getVersao())) {
            return new Resposta(Situacao.CONFLITO, atual == null ? new Academia(0, null, Map.of()) : resposta(atual));
        }
        if (atual == null) {
            atual = new AcademiaDoAluno(alunoId);
        }
        atual.gravar(json.writeValueAsString(novo));
        return new Resposta(Situacao.ACEITO, resposta(academias.save(atual)));
    }

    /** Anonimização e "Excluir minha conta"; consultoria explícita. */
    @Transactional
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        academias.apagarDoAluno(consultoriaId, alunoId);
    }

    private static void exigirValida(Envio envio) {
        AcademiaInformada a = envio.academia();
        if (a != null && !(pesos(a.anilhasKg(), ANILHAS_MAXIMO) && a.pilha() != null && pesos(a.pilha().auxiliaresKg(), SOLTOS_MAXIMO)
                && pesos(a.halteresKg(), HALTERES_MAXIMO))) {
            throw invalida("academia", "Pesos ou quantidade de pesos fora do limite.");
        }
        if (envio.equipamentos().size() > EQUIPAMENTOS_MAXIMO || envio.equipamentos().containsValue(null)) {
            throw invalida("equipamentos", "Equipamentos fora do limite.");
        }
    }

    /** Até {@code maximo} pesos, cada um de 0,01 a 1000 kg com até 2 casas. */
    private static boolean pesos(List<Double> pesos, int maximo) {
        return pesos != null && pesos.size() <= maximo && pesos.stream()
                .allMatch(p -> p != null && p > 0 && p <= 1000 && BigDecimal.valueOf(p).stripTrailingZeros().scale() <= 2);
    }

    private static ValidacaoException invalida(String campo, String mensagem) {
        return new ValidacaoException("Confira a sua academia.", "ACADEMIA_INVALIDA", List.of(new ApiError.FieldError(campo, mensagem)));
    }

    private Cadastro cadastro(AcademiaDoAluno a) {
        return json.readValue(a.getCadastro(), Cadastro.class);
    }

    private Academia resposta(AcademiaDoAluno a) {
        Cadastro c = cadastro(a);
        return new Academia(a.getVersao(), c.academia(), c.equipamentos());
    }
}
