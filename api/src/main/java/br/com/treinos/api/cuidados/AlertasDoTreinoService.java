package br.com.treinos.api.cuidados;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Cuidado;
import br.com.treinos.api.cuidados.CuidadoDtos.AlertasDoTreino;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoNoAviso;
import br.com.treinos.api.cuidados.CuidadoDtos.ExercicioComAviso;
import br.com.treinos.api.cuidados.CuidadoDtos.MotivoNoAviso;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Avisos de exercício pelo que o aluno informou e a consultoria confirmou, calculados na hora. Mesma chave dos alertas da
 * dieta ({@code TREINOS_CUIDADOS_ALERTAS}). Número fixo de consultas (o corte sem dado sensível lê os planos do aluno).
 */
@Service
public class AlertasDoTreinoService {

    /** Um lugar do treino com região principal (ou marca) de um cuidado "Não usar". */
    public record Pendencia(String caminho, String onde) {
    }

    private static final AlertasDoTreino NADA = new AlertasDoTreino(false, List.of(), List.of(), List.of(), List.of());

    private final boolean ligados;
    private final CuidadoSaudeRepository cuidados;
    private final OrientacaoDeCuidadoRepository orientacoes;
    private final AlunoRepository alunos;
    private final ExercicioRepository exercicios;
    private final ClassificacaoDeExercicios classificacao;
    private final UsuarioRepository usuarios;
    private final PlanoTreinoRepository planos;
    private final PlanoTreinoVersaoRepository versoes;
    private final JsonMapper json;

    public AlertasDoTreinoService(@Value("${treinos.cuidados.alertas:true}") boolean ligados, CuidadoSaudeRepository cuidados,
                                  OrientacaoDeCuidadoRepository orientacoes, AlunoRepository alunos, ExercicioRepository exercicios,
                                  ClassificacaoDeExercicios classificacao, UsuarioRepository usuarios, PlanoTreinoRepository planos,
                                  PlanoTreinoVersaoRepository versoes, JsonMapper json) {
        this.ligados = ligados;
        this.cuidados = cuidados;
        this.orientacoes = orientacoes;
        this.alunos = alunos;
        this.exercicios = exercicios;
        this.classificacao = classificacao;
        this.usuarios = usuarios;
        this.planos = planos;
        this.versoes = versoes;
        this.json = json;
    }

    /**
     * Para o editor: os exercícios da biblioteca que pedem conferência. Sem {@code veSaude} vão só os ids dos exercícios dos
     * treinos do próprio aluno, sem motivo: a biblioteca inteira marcada diria qual é a região.
     */
    @Transactional(readOnly = true)
    public AlertasDoTreino paraEquipe(UUID alunoId, boolean veSaude) {
        if (alunos.findById(alunoId).isEmpty()) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
        if (!ligados) {
            return NADA;
        }
        Orientacoes daConsultoria = new Orientacoes(orientacoes.findAll());
        List<CuidadoSaude> confirmados = cuidados.doAluno(alunoId).stream()
                .filter(c -> c.getDados().situacao() == CuidadoSaude.Situacao.CONFIRMADO).toList();
        List<Cuidado> relevantes = confirmados.stream().filter(c -> CruzamentoDeExercicios.entra(c.getDados(), daConsultoria))
                .map(c -> new Cuidado(c.getId(), c.getRevisao(), c.getDados())).toList();
        // Região sem exercício classificado (torácica, pé, outra): o cuidado existe, mas não gera aviso, e a tela diz.
        List<String> semAlerta = confirmados.stream().filter(c -> CruzamentoDeExercicios.noCorpo(c.getDados()))
                .filter(c -> c.getDados().regiao() == CuidadoSaude.Regiao.OUTRA || c.getDados().regiao() == CuidadoSaude.Regiao.TORACICA
                        || c.getDados().regiao() == CuidadoSaude.Regiao.PE)
                .map(c -> c.getDados().titulo()).distinct().toList();
        if (relevantes.isEmpty()) {
            return veSaude ? new AlertasDoTreino(false, List.of(), semAlerta, List.of(), List.of()) : NADA;
        }
        Set<UUID> dosPlanos = veSaude ? null : idsDosPlanos(alunoId);
        List<ExercicioComAviso> achados = new ArrayList<>();
        List<UUID> semRegioes = new ArrayList<>();
        for (Exercicio e : veSaude ? exercicios.findAll() : exercicios.findAllById(dosPlanos)) {
            var regioes = classificacao.de(e.getNome());
            if (regioes == null) {
                semRegioes.add(e.getId());
                continue;
            }
            var motivos = CruzamentoDeExercicios.motivos(regioes, relevantes, daConsultoria);
            if (!motivos.isEmpty()) {
                achados.add(new ExercicioComAviso(e.getId(), motivos.stream().anyMatch(CruzamentoDeExercicios.Motivo::naoUsar),
                        motivos.stream().map(m -> new MotivoNoAviso(m.cuidadoId(), m.como().name(), m.detalhe())).toList()));
            }
        }
        if (!veSaude) {
            return new AlertasDoTreino(true, List.of(), List.of(), achados.stream()
                    .map(a -> new ExercicioComAviso(a.exercicioId(), false, List.of())).toList(), List.of());
        }
        UUID consultoria = TenantContext.get();
        Map<UUID, String> nomes = usuarios
                .findAllById(confirmados.stream().map(CuidadoSaude::getInformadoPor).collect(Collectors.toSet())).stream()
                .filter(u -> u.getConsultoriaId().equals(consultoria)).collect(Collectors.toMap(Usuario::getId, Usuario::getNome));
        Set<UUID> ids = relevantes.stream().map(Cuidado::id).collect(Collectors.toSet());
        List<CuidadoNoAviso> noAviso = confirmados.stream().filter(c -> ids.contains(c.getId())).map(c -> {
            var d = c.getDados();
            var o = daConsultoria.para(d);
            return new CuidadoNoAviso(c.getId(), d.titulo(), daConsultoria.nivel(d), nomes.get(c.getInformadoPor()), c.getOrigem(),
                    c.getInformadoEm(), d.orientacao(), o == null ? null : o.getTexto());
        }).toList();
        return new AlertasDoTreino(false, noAviso, semAlerta, achados, semRegioes);
    }

