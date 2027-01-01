package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.atualizacoes.AtualizacaoItem.Tipo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.pastas.PastaDtos.ItemDeAtualizacao;
import br.com.treinos.api.pastas.PastaPlano;
import br.com.treinos.api.pastas.PastaRepository;
import br.com.treinos.api.questionarios.QuestionarioService;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import br.com.plataforma.comum.web.ApiError;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiPredicate;

/**
 * A lista de atualizações da pasta e as ocorrências dela (plano atualizacoes-recorrentes-11-12.md, 2.3). Toda ocorrência
 * é uma linha de {@code atualizacao}; o {@link #sincronizar} cria as ABERTA que faltam, move a data das que mudaram (o id
 * fica, e o rascunho do aparelho com ele) e apaga as que não existem mais. Enviada ou revisada nunca é tocada.
 */
@Service
public class AtualizacoesDaPasta {
    /** Teto de itens vivos por pasta (e na lista padrão). */
    public static final int MAXIMO_DE_ITENS = 10;

    /** {@code tipo}: FIM, SEMANAS, MENSAL ou DATA; {@code semanas} só em SEMANAS (1 a 12); {@code data} só em DATA. */
    public record ItemRequest(String tipo, Integer semanas, LocalDate data, UUID questionarioId) { }
    /** Item da lista padrão (sem data avulsa). */
    public record ItemPadrao(String tipo, Integer semanas, UUID questionarioId) { }
    public record TrocaDeQuestionario(UUID questionarioId) { }
    /** Uma ocorrência da pasta, para a linha do tempo da Folha; a fase vem de {@link RegrasAtualizacao}. */
    public record Ocorrencia(UUID id, UUID itemId, int sequencia, LocalDate data, String fase, long diasParaData,
                             long diasDeAtraso, LocalDate atrasoAte) { }

    private final AtualizacaoItemRepository itens;
    private final AtualizacaoRepository atualizacoes;
    private final PastaRepository pastas;
    private final AlunoRepository alunos;
    private final QuestionarioService questionarios;
    private final Auditoria auditoria;
    private final EntityManager entityManager;

    public AtualizacoesDaPasta(AtualizacaoItemRepository itens, AtualizacaoRepository atualizacoes, PastaRepository pastas,
                               AlunoRepository alunos, QuestionarioService questionarios, Auditoria auditoria,
                               EntityManager entityManager) {
        this.entityManager = entityManager;
        this.itens = itens;
        this.atualizacoes = atualizacoes;
        this.pastas = pastas;
        this.alunos = alunos;
        this.questionarios = questionarios;
        this.auditoria = auditoria;
    }

    // ---------------------------------------------------------------- criação de pasta e período

    /** Pasta nova do zero ou importada: recebe a lista padrão da consultoria (D13) e as ocorrências dela. */
    @Transactional
    public void receberPadrao(PastaPlano pasta) {
        Instant agora = Instant.now();
        for (AtualizacaoItem p : itens.padrao()) {
            itens.save(new AtualizacaoItem(pasta.getId(), p.getTipo(), p.getSemanas(), null, p.getQuestionarioId(), agora));
        }
        itens.flush();
        sincronizar(pasta);
    }

    /**
     * Várias pastas <b>novas e sem período</b> de uma vez (planilha completa): a lista padrão lida uma vez e os itens
     * persistidos sem flush, para saírem no lote de quem chama ({@code persist}: o id é do Java e o {@code save} faria um
     * SELECT por item). Sem {@link #sincronizar}: sem fim não há ocorrência. Pasta com período usa o de uma só.
     */
    @Transactional
    public void receberPadrao(List<PastaPlano> novas) {
        List<AtualizacaoItem> padrao = itens.padrao();
        Instant agora = Instant.now();
        for (PastaPlano pasta : novas) {
            for (AtualizacaoItem p : padrao) {
                entityManager.persist(new AtualizacaoItem(pasta.getId(), p.getTipo(), p.getSemanas(), null, p.getQuestionarioId(), agora));
            }
        }
    }

