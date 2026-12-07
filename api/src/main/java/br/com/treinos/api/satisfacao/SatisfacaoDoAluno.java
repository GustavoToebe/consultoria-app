package br.com.treinos.api.satisfacao;

import br.com.treinos.api.satisfacao.SatisfacaoDtos.NotaPorArea;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.RespostaExportada;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** O que a LGPD pede da pesquisa: exportar as respostas do aluno e limpar o texto livre ao anonimizar ou excluir a conta (vale com a pesquisa desligada). */
@Service
public class SatisfacaoDoAluno {

    private final SatisfacaoRespostaRepository respostas;
    private final SatisfacaoRespostaAreaRepository areas;

    public SatisfacaoDoAluno(SatisfacaoRespostaRepository respostas, SatisfacaoRespostaAreaRepository areas) {
        this.respostas = respostas;
        this.areas = areas;
    }

    @Transactional(readOnly = true)
    public List<RespostaExportada> exportar(UUID alunoId) {
        List<SatisfacaoResposta> lista = respostas.findByAlunoIdOrderByCriadoEmDesc(alunoId);
        if (lista.isEmpty()) {
            return List.of();
        }
        Map<UUID, List<SatisfacaoRespostaArea>> porResposta = areas.findByRespostaIdInOrderByOrdemAsc(lista.stream().map(SatisfacaoResposta::getId).toList())
                .stream().collect(Collectors.groupingBy(SatisfacaoRespostaArea::getRespostaId));
        return lista.stream().map(r -> new RespostaExportada(r.getCriadoEm(), r.getNotaGeral(), r.getMotivo(), r.isAutorizaContato(),
                r.isTeveProblema(), r.getRelatoProblema(), porResposta.getOrDefault(r.getId(), List.of()).stream()
                        .map(a -> new NotaPorArea(a.getAreaCodigo(), a.getAreaNome(), a.isNaoSeAplica(), a.getNota())).toList())).toList();
    }

    @Transactional
    public void apagarDoAluno(UUID alunoId) {
        respostas.limparTextoDoAluno(alunoId);
    }
}