    /** O que a publicação pede para confirmar: só região principal ou marca, com "Não usar". Sem nome nem motivo. */
    @Transactional(readOnly = true)
    public List<Pendencia> pendentes(UUID alunoId, ConteudoTreino conteudo) {
        if (!ligados) {
            return List.of();
        }
        Orientacoes daConsultoria = new Orientacoes(orientacoes.findAll());
        List<Cuidado> relevantes = cuidados.doAluno(alunoId).stream()
                .filter(c -> CruzamentoDeExercicios.entra(c.getDados(), daConsultoria))
                .map(c -> new Cuidado(c.getId(), c.getRevisao(), c.getDados())).toList();
        if (relevantes.isEmpty()) {
            return List.of();
        }
        Set<UUID> naoUsar = exercicios.findAllById(ids(conteudo)).stream()
                .filter(e -> CruzamentoDeExercicios.motivos(classificacao.de(e.getNome()), relevantes, daConsultoria).stream()
                        .anyMatch(CruzamentoDeExercicios.Motivo::naoUsar))
                .map(Exercicio::getId).collect(Collectors.toSet());
        List<Pendencia> saida = new ArrayList<>();
        conteudo.sessoesPorCaminho().forEach((caminho, sessao) -> {
            var lista = sessao.exerciciosOuVazio();
            for (int i = 0; i < lista.size(); i++) {
                var item = lista.get(i);
                boolean marcado = (item.exercicioId() != null && naoUsar.contains(item.exercicioId()))
                        || (item.alternativas() != null && item.alternativas().stream().anyMatch(a -> naoUsar.contains(a.exercicioId())));
                if (marcado) {
                    saida.add(new Pendencia(caminho + ".exercicios[" + i + "]",
                            (caminho.startsWith("semanas[") ? "Semana " + (Integer.parseInt(caminho.substring(8, caminho.indexOf(']'))) + 1) + ", " : "")
                                    + (sessao.nome() == null || sessao.nome().isBlank() ? "Sessão" : sessao.nome()) + ", exercício " + (i + 1)));
                }
            }
        });
        return saida;
    }

    /** Os exercícios (e alternativas) dos treinos do aluno: rascunhos e versões publicadas. */
    private Set<UUID> idsDosPlanos(UUID alunoId) {
        Set<UUID> saida = new HashSet<>();
        for (var plano : planos.findByAlunoIdOrderByCriadoEmDesc(alunoId)) {
            saida.addAll(ids(json.readValue(plano.getRascunho(), ConteudoTreino.class)));
            versoes.findByPlanoIdOrderByNumeroAsc(plano.getId())
                    .forEach(v -> saida.addAll(ids(json.readValue(v.getConteudo(), ConteudoTreino.class))));
        }
        return saida;
    }

    private static Set<UUID> ids(ConteudoTreino conteudo) {
        Set<UUID> saida = new HashSet<>();
        conteudo.todasAsSessoes().forEach(s -> s.exerciciosOuVazio().forEach(e -> {
            saida.add(e.exercicioId());
            if (e.alternativas() != null) {
                e.alternativas().forEach(a -> saida.add(a.exercicioId()));
            }
        }));
        saida.remove(null);
        return saida;
    }
}
