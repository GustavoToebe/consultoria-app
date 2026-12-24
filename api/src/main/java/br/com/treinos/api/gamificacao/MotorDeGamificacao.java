package br.com.treinos.api.gamificacao;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.gamificacao.regras.Calculo;
import br.com.treinos.api.gamificacao.regras.Calculo.Lancamento;
import br.com.treinos.api.gamificacao.regras.Calculo.Resultado;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.Patente;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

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

    private final AlunoRepository alunos;
    private final ConsultoriaRepository consultorias;
    private final LeitorDeFatos leitor;
    private final GamificacaoAlunoRepository estados;
    private final ConquistaAlunoRepository conquistas;
    private final XpLancamentoRepository extrato;
    private final PushService push;

    MotorDeGamificacao(AlunoRepository alunos, ConsultoriaRepository consultorias, LeitorDeFatos leitor,
                       GamificacaoAlunoRepository estados, ConquistaAlunoRepository conquistas, XpLancamentoRepository extrato,
                       PushService push) {
        this.alunos = alunos;
        this.consultorias = consultorias;
        this.leitor = leitor;
        this.estados = estados;
        this.conquistas = conquistas;
        this.extrato = extrato;
        this.push = push;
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
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Resultado resultado = Calculo.calcular(leitor.ler(aluno), hoje);

        Map<Emblema, LocalDate> tidos = new HashMap<>();
        List<ConquistaAluno> gravadas = conquistas.findByAlunoIdOrderByConquistadaEmDesc(alunoId);
        gravadas.forEach(c -> Emblema.de(c.getTipo()).ifPresent(e -> tidos.put(e, LeitorDeFatos.dia(c.getConquistadaEm()))));
        // Carga inicial: o retroativo entra já visto, sem aviso nem animação; só o que o registro de hoje rendeu comemora.
        LocalDate desde = cargaInicial ? hoje : hoje.minusDays(DIAS_AINDA_NOVOS);
        List<Emblema> novos = new ArrayList<>();
        boolean silenciados = false;
        // O que se ganha no mesmo cálculo tem o mesmo instante: a ordem entre eles não sai do relógio.
        Instant agora = Instant.now();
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
        if (estado.getPatenteVistaXp() == null) {
            estado.verPatente(estado.getXpTotal());
        }
        long antes = Math.max(estado.getPatenteVistaXp(), estado.getXpTotal());
        long xp = gravarExtrato(alunoId, resultado, tidos);
        estado.atualizar(xp, resultado.sequencia());
        // Carga inicial é silenciosa; desligada, não se acumula comemoração para quando religar.
        if (cargaInicial || !ativa) {
            estado.verPatente(xp);
        }

        if (modo != Modo.EVENTO || !estado.isAvisarEmblemas()) {
            return;
        }
        // Só patente nova (nunca divisão) e um aviso só: ele substitui o dos emblemas do mesmo cálculo.
        Patente patente = Patente.de(xp).patente();
        boolean avisouPatente = ativa && !cargaInicial && patente.compareTo(Patente.de(antes).patente()) > 0
                && push.enfileirarPatente(consultoriaId, alunoId, patente.chegada(), "patente:" + patente.name());
        if (!avisouPatente && !novos.isEmpty()) {
            long anteriores = gravadas.stream().filter(c -> c.getVistoEm() == null && Emblema.de(c.getTipo()).isPresent()).count();
            push.enfileirarEmblemas(consultoriaId, alunoId, novos.size(), (int) anteriores + novos.size(),
                    "emblemas:" + novos.getFirst().name());
        }
    }

    private long gravarExtrato(UUID alunoId, Resultado resultado, Map<Emblema, LocalDate> tidos) {
        Map<String, Lancamento> devidos = new HashMap<>();
        resultado.lancamentos().forEach(l -> devidos.put(l.chave(), l));
        tidos.forEach((emblema, dia) -> {
            if (emblema.xp() > 0) {
                Lancamento l = Calculo.lancamentoDo(emblema, dia);
                devidos.put(l.chave(), l);
            }
        });
        long total = devidos.values().stream().mapToLong(Lancamento::pontos).sum();
        List<XpLancamento> sobrando = new ArrayList<>();
        for (XpLancamento gravado : extrato.findByAlunoId(alunoId)) {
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
