package br.com.treinos.api.automacoes;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.alunos.AniversariantesService;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.automacoes.EntregaDeAutomacao.Motivo;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.painel.SemRegistroService;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import br.com.treinos.api.tags.AlunoTagRepository;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.MonthDay;
import java.time.temporal.IsoFields;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Quem a regra alcança hoje e qual é a ocorrência de cada um (o que impede o mesmo aviso de sair duas vezes). Vale para a rotina e
 * para a conferência de novo na hora do envio. Exige transação e {@code TenantContext} abertos por quem chama.
 */
@Component
class CandidatosDaAutomacao {

    /** {@code dias} só em "sem treino". */
    record Candidato(Aluno aluno, String ocorrencia, Integer dias) {
        @Override
        public String toString() {
            return "Candidato[...]";
        }
    }

    private final AlunoRepository alunos;
    private final AlunoTagRepository tags;
    private final ExecucaoSerieRepository execucoes;
    private final SemRegistroService semRegistro;
    private final SessaoConcluidaRepository sessoes;
    private final UsuarioRepository usuarios;
    private final PoliticaDeAcesso politica;

    CandidatosDaAutomacao(AlunoRepository alunos, AlunoTagRepository tags, ExecucaoSerieRepository execucoes,
                          SemRegistroService semRegistro, SessaoConcluidaRepository sessoes, UsuarioRepository usuarios,
                          PoliticaDeAcesso politica) {
        this.politica = politica;
        this.alunos = alunos;
        this.tags = tags;
        this.execucoes = execucoes;
        this.semRegistro = semRegistro;
        this.sessoes = sessoes;
        this.usuarios = usuarios;
    }

    /** Só quem pode receber: ativo, não anonimizado, com acesso ao app (nem desativado, pausado por atraso ou com o prazo encerrado). */
    static boolean recebe(Aluno a) {
        return a.isAtivo() && !a.isAnonimizado() && a.getUsuarioId() != null && a.getAcessoDesativadoEm() == null;
    }

    /** O público da regra entre os que podem receber, em ordem de nome. */
    List<Aluno> publico(RegraDeAutomacao regra) {
        return comAcesso(alvo(regra));
    }

    /** Entre os mirados, quem pode receber agora (inclusive o prazo de acesso, que é da política). */
    List<Aluno> comAcesso(List<Aluno> alvo) {
        return politica.comAcesso(alvo.stream().filter(CandidatosDaAutomacao::recebe).toList());
    }

    /** Os ativos que a regra mira, com ou sem acesso ao app. */
    List<Aluno> alvo(RegraDeAutomacao regra) {
        List<Aluno> todos = alunos.ativosDoEscopo(null);
        if (regra.getPublico() == RegraDeAutomacao.Publico.TODOS) {
            return todos;
        }
        Set<UUID> escolhidos = Set.copyOf(regra.getPublico() == RegraDeAutomacao.Publico.TAG
                ? tags.alunosDaTag(regra.getTagId()) : regra.getAlunos());
        return todos.stream().filter(a -> escolhidos.contains(a.getId())).toList();
    }

    List<Candidato> de(RegraDeAutomacao regra, List<Aluno> publico, LocalDate hoje) {
        if (publico.isEmpty()) {
            return List.of();
        }
        List<UUID> ids = publico.stream().map(Aluno::getId).toList();
        return switch (regra.getEvento()) {
            // O episódio é o último dia de treino (ou o do primeiro plano): treinar de novo abre outro.
            case SEM_TREINO -> {
                Map<UUID, LocalDate> ultimo = new HashMap<>();
                execucoes.ultimoRegistro(ids).forEach(u -> ultimo.put(u.alunoId(), u.data()));
                yield semRegistro.parados(publico, ultimo, regra.getDias(), hoje).stream()
                        .map(p -> new Candidato(p.aluno(), String.valueOf(p.ultimoRegistro() != null ? p.ultimoRegistro() : p.planoDesde()),
                                p.dias()))
                        .toList();
            }
            case BOAS_VINDAS -> {
                Set<UUID> entraram = usuarios.findAllById(publico.stream().map(Aluno::getUsuarioId).toList()).stream()
                        .filter(u -> u.getUltimoLoginEm() != null).map(Usuario::getId).collect(Collectors.toSet());
                yield publico.stream().filter(a -> entraram.contains(a.getUsuarioId())).map(a -> new Candidato(a, "unica", null)).toList();
            }
            // Só o que foi concluído depois de ativar e é de hoje ou de ontem: histórico importado ou antigo nunca gera elogio.
            case TREINO_CONCLUIDO -> {
                Map<UUID, Aluno> porId = publico.stream().collect(Collectors.toMap(Aluno::getId, a -> a));
                yield sessoes.concluidasDesde(ids, hoje.minusDays(1), regra.getAtivadaEm()).stream()
                        .map(s -> new Candidato(porId.get(s.getAlunoId()), s.getId().toString(), null)).toList();
            }
            case PERGUNTA_SEMANAL -> {
                if (hoje.getDayOfWeek().getValue() != regra.getDiaDaSemana()) {
                    yield List.of();
                }
                String semana = hoje.get(IsoFields.WEEK_BASED_YEAR) + "-S" + hoje.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
                yield publico.stream().map(a -> new Candidato(a, semana, null)).toList();
            }
            case ANIVERSARIO -> publico.stream()
                    .filter(a -> a.getDataNascimento() != null
                            && AniversariantesService.diasAte(MonthDay.from(a.getDataNascimento()), hoje) == 0)
                    .map(a -> new Candidato(a, String.valueOf(hoje.getYear()), null)).toList();
        };
    }

    /** Saiu do público: por ter perdido o acesso ou por não ser mais mirado. */
    Motivo porQueSaiu(UUID alunoId) {
        return alunos.findById(alunoId).filter(a -> !comAcesso(List.of(a)).isEmpty()).isPresent() ? Motivo.FORA_DO_PUBLICO
                : Motivo.SEM_ACESSO;
    }

    /**
     * A conferência de novo, antes do envio revisado: a regra ligada, o aluno no público e, em "sem treino", o mesmo episódio.
     * Nulo quando o aviso ainda vale.
     */
    Motivo porQueNaoVale(RegraDeAutomacao regra, Aluno aluno, String ocorrencia) {
        if (!regra.isAtiva()) {
            return Motivo.REGRA_PAUSADA;
        }
        List<Aluno> so = publico(regra).stream().filter(a -> a.getId().equals(aluno.getId())).toList();
        if (so.isEmpty()) {
            return porQueSaiu(aluno.getId());
        }
        return regra.getEvento() == Evento.SEM_TREINO
                && de(regra, so, LocalDate.now(Fuso.BRASILIA)).stream().noneMatch(c -> c.ocorrencia().equals(ocorrencia))
                ? Motivo.VOLTOU_A_TREINAR : null;
    }
}
