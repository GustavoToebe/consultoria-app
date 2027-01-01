package br.com.treinos.api.aparelhos;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.aparelhos.AparelhoDtos.Aparelho;
import br.com.treinos.api.aparelhos.AparelhoDtos.CadastroDoAparelho;
import br.com.treinos.api.aparelhos.AparelhoDtos.EdicaoDoAparelho;
import br.com.treinos.api.aparelhos.AparelhoDtos.PesosDaMaquina;
import br.com.treinos.api.aparelhos.AparelhoDtos.ResultadoDoAparelho;
import br.com.treinos.api.aparelhos.AparelhoDtos.Situacao;
import br.com.treinos.api.aparelhos.AparelhoDtos.UltimaMontagem;
import br.com.treinos.api.execucao.ExecucaoSerie;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.RegrasDeMontagem;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.MontagemDoAparelho;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Memória de aparelhos sincronizada (V270). Quem grava trava o aluno ({@code buscarParaAlterar}): serializa dois celulares e a
 * anonimização. Reenviar o que já está gravado não muda nada; editar sobre uma versão antiga devolve {@code CONFLITO} com a
 * cópia do servidor, para o aluno escolher. A "última montagem" sai das séries registradas, pela ordem da execução: envio
 * atrasado de um treino antigo nunca substitui a de um treino posterior.
 */
@Service
public class AparelhoService {

    static final int APARELHOS_MAXIMO = 100;

    private final AparelhoDoAlunoRepository aparelhos;
    private final AlunoRepository alunos;
    private final ExecucaoSerieRepository execucoes;
    private final JsonMapper json;

    public AparelhoService(AparelhoDoAlunoRepository aparelhos, AlunoRepository alunos, ExecucaoSerieRepository execucoes, JsonMapper json) {
        this.aparelhos = aparelhos;
        this.alunos = alunos;
        this.execucoes = execucoes;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<Aparelho> doAluno(UUID alunoId) {
        Map<String, Map<UUID, UltimaMontagem>> ultimas = ultimas(alunoId);
        return aparelhos.findByAlunoIdOrderById(alunoId).stream().map(a -> resposta(a, ultimas)).toList();
    }

    @Transactional
    public List<ResultadoDoAparelho> aplicar(UUID alunoId, List<EdicaoDoAparelho> edicoes) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        Map<String, AparelhoDoAluno> gravados = aparelhos.findByAlunoIdOrderById(alunoId).stream()
                .collect(Collectors.toMap(AparelhoDoAluno::getId, Function.identity()));
        List<ResultadoDoAparelho> resultados = new ArrayList<>();
        for (EdicaoDoAparelho e : edicoes) {
            if (e.ajustes() == null || e.perfis() == null || !RegrasDeMontagem.cadastroValido(e.id(), e.apelido(), e.ajustes(), e.perfis())) {
                resultados.add(new ResultadoDoAparelho(e.id(), Situacao.RECUSADO, "Aparelho, ajustes ou posições fora do limite.", null));
                continue;
            }
            AparelhoDoAluno atual = gravados.get(e.id());
            if (e.pesos() != null && !RegrasDeMontagem.pesosValidos(e.pesos())) {
                resultados.add(new ResultadoDoAparelho(e.id(), Situacao.RECUSADO, "Pesos da máquina fora do limite ou fora de ordem.", null));
                continue;
            }
            PesosDaMaquina pesos = e.pesos() != null || atual == null ? e.pesos() : cadastro(atual).pesos();
            Boolean semDivisao = (e.semDivisao() != null || atual == null) ? e.semDivisao() : cadastro(atual).semDivisao();
            CadastroDoAparelho novo = new CadastroDoAparelho(e.apelido(), e.ajustes(), e.perfis(), e.arquivado(), pesos, semDivisao);
            Situacao situacao = Situacao.ACEITO;
            if (atual == null && gravados.size() >= APARELHOS_MAXIMO) {
                resultados.add(new ResultadoDoAparelho(e.id(), Situacao.RECUSADO,
                        "Limite de " + APARELHOS_MAXIMO + " aparelhos, contando os arquivados.", null));
                continue;
            }
            if (atual == null) {
                atual = new AparelhoDoAluno(alunoId, e.id());
                atual.gravar(json.writeValueAsString(novo));
                atual = aparelhos.save(atual);
                gravados.put(e.id(), atual);
            } else if (!novo.equals(cadastro(atual))) {
                if (e.versaoBase() == atual.getVersao()) {
                    atual.gravar(json.writeValueAsString(novo));
                } else {
                    situacao = Situacao.CONFLITO;
                }
            }
            resultados.add(new ResultadoDoAparelho(e.id(), situacao, null, resposta(atual, Map.of())));
        }
        return resultados;
    }

    /** Anonimização e "Excluir minha conta"; consultoria explícita. */
    @Transactional
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        aparelhos.apagarDoAluno(consultoriaId, alunoId);
    }

    private CadastroDoAparelho cadastro(AparelhoDoAluno a) {
        return json.readValue(a.getCadastro(), CadastroDoAparelho.class);
    }

    private Aparelho resposta(AparelhoDoAluno a, Map<String, Map<UUID, UltimaMontagem>> ultimas) {
        CadastroDoAparelho c = cadastro(a);
        return new Aparelho(a.getId(), a.getVersao(), c.apelido(), c.ajustes(), c.perfis(), c.arquivado(), c.pesos(), c.semDivisao(),
                ultimas.getOrDefault(a.getId(), Map.of()));
    }

    /** Aparelho → exercício → a montagem mais recente. */
    private Map<String, Map<UUID, UltimaMontagem>> ultimas(UUID alunoId) {
        Map<String, Map<UUID, UltimaMontagem>> porAparelho = new HashMap<>();
        // shortcut: só as 2000 séries com aparelho mais recentes; agrupar no banco se um aluno passar disso entre dois usos.
        for (ExecucaoSerie s : execucoes.findTop2000ByAlunoIdAndMontagemNotNullAndExercicioIdNotNullOrderByDataDescAlteradoNoAparelhoEmDesc(alunoId)) {
            MontagemDoAparelho m = json.readValue(s.getMontagem(), MontagemDoAparelho.class);
            porAparelho.computeIfAbsent(m.aparelhoId(), x -> new LinkedHashMap<>())
                    .putIfAbsent(s.getExercicioId(), new UltimaMontagem(m, s.getData(), s.getAlteradoNoAparelhoEm()));
        }
        return porAparelho;
    }
}