    /** Réplica e "copiar para aluno": a pasta nova leva os itens vivos da origem (D13), valendo a partir de agora. */
    @Transactional
    public void copiarItens(UUID origemId, PastaPlano nova) {
        Instant agora = Instant.now();
        for (AtualizacaoItem i : itens.vivosDaPasta(origemId)) {
            // Data avulsa fora do período novo não gera ocorrência; fica na lista como na origem. O questionário escolhido não
            // vai junto (como antes na réplica e no "copiar para aluno", que diz "sem o questionário escolhido"): vale o do aluno.
            itens.save(new AtualizacaoItem(nova.getId(), i.getTipo(), i.getSemanas(), i.getData(), null, agora));
        }
        itens.flush();
        sincronizar(nova);
    }

    /**
     * Acerta as linhas ABERTA da pasta com as ocorrências desejadas (gerador em {@link OcorrenciasDaPasta}), na transação de
     * quem chama e com a mesma trava da pasta do envio do aluno. Idempotente. Pasta arquivada não muda.
     *
     * <p>A resposta ocupa a <b>data</b> dela, não a sequência: mudado o período, a enviada ou revisada do ciclo antigo não
     * impede a ocorrência nova, que ganha outra sequência (a chave é item + sequência).
     */
    @Transactional
    public void sincronizar(PastaPlano pasta) {
        PastaPlano travada = pastas.travarParaAtualizacao(pasta.getId())
                .orElseThrow(() -> new NaoEncontradoException("Pasta não encontrada."));
        if (travada.isArquivado()) return;
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        List<Atualizacao> linhas = atualizacoes.findByPastaIdOrderByDataAtualizacaoAscIdAsc(travada.getId());
        List<Atualizacao> abertas = new ArrayList<>(linhas.stream().filter(a -> "ABERTA".equals(a.getEstado())).toList());
        List<OcorrenciasDaPasta.Ocorrencia> desejadas = new ArrayList<>(
                OcorrenciasDaPasta.gerar(travada.getInicio(), travada.getFim(), paraOGerador(itens.vivosDaPasta(travada.getId()))));
        Map<UUID, Set<Integer>> usadas = new HashMap<>();
        Set<String> respondidas = new HashSet<>();
        Set<UUID> comResposta = new HashSet<>();
        for (Atualizacao a : linhas) {
            usadas.computeIfAbsent(a.getItemId(), i -> new HashSet<>()).add(a.getSequencia());
            if ("ABERTA".equals(a.getEstado())) continue;
            respondidas.add(chave(a.getItemId(), a.getDataAtualizacao()));
            comResposta.add(a.getItemId());
        }
        // O maior número do item (gravado ou desejado): de onde sai a sequência de um ciclo novo.
        Map<UUID, Integer> maior = new HashMap<>();
        for (Atualizacao a : linhas) maior.merge(a.getItemId(), a.getSequencia(), Math::max);
        for (var o : desejadas) maior.merge(o.itemId(), o.sequencia(), Math::max);
        desejadas.removeIf(o -> respondidas.contains(chave(o.itemId(), o.data())));
        // A linha aberta fica com a desejada da mesma data; depois a da mesma sequência; por fim, a que sobrou do item.
        casar(abertas, desejadas, (a, o) -> a.getDataAtualizacao().equals(o.data()), comResposta, hoje);
        casar(abertas, desejadas, (a, o) -> a.getSequencia() == o.sequencia(), comResposta, hoje);
        casar(abertas, desejadas, (a, o) -> true, comResposta, hoje);
        // O aviso de atraso é dado do aluno: a ocorrência que saiu (item removido, período mudado) fica, respondível.
        for (Atualizacao a : abertas) if (!a.isDadoDoAluno()) atualizacoes.delete(a);
        for (var o : desejadas) {
            // Item já respondido: só de hoje em diante (mexer no período não inventa atrasada).
            if (comResposta.contains(o.itemId()) && o.data().isBefore(hoje)) continue;
            int sequencia = o.sequencia();
            if (usadas.getOrDefault(o.itemId(), Set.of()).contains(sequencia)) {
                sequencia = maior.merge(o.itemId(), 1, Integer::sum);
            }
            atualizacoes.save(new Atualizacao(travada.getAlunoId(), travada.getId(), o.itemId(), sequencia, o.data()));
        }
        atualizacoes.flush();
    }

