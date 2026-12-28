package br.com.treinos.api.automacoes;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AniversariantesService;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.automacoes.AutomacoesDtos.Fora;
import br.com.treinos.api.automacoes.AutomacoesDtos.NaoRecebe;
import br.com.treinos.api.automacoes.AutomacoesDtos.Proximo;
import br.com.treinos.api.automacoes.AutomacoesDtos.Proximos;
import br.com.treinos.api.automacoes.EntregaDeAutomacao.Situacao;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.painel.SemRegistroService;
import org.springframework.stereotype.Component;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.MonthDay;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * A prévia dos próximos destinatários de uma regra, antes ou depois de ligada: quem recebe e quando, e quem fica de fora e por
 * quê. Só lê. Segue a {@link RotinaDeAutomacoes}: mesma ocorrência por aluno, mesmo corte das 21h e mesma linha de base ao ligar.
 * Exige transação e {@code TenantContext} abertos por quem chama.
 */
@Component
class ProximosDaAutomacao {

    static final int NA_PREVIA = 20;

    private final CandidatosDaAutomacao candidatos;
    private final EntregaDeAutomacaoRepository entregas;
    private final ExecucaoSerieRepository execucoes;
    private final SemRegistroService semRegistro;
    private final UsuarioRepository usuarios;

    ProximosDaAutomacao(CandidatosDaAutomacao candidatos, EntregaDeAutomacaoRepository entregas, ExecucaoSerieRepository execucoes,
                        SemRegistroService semRegistro, UsuarioRepository usuarios) {
        this.candidatos = candidatos;
        this.entregas = entregas;
        this.execucoes = execucoes;
        this.semRegistro = semRegistro;
        this.usuarios = usuarios;
    }

    Proximos de(RegraDeAutomacao regra, LocalDateTime agora) {
        List<Aluno> alvo = candidatos.alvo(regra);
        List<Aluno> publico = candidatos.comAcesso(alvo);
        Map<NaoRecebe, Integer> fora = new EnumMap<>(NaoRecebe.class);
        // O escolhido que foi inativado nem está no alvo (que é de ativos), mas continua na regra.
        int mirados = regra.getPublico() == RegraDeAutomacao.Publico.ALUNOS ? regra.getAlunos().size() : alvo.size();
        if (mirados > publico.size()) {
            fora.put(NaoRecebe.SEM_ACESSO, mirados - publico.size());
        }
        List<Proximo> itens = new ArrayList<>();
        if (!publico.isEmpty()) {
            LocalDate hoje = agora.toLocalDate();
            // O primeiro dia em que ainda sai: hoje antes das 21h, senão amanhã.
            LocalDate primeiro = agora.getHour() < RotinaDeAutomacoes.FIM_DO_DIA ? hoje : hoje.plusDays(1);
            switch (regra.getEvento()) {
                case SEM_TREINO -> semTreino(regra, publico, hoje, primeiro, itens, fora);
                case BOAS_VINDAS -> boasVindas(regra, publico, primeiro, itens, fora);
                case TREINO_CONCLUIDO -> publico.forEach(a -> itens.add(proximo(a, null)));
                case PERGUNTA_SEMANAL -> perguntaSemanal(regra, publico, primeiro, itens);
                case ANIVERSARIO -> aniversario(regra, publico, primeiro, itens, fora);
            }
        }
        // Estável: no mesmo dia continua a ordem de nome.
        itens.sort(Comparator.comparing(Proximo::quando, Comparator.nullsLast(Comparator.naturalOrder())));
        return new Proximos(List.copyOf(itens.subList(0, Math.min(NA_PREVIA, itens.size()))), itens.size(),
                fora.entrySet().stream().map(e -> new Fora(e.getKey(), e.getValue())).toList());
    }

    private void semTreino(RegraDeAutomacao regra, List<Aluno> publico, LocalDate hoje, LocalDate primeiro, List<Proximo> itens,
                           Map<NaoRecebe, Integer> fora) {
        Map<UUID, LocalDate> ultimo = new HashMap<>();
        execucoes.ultimoRegistro(publico.stream().map(Aluno::getId).toList()).forEach(u -> ultimo.put(u.alunoId(), u.data()));
        // -1: todos os que têm dia de referência (último registro ou primeiro plano), inclusive o de hoje.
        Map<UUID, LocalDate> referencia = semRegistro.parados(publico, ultimo, -1, hoje).stream()
                .collect(Collectors.toMap(p -> p.aluno().getId(), p -> p.ultimoRegistro() != null ? p.ultimoRegistro() : p.planoDesde()));
        Map<String, Situacao> ja = gerados(regra, referencia.values().stream().map(String::valueOf).collect(Collectors.toSet()));
        for (Aluno a : publico) {
            LocalDate dia = referencia.get(a.getId());
            if (dia == null) {
                fora.merge(NaoRecebe.SEM_TREINO_PUBLICADO, 1, Integer::sum);
                continue;
            }
            // Passa a contar como ausente no dia seguinte ao limite.
            LocalDate vence = dia.plusDays(regra.getDias() + 1L);
            Situacao situacao = ja.get(chave(a, String.valueOf(dia)));
            boolean ausente = !vence.isAfter(hoje);
            // Em automático, a ausência já aberta ao ligar (ou parada há tempos) não recebe.
            boolean ignorada = ausente && regra.getModo() == RegraDeAutomacao.Modo.AUTOMATICO
                    && (!regra.isAtiva() || vence.plusDays(2).isBefore(primeiro));
            if (jaSaiu(regra, situacao)) {
                // Cancelada em automático não volta: é a ausência atual, não um aviso recebido.
                fora.merge(situacao == Situacao.IGNORADA || situacao == Situacao.CANCELADA ? NaoRecebe.JA_AUSENTE : NaoRecebe.JA_RECEBEU,
                        1, Integer::sum);
            } else if (ignorada) {
                fora.merge(NaoRecebe.JA_AUSENTE, 1, Integer::sum);
            } else {
                itens.add(proximo(a, vence.isAfter(primeiro) ? vence : primeiro));
            }
        }
    }

