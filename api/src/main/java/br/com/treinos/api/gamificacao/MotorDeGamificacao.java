package br.com.treinos.api.gamificacao;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.gamificacao.regras.Calculo;
import br.com.treinos.api.gamificacao.regras.Calculo.Fatos;
import br.com.treinos.api.gamificacao.regras.Calculo.Lancamento;
import br.com.treinos.api.gamificacao.regras.Calculo.Resultado;
import br.com.treinos.api.gamificacao.regras.Calculo.Treino;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.Patente;
import br.com.treinos.api.gamificacao.regras.Temporada;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Calcula o que o aluno deveria ter e grava só a diferença, com a linha do aluno travada (duas sincronizações juntas entram em
 * fila e a segunda não acha nada a fazer). Serve para treino novo, reaberto, registro atrasado e carga inicial. Emblema ganho não
 * sai; o XP de treino, semana e recorde acompanha o que está registrado.
 */
@Service
public class MotorDeGamificacao {

    /** Depois de um registro do aluno (avisa) ou numa conferência sem registro, como a rotina diária (não avisa). */
    public enum Modo { EVENTO, REPARO }

    /** Emblema de um dia mais antigo que isto entra já visto (registro muito atrasado não vira comemoração). */
    private static final int DIAS_AINDA_NOVOS = 7;
    private static final int DIAS_DO_AVISO_DE_FIM = 7;
    /** Publicação atrasada não avisa resultado velho. */
    private static final Duration AVISO_DE_RESULTADO_VALE = Duration.ofDays(14);

    private final AlunoRepository alunos;
    private final ConsultoriaRepository consultorias;
    private final LeitorDeFatos leitor;
    private final GamificacaoAlunoRepository estados;
    private final ConquistaAlunoRepository conquistas;
    private final XpLancamentoRepository extrato;
    private final PushService push;
    private final TemporadaAlunoRepository temporadas;
    private final RelogioDaGamificacao relogio;

    MotorDeGamificacao(AlunoRepository alunos, ConsultoriaRepository consultorias, LeitorDeFatos leitor,
                       GamificacaoAlunoRepository estados, ConquistaAlunoRepository conquistas, XpLancamentoRepository extrato,
                       PushService push, TemporadaAlunoRepository temporadas, RelogioDaGamificacao relogio) {
        this.alunos = alunos;
        this.consultorias = consultorias;
        this.leitor = leitor;
        this.estados = estados;
        this.conquistas = conquistas;
        this.extrato = extrato;
        this.push = push;
        this.temporadas = temporadas;
        this.relogio = relogio;
    }