    /**
     * Passa a linha aberta para a data da desejada do mesmo item que o critério aceitar (o id fica) e tira as duas das listas.
     * Com o item já respondido, a que ainda não venceu não vai para o passado.
     */
    private static void casar(List<Atualizacao> abertas, List<OcorrenciasDaPasta.Ocorrencia> desejadas,
                              BiPredicate<Atualizacao, OcorrenciasDaPasta.Ocorrencia> criterio, Set<UUID> comResposta, LocalDate hoje) {
        for (var linhas = abertas.iterator(); linhas.hasNext(); ) {
            Atualizacao a = linhas.next();
            var desejada = desejadas.stream().filter(o -> o.itemId().equals(a.getItemId()) && criterio.test(a, o)
                    && !(comResposta.contains(o.itemId()) && o.data().isBefore(hoje) && !a.getDataAtualizacao().isBefore(hoje)))
                    .findFirst().orElse(null);
            if (desejada == null) continue;
            if (!desejada.data().equals(a.getDataAtualizacao())) a.moverData(desejada.data());
            desejadas.remove(desejada);
            linhas.remove();
        }
    }

    private static List<OcorrenciasDaPasta.Item> paraOGerador(List<AtualizacaoItem> vivos) {
        return vivos.stream().map(i -> new OcorrenciasDaPasta.Item(i.getId(), i.getTipo(), i.getSemanas(), i.getData(),
                LocalDate.ofInstant(i.getCriadoEm(), Fuso.BRASILIA))).toList();
    }

    private static String chave(UUID item, LocalDate data) {
        return item + "/" + data;
    }

    // ---------------------------------------------------------------- itens da pasta

    @Transactional
    public void adicionar(UUID pastaId, ItemRequest r) {
        PastaPlano pasta = pastaParaAlterar(pastaId);
        Tipo tipo = tipo(r.tipo(), "tipo");
        List<AtualizacaoItem> vivos = itens.vivosDaPasta(pastaId);
        Integer semanas = semanas(tipo, r.semanas(), "semanas");
        LocalDate data = null;
        if (tipo == Tipo.DATA) {
            data = r.data();
            if (data == null || pasta.getInicio() == null || pasta.getFim() == null || data.isBefore(pasta.getInicio())
                    || data.isAfter(pasta.getFim()) || data.isBefore(LocalDate.now(Fuso.BRASILIA))) {
                throw invalido("data", "Escolha uma data dentro do período da pasta, de hoje em diante.");
            }
        }
        if (tipo == Tipo.FIM && vivos.stream().anyMatch(i -> i.getTipo() == Tipo.FIM)) {
            throw invalido("tipo", "A pasta já tem a atualização do fim do período.");
        }
        if (vivos.size() >= MAXIMO_DE_ITENS) {
            throw invalido("tipo", "A pasta já tem " + MAXIMO_DE_ITENS + " atualizações.");
        }
        questionarios.exigirEscolhivel(r.questionarioId());
        itens.saveAndFlush(new AtualizacaoItem(pastaId, tipo, semanas, data, r.questionarioId(), Instant.now()));
        auditoria.registrarEvento("PASTA_ATUALIZACAO_ADICIONADA", "PASTA", pastaId, "Adicionou uma atualização à pasta.");
        sincronizar(pasta);
    }

