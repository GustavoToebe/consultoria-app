package br.com.treinos.api.inscricoes;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.inscricoes.Crm.MotivoEncerramento;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import br.com.treinos.api.inscricoes.InscricaoDtos.Contatos;
import br.com.treinos.api.inscricoes.InscricaoDtos.ConversaoPorOpcao;
import br.com.treinos.api.inscricoes.InscricaoDtos.ConversaoPorResposta;
import br.com.treinos.api.inscricoes.InscricaoDtos.RespostaDestaque;
import br.com.treinos.api.inscricoes.InscricaoDtos.Funil;
import br.com.treinos.api.inscricoes.InscricaoDtos.Indicadores;
import br.com.treinos.api.inscricoes.InscricaoDtos.MedianaEMedia;
import br.com.treinos.api.inscricoes.InscricaoDtos.PorMotivo;
import br.com.treinos.api.inscricoes.InscricaoDtos.PorOrigem;
import br.com.treinos.api.inscricoes.InscricaoDtos.PorResponsavel;
import br.com.treinos.api.inscricoes.InscricaoDtos.Propostas;
import br.com.treinos.api.web.Fuso;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Indicadores comerciais do período (dias de Brasília, até 366), contagens, tempos e valores propostos, em JPQL (sem SQL
 * nativo), da consultoria da sessão. Definições (também no cartão "Como contamos" do app):
 * <ul>
 *   <li>entradas = inscrições criadas no período; pessoas = WhatsApps diferentes entre elas;</li>
 *   <li>aceites = inscrições aceitas no período (de qualquer entrada); aceites das entradas e conversão = das entradas do
 *       período, quantas já viraram aluno (conversão nula sem entradas);</li>
 *   <li>recusadas, desistências e motivos = encerramentos do período (eventos; uma inscrição reaberta e encerrada de novo
 *       conta duas vezes); reaberturas à parte;</li>
 *   <li>dias até o aceite = da entrada ao aceite, dos aceites do período (mediana e média; nulos sem aceite);</li>
 *   <li>horas até o 1º contato = da entrada ao primeiro registro (mensagem preparada ou "Nova" para atendimento) no
 *       primeiro ciclo, das entradas do período (nulas sem registro);</li>
 *   <li>funil, origem do cadastro e responsável = as entradas do período como estão hoje;</li>
 *   <li>propostas = valor proposto das abertas hoje (qualquer entrada) e das aceitas no período (nulo sem base).</li>
 * </ul>
 * Recusadas e desistentes paradas há mais de 180 dias saem pela retenção, e com elas os eventos: períodos antigos ficam
 * com menos encerramentos do que houve.
 */
@Service
public class IndicadoresDeInscricoes {

    static final int DIAS_MAXIMOS = 366;
    /** Teto de linhas lidas para cada mediana (o período tem no máximo um ano). */
    static final int LINHAS_PARA_MEDIANA = 5000;
    private static final List<SituacaoInscricao> ABERTAS = List.of(SituacaoInscricao.NOVA, SituacaoInscricao.EM_CONTATO,
            SituacaoInscricao.EM_NEGOCIACAO);

    private final InscricaoRepository inscricoes;
    private final InscricaoEventoRepository eventos;
    private final ResponsaveisDaInscricao responsaveis;
    private final InscricaoContatoRepository contatos;
    private final DestaquesDaInscricao destaques;

    IndicadoresDeInscricoes(InscricaoRepository inscricoes, InscricaoEventoRepository eventos,
                            ResponsaveisDaInscricao responsaveis, InscricaoContatoRepository contatos,
                            DestaquesDaInscricao destaques) {
        this.contatos = contatos;
        this.destaques = destaques;
        this.inscricoes = inscricoes;
        this.eventos = eventos;
        this.responsaveis = responsaveis;
    }

