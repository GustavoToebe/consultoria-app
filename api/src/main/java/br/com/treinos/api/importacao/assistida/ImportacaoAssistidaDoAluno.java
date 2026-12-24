package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.importacao.assistida.ImportacaoAssistidaDtos.GrupoImportavel;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * A importação assistida para a privacidade: ao anonimizar o aluno (ou ele excluir a conta), o que as sessões em andamento
 * ainda guardam dele sai. Grupo ligado a ele ({@code alunoExistenteId}) vira esqueleto ignorado (sem nome, peso, treino
 * nem dieta) e ele deixa de aparecer como candidato nos outros grupos (o candidato leva o nome do cadastro). Os grupos já
 * importados já são esqueleto, e a sessão inteira some em 7 dias ({@link ImportacaoAssistidaRetencao}). Filtra em Java
 * sobre as sessões da consultoria (poucas, com prazo curto): sem SQL nativo. A exportação do aluno não leva as sessões:
 * são rascunho transitório de quem importa, sem vínculo estável com o aluno que a gravação cria.
 */
@Service
public class ImportacaoAssistidaDoAluno {

    private final ImportacaoSessaoRepository sessoes;
    private final ImportacaoArquivoRepository arquivos;
    private final JsonMapper json;

    public ImportacaoAssistidaDoAluno(ImportacaoSessaoRepository sessoes, ImportacaoArquivoRepository arquivos,
                                      JsonMapper json) {
        this.sessoes = sessoes;
        this.arquivos = arquivos;
        this.json = json;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID alunoId) {
        for (ImportacaoSessao sessao : sessoes.findAll()) {
            List<GrupoImportavel> grupos = SessaoJson.grupos(json, sessao);
            boolean mudou = false;
            List<GrupoImportavel> novos = new ArrayList<>();
            for (GrupoImportavel g : grupos) {
                GrupoImportavel novo = semOAluno(g, alunoId);
                mudou |= !novo.equals(g);
                novos.add(novo);
            }
            if (mudou) {
                SessaoJson.gravarGrupos(json, sessao, novos);
                // O que o treinador deixou marcado e ligado (perguntas do documento) também sai.
                SessaoJson.gravarRevisaoSalva(json, sessao, null);
                boolean aindaAberta = novos.stream().anyMatch(g ->
                        (!"IMPORTADO".equals(g.estado()) && !"IGNORAR".equals(g.destino())) || "ERRO".equals(g.estado()));
                if (!aindaAberta) {
                    // As dúvidas citam o nome do arquivo e o trecho original.
                    sessao.aplicarRespostas("[]", null, "[]");
                    arquivos.esquecerArquivosDaSessao(sessao.getId());
                }
            }
        }
        sessoes.flush();
    }

    /** O mesmo objeto quando o grupo não cita o aluno. Candidato e páginas saem no mesmo passo. */
    private static GrupoImportavel semOAluno(GrupoImportavel g, UUID alunoId) {
        if (alunoId.equals(g.alunoExistenteId())) {
            return g.limpo("IGNORADO", "IGNORAR");
        }
        GrupoImportavel novo = g;
        if (g.candidatos() != null && g.candidatos().stream().anyMatch(c -> alunoId.equals(c.alunoId()))) {
            novo = novo.comCandidatos(g.candidatos().stream().filter(c -> !alunoId.equals(c.alunoId())).toList());
        }
        if (g.paginas().stream().anyMatch(p -> p.lido() != null && alunoId.equals(p.lido().alunoExistenteId()))) {
            novo = novo.comPaginas(List.of());
        }
        return novo;
    }
}