    @Transactional
    public void reconciliar(UUID alunoId, Modo modo) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).filter(a -> !a.isAnonimizado()).orElse(null);
        if (aluno == null) {
            return;
        }
        UUID consultoriaId = TenantContext.get();
        boolean ativa = consultorias.findById(consultoriaId).orElseThrow().isGamificacaoAtiva();
        GamificacaoAluno estado = estados.findById(alunoId).orElse(null);
        boolean cargaInicial = estado == null;
        if (cargaInicial) {
            estado = estados.save(new GamificacaoAluno(alunoId));
        }
        // O que se ganha no mesmo cálculo tem o mesmo instante: a ordem entre eles não sai do relógio.
        Instant agora = relogio.agora();
        LocalDate hoje = LeitorDeFatos.dia(agora);
        Temporada atual = relogio.atual(agora);
        Fatos fatos = leitor.ler(aluno, hoje);
        Resultado resultado = Calculo.calcular(fatos, hoje);

        Map<Emblema, LocalDate> tidos = new HashMap<>();
        List<ConquistaAluno> gravadas = conquistas.findByAlunoIdOrderByConquistadaEmDesc(alunoId);
        gravadas.forEach(c -> Emblema.de(c.getTipo()).ifPresent(e -> tidos.put(e, LeitorDeFatos.dia(c.getConquistadaEm()))));
        // Carga inicial: o retroativo entra já visto, sem aviso nem animação; só o que o registro de hoje rendeu comemora.
        LocalDate desde = cargaInicial ? hoje : hoje.minusDays(DIAS_AINDA_NOVOS);
        List<Emblema> novos = new ArrayList<>();
        boolean silenciados = false;
        for (Emblema e : Emblema.values()) {
            LocalDate dia = tidos.containsKey(e) ? null : resultado.ganhoEm(e);
            if (dia == null) {
                continue;
            }
            boolean comemora = ativa && !dia.isBefore(desde) && (!cargaInicial || modo == Modo.EVENTO);
            Instant quando = dia.isBefore(hoje) ? dia.atTime(LocalTime.NOON).atZone(Fuso.BRASILIA).toInstant() : agora;
            conquistas.save(new ConquistaAluno(alunoId, e, quando, comemora ? null : agora));
            tidos.put(e, dia);
            if (comemora) {
                novos.add(e);
            } else {
                silenciados = true;
            }
        }
        if (cargaInicial && silenciados && ativa) {
            estado.marcarConquistasAtualizadas(true);
        }

        // Linha anterior à V236: a patente que o aluno já tinha conta como vista, antes de o XP mudar.
        if (atual.ehPre() && estado.getPatenteVistaXp() == null) {
            estado.verPatente(estado.getXpTotal(), atual);
        }
        long antes = Math.max(estado.vistaEm(atual), estado.xpEm(atual));
        long xp = atual.ehPre() ? gravarExtrato(alunoId, devidos(resultado, tidos), null)
                : apurarTemporadas(alunoId, fatos, devidos(resultado, tidos), estado.getTemporadaCalculadaEm(), agora);
        estado.atualizar(xp, resultado.sequencia(), atual);
        if (!atual.ehPre()) {
            estado.calculadaNaTemporada(agora);
        }
        // Carga inicial é silenciosa; desligada, não se acumula comemoração para quando religar.
        if (cargaInicial || !ativa) {
            estado.verPatente(xp, atual);
        }

        if (modo != Modo.EVENTO || !estado.isAvisarEmblemas()) {
            return;
        }
        // Só patente nova (nunca divisão) e um aviso só: ele substitui o dos emblemas do mesmo cálculo.
        Patente patente = Patente.de(xp, atual.escala()).patente();
        String chave = "patente:" + (atual.ehPre() ? "" : atual.codigo() + ":") + patente.name();
        boolean avisouPatente = ativa && !cargaInicial && patente.compareTo(Patente.de(antes, atual.escala()).patente()) > 0
                && push.enfileirarPatente(consultoriaId, alunoId, patente.chegada(), chave);
        if (!avisouPatente && !novos.isEmpty()) {
            long anteriores = gravadas.stream().filter(c -> c.getVistoEm() == null && Emblema.de(c.getTipo()).isPresent()).count();
            push.enfileirarEmblemas(consultoriaId, alunoId, novos.size(), (int) anteriores + novos.size(),
                    "emblemas:" + novos.getFirst().name());
        }
    }

    /**
     * Um aviso faltando 7 dias para a temporada (a quem treinou nela) e outro quando o resultado sai, só uma vez cada (a chave do
     * sino), com a escolha de aviso do aluno e a gamificação ligada.
     */
    @Transactional
    public void avisarTemporada(UUID alunoId) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).filter(a -> !a.isAnonimizado()).orElse(null);
        UUID consultoriaId = TenantContext.get();
        Instant agora = relogio.agora();
        LocalDate hoje = LeitorDeFatos.dia(agora);
        Temporada atual = relogio.atual(agora);
        if (aluno == null || atual.ehPre() || !consultorias.findById(consultoriaId).orElseThrow().isGamificacaoAtiva()
                || !estados.findById(alunoId).map(GamificacaoAluno::isAvisarEmblemas).orElse(false)) {
            return;
        }
        int faltam = atual.diasRestantes(hoje);
        if (faltam <= DIAS_DO_AVISO_DE_FIM && temporadas.findByAlunoIdAndTemporada(alunoId, atual.codigo()).isPresent()) {
            String quando = faltam == 0 ? "termina hoje." : "termina em " + faltam + (faltam == 1 ? " dia." : " dias.");
            push.enfileirarTemporada(consultoriaId, alunoId, "A " + atual.nome() + " " + quando,
                    "temporada:" + atual.codigo() + ":fim");
        }
        Temporada anterior = atual.anterior();
        if (anterior.encerrada(agora) && agora.isBefore(anterior.fechamento().plus(AVISO_DE_RESULTADO_VALE))
                && temporadas.findByAlunoIdAndTemporada(alunoId, anterior.codigo()).isPresent()) {
            push.enfileirarTemporada(consultoriaId, alunoId, "O resultado da " + anterior.nome() + " saiu.",
                    "temporada:" + anterior.codigo() + ":resultado");
        }
    }

    /** O extrato pela regra permanente (com o XP dos emblemas). */
    private static List<Lancamento> devidos(Resultado resultado, Map<Emblema, LocalDate> tidos) {
        List<Lancamento> devidos = new ArrayList<>(resultado.lancamentos());
        tidos.forEach((emblema, dia) -> {
            if (emblema.xp() > 0) {
                devidos.add(Calculo.lancamentoDo(emblema, dia));
            }
        });
        return devidos;
    }

    /**
     * Da temporada em diante o extrato segue a regra nova (emblema sem XP) e o histórico é apurado. Só mexe no que está aberto, ou
     * no que o motor nunca calculou enquanto durava (publicação atrasada conta tudo desde o início). Devolve o XP da atual.
     */
    private long apurarTemporadas(UUID alunoId, Fatos fatos, List<Lancamento> permanentes, Instant calculadaEm, Instant agora) {
        List<Lancamento> devidos = new ArrayList<>(
                permanentes.stream().filter(l -> l.data().isBefore(Temporada.INICIO)).toList());
        devidos.addAll(Calculo.daTemporada(fatos));
        List<Temporada> abertas = Temporada.ate(LeitorDeFatos.dia(agora)).stream()
                .filter(t -> !t.encerrada(agora) || calculadaEm == null
                        || (!t.ehPre() && calculadaEm.isBefore(t.inicio().atStartOfDay(Fuso.BRASILIA).toInstant())))
                .toList();
        gravarExtrato(alunoId, devidos, abertas.getFirst().inicio());
        Map<Integer, TemporadaAluno> gravadas = temporadas.findByAlunoIdOrderByTemporadaDesc(alunoId).stream()
                .collect(Collectors.toMap(TemporadaAluno::getTemporada, t -> t));
        for (Temporada t : abertas) {
            TemporadaAluno linha = gravadas.get(t.codigo());
            int dias = (int) fatos.treinos().stream().map(Treino::data).filter(t::contem).distinct().count();
            if (dias == 0) {
                if (linha != null) {
                    temporadas.delete(linha);
                }
                continue;
            }
            boolean nova = linha == null;
            if (nova) {
                linha = new TemporadaAluno(alunoId, t.codigo());
            }
            long xp = soma(devidos, t);
            linha.apurar(Patente.de(xp, t.escala()), xp,
                    (int) devidos.stream().filter(l -> "SEMANA".equals(l.origem()) && t.contem(l.data())).count(), dias,
                    (int) fatos.recordes().stream().filter(r -> t.contem(r.data())).distinct().count());
            // Só depois de preenchida: o Hibernate fotografa os campos no save.
            if (nova) {
                temporadas.save(linha);
            }
        }
        // A atual é sempre aberta e a última da lista.
        return soma(devidos, abertas.getLast());
    }

    private static long soma(List<Lancamento> lancamentos, Temporada t) {
        return lancamentos.stream().filter(l -> t.contem(l.data())).mapToLong(Lancamento::pontos).sum();
    }

    /** Grava a diferença de {@code desde} em diante (nulo = tudo) e devolve o total do que é devido ali. */
    private long gravarExtrato(UUID alunoId, List<Lancamento> lancamentos, LocalDate desde) {
        Map<String, Lancamento> devidos = new HashMap<>();
        lancamentos.stream().filter(l -> desde == null || !l.data().isBefore(desde)).forEach(l -> devidos.put(l.chave(), l));
        long total = devidos.values().stream().mapToLong(Lancamento::pontos).sum();
        List<XpLancamento> sobrando = new ArrayList<>();
        for (XpLancamento gravado : extrato.findByAlunoId(alunoId)) {
            if (desde != null && gravado.getData().isBefore(desde)) {
                continue;
            }
            Lancamento devido = devidos.remove(gravado.getChave());
            if (devido == null) {
                sobrando.add(gravado);
            } else {
                gravado.corrigir(devido);
            }
        }
        extrato.deleteAll(sobrando);
        devidos.values().forEach(l -> extrato.save(new XpLancamento(alunoId, l)));
        return total;
    }
}