    @Transactional(readOnly = true)
    public Indicadores calcular(LocalDate de, LocalDate ate) {
        LocalDate fimDia = ate == null ? LocalDate.now(Fuso.BRASILIA) : ate;
        LocalDate inicioDia = de == null ? fimDia.minusDays(29) : de;
        br.com.treinos.api.web.FiltrosDeLista.exigirPeriodoNaFaixa(de, ate, 0, "PERIODO_INVALIDO");
        if (inicioDia.isAfter(fimDia) || ChronoUnit.DAYS.between(inicioDia, fimDia) >= DIAS_MAXIMOS) {
            throw new BadRequestException("Escolha um período de até " + DIAS_MAXIMOS + " dias, com o início antes do fim.",
                    "PERIODO_INVALIDO");
        }
        Instant inicio = inicioDia.atStartOfDay(Fuso.BRASILIA).toInstant();
        Instant fim = fimDia.plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant();

        long entradas = inscricoes.entradas(inicio, fim);
        long pessoas = inscricoes.pessoas(inicio, fim);
        long aceitesDasEntradas = inscricoes.aceitesDasEntradas(inicio, fim);
        long aceites = inscricoes.contarAceites(inicio, fim);
        long aguardandoPagamento = inscricoes.aguardandoPagamento(inicio, fim);
        long pagaram = inscricoes.pagaram(inicio, fim);
        long cortesias = inscricoes.cortesias(inicio, fim);

        long recusadas = 0;
        long desistencias = 0;
        Map<MotivoEncerramento, Long> porMotivo = new EnumMap<>(MotivoEncerramento.class);
        long semMotivo = 0;
        for (var linha : eventos.contarNoPeriodo(TipoEvento.ENCERRADA, inicio, fim)) {
            if (SituacaoInscricao.RECUSADA.name().equals(linha.para())) recusadas += linha.quantidade();
            if (SituacaoInscricao.DESISTIU.name().equals(linha.para())) desistencias += linha.quantidade();
            if (linha.motivo() == null) semMotivo += linha.quantidade();
            else porMotivo.merge(MotivoEncerramento.valueOf(linha.motivo()), linha.quantidade(), Long::sum);
        }
        long reaberturas = eventos.contarNoPeriodo(TipoEvento.REABERTA, inicio, fim).stream()
                .mapToLong(InscricaoEventoRepository.PorChave::quantidade).sum();

        List<PorMotivo> motivos = new ArrayList<>();
        porMotivo.forEach((m, q) -> motivos.add(new PorMotivo(m, q)));
        if (semMotivo > 0) motivos.add(new PorMotivo(null, semMotivo));
        motivos.sort(Comparator.comparingLong(PorMotivo::quantidade).reversed());

        Map<Crm.Origem, long[]> porOrigem = new HashMap<>();
        for (var linha : inscricoes.porOrigem(inicio, fim)) {
            porOrigem.merge(linha.origem(), new long[] {linha.entradas(), linha.aceites()},
                    (a, b) -> new long[] {a[0] + b[0], a[1] + b[1]});
        }
        List<PorOrigem> origens = new ArrayList<>();
        porOrigem.forEach((o, v) -> origens.add(new PorOrigem(o, v[0], v[1])));
        origens.sort(Comparator.comparingLong(PorOrigem::entradas).reversed());

        Double conversao = entradas == 0 ? null : (double) aceitesDasEntradas / entradas;
        return new Indicadores(inicioDia, fimDia, entradas, pessoas, aceites, recusadas, desistencias, reaberturas,
                aceitesDasEntradas, conversao, diasAteAceite(inicio, fim), motivos, origens,
                aguardandoPagamento, pagaram, cortesias, horasAtePrimeiroContato(inicio, fim), funil(inicio, fim),
                inscricoes.porOrigemCadastro(inicio, fim), porResponsavel(inicio, fim), propostas(inicio, fim),
                contatos(inicio, fim), porResposta(inicio, fim));
    }

    private Contatos contatos(Instant inicio, Instant fim) {
        long registrados = contatos.registrados(inicio, fim);
        long respondidos = contatos.comResultado(inicio, fim, Crm.ResultadoDoContato.RESPONDEU);
        return new Contatos(registrados, respondidos, registrados == 0 ? null : (double) respondidos / registrados);
    }

    /**
     * Entradas do período por resposta de cada pergunta em destaque, e quantas viraram aluno. Com a trava "só os próprios
     * alunos", a aceita de outro responsável fica de fora (como na fila); sem {@code ALUNO_SENSIVEL_LER}, nada.
     * shortcut: lê as entradas do período inteiras; contar por consulta se passar de alguns milhares.
     */
    private List<ConversaoPorResposta> porResposta(Instant inicio, Instant fim) {
        if (destaques.escolhidas().isEmpty() || !AcessoAtual.pode("ALUNO_SENSIVEL_LER")) return List.of();
        List<Inscricao> entradas = inscricoes.findAll(FilaDeInscricoesService.aceitasDoEscopo().and((root, consulta, cb) ->
                cb.and(cb.greaterThanOrEqualTo(root.<Instant>get("criadaEm"), inicio), cb.lessThan(root.<Instant>get("criadaEm"), fim))));
        var respostas = destaques.de(entradas.stream().map(ProfissaoDaInscricao.Linha::de).toList());
        return destaques.ler().escolhidas().stream().map(p -> {
            Map<String, long[]> porValor = new LinkedHashMap<>();
            p.opcoes().forEach(o -> porValor.put(o.valor(), new long[2]));
            porValor.put(DestaquesDaInscricao.SEM_RESPOSTA, new long[2]);
            for (Inscricao i : entradas) {
                String valor = respostas.getOrDefault(i.getId(), List.of()).stream()
                        .filter(r -> r.perguntaId().equals(p.perguntaId())).map(RespostaDestaque::valor).findFirst()
                        .orElse(DestaquesDaInscricao.SEM_RESPOSTA);
                long[] total = porValor.computeIfAbsent(valor, v -> new long[2]);
                total[0]++;
                if (i.getAceitaEm() != null) total[1]++;
            }
            Map<String, String> rotulos = new HashMap<>();
            p.opcoes().forEach(o -> rotulos.put(o.valor(), o.rotulo()));
            rotulos.put(DestaquesDaInscricao.SEM_RESPOSTA, "Não respondeu");
            return new ConversaoPorResposta(p.perguntaId(), p.rotulo(), porValor.entrySet().stream()
                    .map(e -> new ConversaoPorOpcao(e.getKey(), rotulos.get(e.getKey()), e.getValue()[0], e.getValue()[1],
                            e.getValue()[0] == 0 ? null : (double) e.getValue()[1] / e.getValue()[0])).toList());
        }).toList();
    }