    /** Só o questionário muda; para trocar a frequência, remove-se e cria-se outro. */
    @Transactional
    public void trocarQuestionario(UUID pastaId, UUID itemId, UUID questionarioId) {
        pastaParaAlterar(pastaId);
        trocar(itemVivo(pastaId, itemId), pastaId, questionarioId);
    }

    /**
     * shortcut: rota antiga {@code PUT /pastas/{id}/questionario} do app instalado sem OTA (D15), que troca o questionário do
     * item FIM; sai no passo 5, quando os aparelhos estiverem no app novo.
     */
    @Transactional
    public void trocarQuestionarioDoFim(UUID pastaId, UUID questionarioId) {
        pastaParaAlterar(pastaId);
        AtualizacaoItem fim = itens.vivosDaPasta(pastaId).stream().filter(i -> i.getTipo() == Tipo.FIM).findFirst()
                .orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada."));
        trocar(fim, pastaId, questionarioId);
    }

    private void trocar(AtualizacaoItem item, UUID pastaId, UUID questionarioId) {
        questionarios.exigirEscolhivel(questionarioId);
        if (Objects.equals(item.getQuestionarioId(), questionarioId)) return;
        item.trocarQuestionario(questionarioId);
        itens.saveAndFlush(item);
        auditoria.registrarEvento("PASTA_QUESTIONARIO_ALTERADO", "PASTA", pastaId, "Trocou o questionário de atualização da pasta.");
    }

    /** O item fica (as enviadas continuam apontando para ele); as ABERTA sem aviso dele saem pelo {@link #sincronizar}. */
    @Transactional
    public void remover(UUID pastaId, UUID itemId) {
        PastaPlano pasta = pastaParaAlterar(pastaId);
        AtualizacaoItem item = itemVivo(pastaId, itemId);
        item.remover(Instant.now());
        itens.saveAndFlush(item);
        auditoria.registrarEvento("PASTA_ATUALIZACAO_REMOVIDA", "PASTA", pastaId, "Removeu uma atualização da pasta.");
        sincronizar(pasta);
    }

    /** As ocorrências da pasta em ordem de data (a linha do tempo da Folha). Pasta de outra consultoria: 404. */
    @Transactional(readOnly = true)
    public List<Ocorrencia> ocorrencias(UUID pastaId) {
        br.com.treinos.api.web.Exigir.existe(pastas.findById(pastaId), () -> new NaoEncontradoException("Pasta não encontrada."));
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        return atualizacoes.findByPastaIdOrderByDataAtualizacaoAscIdAsc(pastaId).stream().map(a -> {
            var s = RegrasAtualizacao.calcular(hoje, a.getDataAtualizacao(), a.getAtrasoAte(), a.getEstado());
            return new Ocorrencia(a.getId(), a.getItemId(), a.getSequencia(), a.getDataAtualizacao(), s.fase(),
                    s.diasParaData(), s.diasDeAtraso(), a.getAtrasoAte());
        }).toList();
    }

    /** Os itens vivos de cada pasta, para o {@code PastaResumo} (uma consulta). */
    @Transactional(readOnly = true)
    public Map<UUID, List<ItemDeAtualizacao>> itensDasPastas(Collection<UUID> pastaIds) {
        Map<UUID, List<ItemDeAtualizacao>> porPasta = new HashMap<>();
        if (pastaIds.isEmpty()) return porPasta;
        for (AtualizacaoItem i : itens.vivosDasPastas(pastaIds)) {
            porPasta.computeIfAbsent(i.getPastaId(), p -> new ArrayList<>()).add(resumo(i));
        }
        return porPasta;
    }

    /** As pastas com atualização já respondida, para o {@code PastaResumo} (uma consulta; só o fato, nunca a resposta). */
    @Transactional(readOnly = true)
    public Set<UUID> respondidas(Collection<UUID> pastaIds) {
        return pastaIds.isEmpty() ? Set.of() : new HashSet<>(atualizacoes.pastasRespondidas(pastaIds));
    }

