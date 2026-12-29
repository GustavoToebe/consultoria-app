package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.conta.PlanoDaConsultoria;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;

/**
 * Contabilidade local de Créditos de IA. Antes de chamar o provedor RESERVA (transação curta, linha travada com {@code FOR UPDATE}):
 * a mensagem do assistente reserva o teto dela ({@link #CREDITOS_POR_MENSAGEM}, ou o que sobrar) e para ao atingi-lo, então envios
 * simultâneos nunca somam mais que o saldo; a leitura com IA reserva 1. Sem nada livre, 409 {@code CREDITOS_IA_ESGOTADOS}. Depois
 * acerta o custo real (o que sobrou da reserva volta) ou devolve tudo se o provedor falhou. Desconta primeiro da franquia do ciclo
 * e só depois do saldo avulso. Nenhuma transação fica aberta durante a chamada HTTP.
 */
@Service
public class CreditosDoAgente {

    /**
     * Teto de uma mensagem do assistente.
     * shortcut: valor fixo; vira configuração quando o preço do crédito for decidido. A reserva do turno fica na linha da
     * resposta ({@code AgenteMensagem}) e a da leitura com IA em {@code AgenteReservaDeLeitura}: as duas voltam se o processo
     * morrer no meio.
     */
    public static final long CREDITOS_POR_MENSAGEM = 300;
    /** shortcut: contado em memória, vale por instância da API (hoje é uma); com duas, contar no banco. */
    public static final int TURNOS_SIMULTANEOS_POR_CONSULTORIA = 5;

    /** Leitura com IA sem acerto há mais que isto é dada por morta. Acertada depois, cobra o custo sem devolver de novo. */
    static final Duration VALIDADE_DA_LEITURA = Duration.ofHours(1);

    /**
     * O que a reserva tirou de cada lado, para acertar ou devolver exatamente. {@code leitura}: o registro dela, só na leitura com
     * IA (a do turno fica na linha da resposta).
     */
    public record Reserva(long deMensal, long deAvulso, LocalDate cicloInicio, UUID leitura) {
        public Reserva(long deMensal, long deAvulso, LocalDate cicloInicio) {
            this(deMensal, deAvulso, cicloInicio, null);
        }

        public long total() {
            return deMensal + deAvulso;
        }
    }

    /** Lugar de um turno em andamento; fechar libera. */
    public interface Vaga extends AutoCloseable {
        @Override
        void close();
    }

    public record Saldo(long franquiaMensal, long usadosNoCiclo, long disponivelMensal, long saldoAvulso,
                        long disponivelTotal, int percentualDisponivel, LocalDate renovaEm) {
    }

    private final AgenteSaldoRepository saldos;
    private final AgenteReservaDeLeituraRepository leituras;
    private final AgenteProperties propriedades;
    private final PlanoDaConsultoria plano;
    private final Clock relogio;
    private final Map<UUID, Semaphore> turnos = new ConcurrentHashMap<>();

    @Autowired
    public CreditosDoAgente(AgenteSaldoRepository saldos, AgenteReservaDeLeituraRepository leituras, AgenteProperties propriedades,
                            PlanoDaConsultoria plano) {
        this(saldos, leituras, propriedades, plano, Clock.systemUTC());
    }

