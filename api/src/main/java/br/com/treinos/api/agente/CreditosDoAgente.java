package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.web.Fuso;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;

/**
 * Contabilidade local de Créditos de IA. A mensagem RESERVA 1 crédito antes de chamar o provedor (transação curta, linha travada
 * com {@code FOR UPDATE}: duas chamadas simultâneas com 1 crédito sobrando deixam passar uma só, a outra leva 409
 * {@code CREDITOS_IA_ESGOTADOS}) e, depois, acerta o custo real ou devolve a reserva se o provedor falhou. Desconta primeiro da
 * franquia do ciclo e só depois do saldo avulso. Nenhuma transação fica aberta durante a chamada HTTP.
 */
@Service
public class CreditosDoAgente {

    /** O que a reserva tirou de cada lado, para acertar ou devolver exatamente. */
    public record Reserva(long deMensal, long deAvulso, LocalDate cicloInicio) {
    }

    public record Saldo(long franquiaMensal, long usadosNoCiclo, long disponivelMensal, long saldoAvulso,
                        long disponivelTotal, int percentualDisponivel, LocalDate renovaEm) {
    }

    private final AgenteSaldoRepository saldos;
    private final AgenteProperties propriedades;
    private final Clock relogio;

    @Autowired
    public CreditosDoAgente(AgenteSaldoRepository saldos, AgenteProperties propriedades) {
        this(saldos, propriedades, Clock.systemUTC());
    }

    /** Relógio injetado só para o teste da virada do mês. */
    CreditosDoAgente(AgenteSaldoRepository saldos, AgenteProperties propriedades, Clock relogio) {
        this.saldos = saldos;
        this.propriedades = propriedades;
        this.relogio = relogio;
    }

    /**
     * Cria a linha da consultoria se ainda não existe. Numa transação própria: a corrida entre duas primeiras mensagens faz a
     * segunda falhar na UNIQUE, e quem chama ({@code AgenteService}) ignora a falha, porque a linha da outra já vale.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void garantirLinha() {
        if (saldos.daConsultoria().isPresent()) {
            return;
        }
        LocalDate hoje = hoje();
        saldos.saveAndFlush(new AgenteSaldo(inicioDoCiclo(hoje), fimDoCiclo(hoje), Instant.now()));
    }

    @Transactional
    public Reserva reservar() {
        AgenteSaldo s = saldos.daConsultoriaTravada().orElseThrow(() -> new IllegalStateException("Saldo do assistente ausente."));
        virarCicloSeVenceu(s);
        long mensal = Math.max(0, propriedades.getFranquiaMensalPadrao() - s.getUsadosNoCiclo());
        Instant agora = Instant.now();
        if (mensal > 0) {
            s.usarDoMes(1, agora);
            return new Reserva(1, 0, s.getCicloInicio());
        }
        if (s.getSaldoAvulso() > 0) {
            s.usarDoAvulso(1, agora);
            return new Reserva(0, 1, s.getCicloInicio());
        }
        throw new ConflictException("Seus créditos de IA acabaram.", "CREDITOS_IA_ESGOTADOS");
    }

    /**
     * Acerta o custo real: além da reserva de 1 crédito, cobra o excedente da franquia e depois do saldo avulso, sem passar do que há
     * (a mensagem já foi atendida: o saldo não fica negativo). Se o ciclo virou depois da reserva, o excedente não é cobrado: nem do
     * mês novo nem do saldo avulso comprado. Devolve quantos créditos a mensagem custou ao todo.
     */
    @Transactional
    public long liquidar(Reserva reserva, long creditosTotais) {
        AgenteSaldo s = saldos.daConsultoriaTravada().orElseThrow(() -> new IllegalStateException("Saldo do assistente ausente."));
        if (!s.getCicloInicio().equals(reserva.cicloInicio())) {
            return 1;
        }
        long extra = Math.max(0, creditosTotais - 1);
        long cobrado = 1;
        Instant agora = Instant.now();
        if (extra > 0) {
            long mensal = Math.min(extra, Math.max(0, propriedades.getFranquiaMensalPadrao() - s.getUsadosNoCiclo()));
            if (mensal > 0) {
                s.usarDoMes(mensal, agora);
                cobrado += mensal;
                extra -= mensal;
            }
        }
        long avulso = Math.min(extra, s.getSaldoAvulso());
        if (avulso > 0) {
            s.usarDoAvulso(avulso, agora);
            cobrado += avulso;
        }
        return cobrado;
    }

    /** O provedor falhou: a mensagem não custa nada, a reserva volta ao lado de onde saiu. */
    @Transactional
    public void devolver(Reserva reserva) {
        AgenteSaldo s = saldos.daConsultoriaTravada().orElseThrow(() -> new IllegalStateException("Saldo do assistente ausente."));
        Instant agora = Instant.now();
        if (reserva.deMensal() > 0 && s.getCicloInicio().equals(reserva.cicloInicio())) {
            s.devolverAoMes(reserva.deMensal(), agora);
        }
        if (reserva.deAvulso() > 0) {
            s.devolverAoAvulso(reserva.deAvulso(), agora);
        }
    }

    @Transactional(readOnly = true)
    public Saldo saldo() {
        var linha = saldos.daConsultoria();
        long franquia = propriedades.getFranquiaMensalPadrao();
        LocalDate hoje = hoje();
        boolean venceu = linha.isEmpty() || hoje.isAfter(linha.get().getCicloFim());
        long usados = venceu ? 0 : linha.get().getUsadosNoCiclo();
        long avulso = linha.map(AgenteSaldo::getSaldoAvulso).orElse(0L);
        long mensal = Math.max(0, franquia - usados);
        long total = mensal + avulso;
        long base = franquia + avulso;
        int percentual = base <= 0 ? 0 : (int) Math.min(100, Math.round(100.0 * total / base));
        LocalDate renova = (venceu ? fimDoCiclo(hoje) : linha.get().getCicloFim()).plusDays(1);
        return new Saldo(franquia, usados, mensal, avulso, total, percentual, renova);
    }

    private void virarCicloSeVenceu(AgenteSaldo s) {
        LocalDate hoje = hoje();
        if (hoje.isAfter(s.getCicloFim())) {
            s.novoCiclo(inicioDoCiclo(hoje), fimDoCiclo(hoje), Instant.now());
        }
    }

    // Ciclo = mês civil de Brasília (decisão do Gustavo, 21/12): vira à 00:00 do dia 1, sem acompanhar o vencimento da assinatura.
    static LocalDate inicioDoCiclo(LocalDate dia) {
        return YearMonth.from(dia).atDay(1);
    }

    static LocalDate fimDoCiclo(LocalDate dia) {
        return YearMonth.from(dia).atEndOfMonth();
    }

    private LocalDate hoje() {
        return LocalDate.now(relogio.withZone(Fuso.BRASILIA));
    }
}