    private MedianaEMedia diasAteAceite(Instant inicio, Instant fim) {
        return medianaEMedia(inscricoes.aceites(inicio, fim, PageRequest.of(0, LINHAS_PARA_MEDIANA)).stream()
                .map(a -> Duration.between(a.criadaEm(), a.aceitaEm()).toMinutes() / (60.0 * 24))
                .sorted().toList());
    }

    private MedianaEMedia horasAtePrimeiroContato(Instant inicio, Instant fim) {
        return medianaEMedia(eventos.primeirosContatos(inicio, fim, TipoEvento.MENSAGEM_PREPARADA, TipoEvento.ETAPA,
                        PageRequest.of(0, LINHAS_PARA_MEDIANA)).stream()
                .map(c -> Duration.between(c.criadaEm(), c.contatoEm()).toMinutes() / 60.0)
                .sorted().toList());
    }

    private Funil funil(Instant inicio, Instant fim) {
        Map<SituacaoInscricao, Long> porSituacao = new EnumMap<>(SituacaoInscricao.class);
        inscricoes.porSituacao(inicio, fim).forEach(l -> porSituacao.put(l.situacao(), l.quantidade()));
        return new Funil(porSituacao.getOrDefault(SituacaoInscricao.NOVA, 0L),
                porSituacao.getOrDefault(SituacaoInscricao.EM_CONTATO, 0L),
                porSituacao.getOrDefault(SituacaoInscricao.EM_NEGOCIACAO, 0L),
                porSituacao.getOrDefault(SituacaoInscricao.ACEITA, 0L),
                porSituacao.getOrDefault(SituacaoInscricao.RECUSADA, 0L),
                porSituacao.getOrDefault(SituacaoInscricao.DESISTIU, 0L));
    }

    private List<PorResponsavel> porResponsavel(Instant inicio, Instant fim) {
        var linhas = inscricoes.porResponsavel(inicio, fim);
        Map<UUID, String> nomes = responsaveis.nomes(linhas.stream()
                .map(InscricaoRepository.PorResponsavel::responsavelId).toList());
        return linhas.stream()
                .map(l -> new PorResponsavel(l.responsavelId(), l.responsavelId() == null ? null : nomes.get(l.responsavelId()),
                        l.entradas(), l.aceites(), (double) l.aceites() / l.entradas()))
                .sorted(Comparator.comparingLong(PorResponsavel::entradas).reversed()
                        .thenComparing(PorResponsavel::responsavelNome, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    private Propostas propostas(Instant inicio, Instant fim) {
        var abertas = inscricoes.propostasNasSituacoes(ABERTAS);
        var aceitas = inscricoes.propostasAceitas(inicio, fim);
        return new Propostas(abertas.centavos(), abertas.quantidade(), aceitas.centavos(), aceitas.quantidade());
    }

    private static MedianaEMedia medianaEMedia(List<Double> ordenados) {
        if (ordenados.isEmpty()) return new MedianaEMedia(null, null);
        int n = ordenados.size();
        double mediana = n % 2 == 1 ? ordenados.get(n / 2) : (ordenados.get(n / 2 - 1) + ordenados.get(n / 2)) / 2;
        double media = ordenados.stream().mapToDouble(Double::doubleValue).sum() / n;
        return new MedianaEMedia(arredondar(mediana), arredondar(media));
    }

    private static double arredondar(double valor) {
        return Math.round(valor * 10) / 10.0;
    }
}