    /** Relógio injetado só para o teste da virada do mês. */
    CreditosDoAgente(AgenteSaldoRepository saldos, AgenteReservaDeLeituraRepository leituras, AgenteProperties propriedades,
                     PlanoDaConsultoria plano, Clock relogio) {
        this.saldos = saldos;
        this.leituras = leituras;
        this.propriedades = propriedades;
        this.plano = plano;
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

    /** @throws ConflictException 409 {@code AGENTE_EM_ANDAMENTO} com a consultoria no teto de turnos simultâneos */
    public Vaga ocuparTurno() {
        Semaphore vagas = turnos.computeIfAbsent(TenantContext.get(), c -> new Semaphore(TURNOS_SIMULTANEOS_POR_CONSULTORIA));
        if (!vagas.tryAcquire()) {
            throw new ConflictException("O assistente já está respondendo várias pessoas da consultoria. Tente de novo em instantes.",
                    "AGENTE_EM_ANDAMENTO");
        }
        return vagas::release;
    }

    /** 1 crédito: a leitura com IA (importação, editores e laudo). A reserva fica gravada até o acerto. */
    @Transactional
    public Reserva reservar() {
        return reservar(1);
    }

    /** Até {@code teto} créditos, ou o que sobrar: leitura maior (fontes do Over) e texto de post. Guardada como a da leitura, volta se o processo morrer. */
    @Transactional
    public Reserva reservar(long teto) {
        devolverLeiturasVencidas();
        Reserva r = reservarAte(teto);
        var registro = leituras.save(new AgenteReservaDeLeitura(r, relogio.instant()));
        return new Reserva(r.deMensal(), r.deAvulso(), r.cicloInicio(), registro.reserva().leitura());
    }

    /**
     * Devolve a reserva de leitura que passou do prazo sem acerto (deploy no meio, falha ao gravar). Do tenant atual.
     * shortcut: só roda quando alguém da consultoria lê com IA, consulta o saldo ou envia; rotina própria se isso deixar saldo preso.
     */
    @Transactional
    public void devolverLeiturasVencidas() {
        Instant limite = relogio.instant().minus(VALIDADE_DA_LEITURA);
        if (!leituras.existsByCriadoEmBefore(limite)) return;
        travada(); // antes de ler as linhas: quem acertou enquanto se esperava já as tirou
        leituras.findByCriadoEmBefore(limite).forEach(l -> devolver(l.reserva()));
    }

    /** Devolve a reserva de uma tentativa que morreu, sem esperar o prazo. Já acertada ou devolvida: nada. */
    @Transactional
    public void devolverReserva(UUID leitura) {
        travada();
        leituras.findById(leitura).ifPresent(l -> devolver(l.reserva()));
    }

    /** O teto da mensagem do assistente, ou o que sobrar dele. */
    @Transactional
    public Reserva reservarMensagem() {
        return reservarAte(CREDITOS_POR_MENSAGEM);
    }

    /** A da leitura sai do registro no acerto; se venceu e já voltou, não há o que devolver de novo. Com o saldo travado. */
    private Reserva aindaDevida(Reserva r) {
        if (r.leitura() == null) return r;
        var registro = leituras.findById(r.leitura());
        registro.ifPresent(leituras::delete);
        return registro.isPresent() ? r : new Reserva(0, 0, r.cicloInicio());
    }

    private Reserva reservarAte(long teto) {
        AgenteSaldo s = travada();
        virarCicloSeVenceu(s);
        Reserva reserva = usar(s, teto, Instant.now());
        if (reserva.total() == 0) {
            throw new ConflictException("Seus créditos de IA acabaram.", "CREDITOS_IA_ESGOTADOS");
        }
        return reserva;
    }

    /**
     * Troca a reserva pelo custo real, na mesma trava: a reserva volta e o custo sai na ordem de sempre, sem passar do que há (a
     * mensagem já foi atendida: o saldo não fica negativo). Se o ciclo virou depois da reserva, nada além dela é cobrado (nem do mês
     * novo nem do avulso) e só volta o que sobrou do avulso. Devolve quantos créditos a mensagem custou ao todo (mínimo 1).
     */
    @Transactional
    public long liquidar(Reserva aberta, long creditosTotais) {
        AgenteSaldo s = travada();
        Reserva reserva = aindaDevida(aberta);
        Instant agora = Instant.now();
        long custo = Math.max(1, creditosTotais);
        if (!s.getCicloInicio().equals(reserva.cicloInicio())) {
            long cobrado = Math.min(custo, reserva.total());
            s.devolverAoAvulso(Math.min(reserva.total() - cobrado, reserva.deAvulso()), agora);
            return cobrado;
        }
        s.devolverAoMes(reserva.deMensal(), agora);
        s.devolverAoAvulso(reserva.deAvulso(), agora);
        return usar(s, custo, agora).total();
    }

    /** O provedor falhou: a mensagem não custa nada, a reserva volta ao lado de onde saiu. */
    @Transactional
    public void devolver(Reserva aberta) {
        AgenteSaldo s = travada();
        Reserva reserva = aindaDevida(aberta);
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
        long franquia = franquiaMensal();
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

    /**
     * O Forte não começa com menos que uma chamada dele: a reserva aceita qualquer sobra e 1 crédito compraria o modelo caro.
     * Sem saldo nenhum segue o 409 de sempre.
     *
     * @throws ConflictException 409 {@code CREDITOS_IA_INSUFICIENTES_PARA_A_FORCA}
     */
    @Transactional(readOnly = true)
    public void exigirParaAForca(ForcaDoOver forca, long minimo) {
        if (forca != ForcaDoOver.FORTE) return;
        long disponivel = saldo().disponivelTotal();
        if (disponivel > 0 && disponivel < minimo) {
            throw new ConflictException("Os créditos que restam não dão para o " + forca.rotulo() + ". Escolha Equilibrado ou Rápido.",
                    "CREDITOS_IA_INSUFICIENTES_PARA_A_FORCA");
        }
    }

    /** Trava o saldo até o fim da transação: quem lê ou muda a reserva gravada numa resposta passa por aqui antes. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void travar() {
        travada();
    }

    private AgenteSaldo travada() {
        return saldos.daConsultoriaTravada().orElseThrow(() -> new IllegalStateException("Saldo do assistente ausente."));
    }

    /** Tira até {@code creditos}, primeiro da franquia do ciclo e depois do saldo avulso. */
    private Reserva usar(AgenteSaldo s, long creditos, Instant agora) {
        long mensal = Math.min(creditos, Math.max(0, franquiaMensal() - s.getUsadosNoCiclo()));
        long avulso = Math.min(creditos - mensal, s.getSaldoAvulso());
        s.usarDoMes(mensal, agora);
        s.usarDoAvulso(avulso, agora);
        return new Reserva(mensal, avulso, s.getCicloInicio());
    }

    /** A do plano de agora, lida a cada operação: o já usado no mês continua contando quando o plano muda. */
    private long franquiaMensal() {
        return plano.direitosAplicados().map(d -> propriedades.franquiaDoPlano(d.planoCodigo(), d.situacao()))
                .orElseGet(propriedades::getFranquiaMensalPadrao);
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