    private static ItemDeAtualizacao resumo(AtualizacaoItem i) {
        return new ItemDeAtualizacao(i.getId(), i.getTipo().name(), i.getSemanas(), i.getData(), i.getQuestionarioId());
    }

    // ---------------------------------------------------------------- lista padrão

    @Transactional(readOnly = true)
    public List<ItemPadrao> padrao() {
        return itens.padrao().stream().map(i -> new ItemPadrao(i.getTipo().name(), i.getSemanas(), i.getQuestionarioId())).toList();
    }

    /**
     * A lista substitui a gravada (a padrão não tem ocorrências, então troca tudo); igual à gravada não grava nem audita.
     * Mudar a lista padrão não mexe em pasta que já existe. Quem chama trava a consultoria ({@code ConsultoriaRepository.travar}, no {@code MarcaService}).
     */
    @Transactional
    public void definirPadrao(List<ItemPadrao> lista) {
        String campo = "atualizacoesPadrao";
        if (lista.size() > MAXIMO_DE_ITENS) throw invalido(campo, "Use até " + MAXIMO_DE_ITENS + " atualizações.");
        List<ItemPadrao> normalizada = new ArrayList<>();
        int fins = 0;
        for (ItemPadrao p : lista) {
            if (p == null) throw invalido(campo, "Confira as atualizações.");
            Tipo tipo = tipo(p.tipo(), campo);
            if (tipo == Tipo.DATA) throw invalido(campo, "A lista padrão não tem data avulsa.");
            if (tipo == Tipo.FIM && ++fins > 1) throw invalido(campo, "Use uma atualização do fim do período só.");
            questionarios.exigirEscolhivel(p.questionarioId());
            normalizada.add(new ItemPadrao(tipo.name(), semanas(tipo, p.semanas(), campo), p.questionarioId()));
        }
        if (normalizada.equals(padrao())) return;
        itens.deleteAll(itens.padrao());
        itens.flush();
        Instant agora = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        for (int k = 0; k < normalizada.size(); k++) {
            ItemPadrao p = normalizada.get(k);
            // A ordem da lista vem do criado_em (um microssegundo por item).
            itens.save(new AtualizacaoItem(null, Tipo.valueOf(p.tipo()), p.semanas(), null, p.questionarioId(), agora.plusNanos(1000L * k)));
        }
        itens.flush();
        auditoria.registrarEvento("ATUALIZACOES_PADRAO_ALTERADAS", "CONSULTORIA", br.com.treinos.api.tenant.TenantContext.get(),
                "Alterou as atualizações de toda pasta nova.");
    }

    // ---------------------------------------------------------------- apoio

    /** Pasta da consultoria, não arquivada (senão 404), de aluno não anonimizado (409), travada para contar os itens. */
    private PastaPlano pastaParaAlterar(UUID pastaId) {
        PastaPlano pasta = pastas.travarParaAtualizacao(pastaId).filter(p -> !p.isArquivado())
                .orElseThrow(() -> new NaoEncontradoException("Pasta não encontrada."));
        alunos.findById(pasta.getAlunoId()).ifPresent(AlunoService::exigirNaoAnonimizado);
        return pasta;
    }

    private AtualizacaoItem itemVivo(UUID pastaId, UUID itemId) {
        return itens.findById(itemId).filter(i -> pastaId.equals(i.getPastaId()) && i.isVivo())
                .orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada."));
    }

    private static Tipo tipo(String valor, String campo) {
        for (Tipo t : Tipo.values()) if (t.name().equals(valor)) return t;
        throw invalido(campo, "Escolha a frequência da atualização.");
    }

    private static Integer semanas(Tipo tipo, Integer semanas, String campo) {
        if (tipo != Tipo.SEMANAS) return null;
        if (semanas == null || semanas < 1 || semanas > 12) throw invalido(campo, "Use de 1 a 12 semanas.");
        return semanas;
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira a atualização.", "ATUALIZACAO_ITEM_INVALIDO", List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