    private void boasVindas(RegraDeAutomacao regra, List<Aluno> publico, LocalDate primeiro, List<Proximo> itens,
                            Map<NaoRecebe, Integer> fora) {
        Set<UUID> entraram = usuarios.findAllById(publico.stream().map(Aluno::getUsuarioId).toList()).stream()
                .filter(u -> u.getUltimoLoginEm() != null).map(Usuario::getId).collect(Collectors.toSet());
        Map<String, Situacao> ja = gerados(regra, Set.of("unica"));
        for (Aluno a : publico) {
            Situacao situacao = ja.get(chave(a, "unica"));
            if (jaSaiu(regra, situacao)) {
                NaoRecebe motivo = situacao != Situacao.IGNORADA ? NaoRecebe.JA_RECEBEU
                        : entraram.contains(a.getUsuarioId()) ? NaoRecebe.JA_ENTROU : NaoRecebe.VEIO_DA_IMPORTACAO;
                fora.merge(motivo, 1, Integer::sum);
            } else if (!entraram.contains(a.getUsuarioId())) {
                itens.add(proximo(a, null));
            } else if (regra.isAtiva() || situacao != null) {
                itens.add(proximo(a, primeiro));
            } else {
                fora.merge(NaoRecebe.JA_ENTROU, 1, Integer::sum);
            }
        }
    }

    private void perguntaSemanal(RegraDeAutomacao regra, List<Aluno> publico, LocalDate primeiro, List<Proximo> itens) {
        LocalDate dia = primeiro.with(TemporalAdjusters.nextOrSame(DayOfWeek.of(regra.getDiaDaSemana())));
        String semana = dia.get(IsoFields.WEEK_BASED_YEAR) + "-S" + dia.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
        Map<String, Situacao> ja = gerados(regra, Set.of(semana));
        publico.forEach(a -> itens.add(proximo(a, jaSaiu(regra, ja.get(chave(a, semana))) ? dia.plusWeeks(1) : dia)));
    }

    private void aniversario(RegraDeAutomacao regra, List<Aluno> publico, LocalDate primeiro, List<Proximo> itens,
                             Map<NaoRecebe, Integer> fora) {
        Function<Aluno, LocalDate> proximoAniversario = a -> primeiro.plusDays(
                AniversariantesService.diasAte(MonthDay.from(a.getDataNascimento()), primeiro));
        Map<String, Situacao> ja = gerados(regra, Set.of(String.valueOf(primeiro.getYear())));
        for (Aluno a : publico) {
            if (a.getDataNascimento() == null) {
                fora.merge(NaoRecebe.SEM_NASCIMENTO, 1, Integer::sum);
                continue;
            }
            LocalDate dia = proximoAniversario.apply(a);
            if (jaSaiu(regra, ja.get(chave(a, String.valueOf(dia.getYear()))))) {
                LocalDate depois = dia.plusDays(1);
                dia = depois.plusDays(AniversariantesService.diasAte(MonthDay.from(a.getDataNascimento()), depois));
            }
            itens.add(proximo(a, dia));
        }
    }

    private Map<String, Situacao> gerados(RegraDeAutomacao regra, Collection<String> ocorrencias) {
        return ocorrencias.isEmpty() ? Map.of() : entregas.findByRegraIdAndOcorrenciaIn(regra.getId(), ocorrencias).stream()
                .collect(Collectors.toMap(e -> e.getAlunoId() + "|" + e.getOcorrencia(), EntregaDeAutomacao::getSituacao));
    }

    /** Já há entrega que a rotina não refaz. Em revisão, a cancelada volta, e a ignorada é esquecida ao ligar. */
    private static boolean jaSaiu(RegraDeAutomacao regra, Situacao situacao) {
        if (situacao == null) {
            return false;
        }
        boolean volta = regra.getModo() == RegraDeAutomacao.Modo.REVISAR && (situacao == Situacao.CANCELADA
                || (situacao == Situacao.IGNORADA && regra.getEvento() == Evento.SEM_TREINO && !regra.isAtiva()));
        return !volta;
    }

    private static String chave(Aluno a, String ocorrencia) {
        return a.getId() + "|" + ocorrencia;
    }

    private static Proximo proximo(Aluno a, LocalDate quando) {
        return new Proximo(a.getId(), a.getNome(), quando);
    }
}
