package br.com.treinos.api.execucao;

import br.com.treinos.api.gamificacao.AtividadeDoAluno;
import org.springframework.context.ApplicationEventPublisher;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.ligacoes.EtiquetaDosRegistros;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ComponenteDeCarga;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.EtapaRegistrada;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.LoteResponse;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.RegistroExecucao;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ResultadoRegistro;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.Situacao;
import br.com.treinos.api.pastas.PlanoAnterior;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Recebe o lote de registros do aparelho. Cada registro é conferido contra a versão publicada que o
 * aluno executou e gravado de forma idempotente. Um registro ruim vira {@code RECUSADO} com motivo, sem derrubar o lote.
 * A consultoria e o aluno vêm sempre da sessão; do cliente, só os uids e os valores digitados.
 *
 * <p>Série com etapas (blocos do Cluster, etapa inicial e retomadas do Rest-pause; {@code docs/series-etapas.md}): a
 * lista {@code etapas} é obrigatória (vazia = nada registrado) e o total e a carga da série são calculados aqui, a
 * partir dela; o que o cliente manda nesses dois campos é ignorado. Assim um envio sem detalhe nunca apaga um detalhe.</p>
 *
 * <p>Plano antigo que ainda estava no aparelho: a série é aceita na versão executada e sai marcada "feito no plano anterior"
 * ({@link PlanoAnterior}).</p>
 */
@Service
public class SincronizacaoService {

    private static final BigDecimal CARGA_MAXIMA = new BigDecimal("2000");
    private static final int DIAS_PARA_TRAS = 60;
    static final String FEITA = "FEITA";
    static final String NAO_REALIZADA = "NAO_REALIZADA";
    private static final Set<String> SITUACOES_DA_ETAPA = Set.of(FEITA, NAO_REALIZADA);
    private static final Set<String> ORIGENS_DA_REFERENCIA = Set.of("WS_ANTERIOR", "BASE_DO_DIA");

    private final ExecucaoUpsert upsert;
    private final IndicesDeVersao indices;
    private final JsonMapper json;
    private final ConsultoriaRepository consultorias;
    private final ExercicioRepository biblioteca;
    private final PlanoAnterior planoAnterior;
    private final EtiquetaDosRegistros etiquetas;

    private final ApplicationEventPublisher eventos;

    public SincronizacaoService(ExecucaoUpsert upsert, IndicesDeVersao indices, JsonMapper json,
                                ConsultoriaRepository consultorias, ExercicioRepository biblioteca,
                                PlanoAnterior planoAnterior, ApplicationEventPublisher eventos, EtiquetaDosRegistros etiquetas) {
        this.etiquetas = etiquetas;
        this.eventos = eventos;
        this.planoAnterior = planoAnterior;
        this.upsert = upsert;
        this.indices = indices;
        this.json = json;
        this.consultorias = consultorias;
        this.biblioteca = biblioteca;
    }

    @Transactional
    public LoteResponse receber(UUID consultoriaId, UUID alunoId, List<RegistroExecucao> registros) {
        // Antes de ler o índice: quem liga ou desfaz ao mesmo tempo espera, e o índice lido já é o que vale.
        etiquetas.travar(List.of(alunoId));
        Map<UUID, IndiceVersao> versoes = indices.carregar(registros.stream()
                .map(RegistroExecucao::planoVersaoId).filter(Objects::nonNull).distinct().toList());
        Map<UUID, ExecucaoUpsert.Gravado> existentes = upsert.existentes(registros.stream()
                .map(RegistroExecucao::id).filter(Objects::nonNull).distinct().toList());
        Map<UUID, Boolean> trocaLivre = trocaLivre(consultoriaId, registros, versoes);
        Map<UUID, LocalDate> limites = planoAnterior.limites(alunoId, versoes.values().stream()
                .filter(v -> alunoId.equals(v.alunoId())).map(IndiceVersao::pastaId).toList());
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Instant limiteFuturo = Instant.now().plus(Duration.ofDays(2));
        List<ResultadoRegistro> resultados = new ArrayList<>();
        for (RegistroExecucao r : registros) {
            String motivo = motivoParaRecusar(r, alunoId, versoes, existentes, trocaLivre, hoje, limiteFuturo);
            if (motivo != null) {
                resultados.add(new ResultadoRegistro(r.id(), Situacao.RECUSADO, motivo));
                continue;
            }
            IndiceVersao.LocalSerie serie = versoes.get(r.planoVersaoId()).serie(r.serieUid()).orElseThrow();
            List<EtapaRegistrada> etapas = serie.etapas() == null ? null : emOrdem(r.etapas());
            BigDecimal carga = etapas == null ? r.carga() : cargaComum(etapas);
            Integer repeticoes = etapas == null ? r.repeticoes() : totalDasEtapas(etapas, serie.etapas());
            IndiceVersao versao = versoes.get(r.planoVersaoId());
            UUID exercicioGravado = versao.exercicioDoRegistro(r.exercicioUid(), r.exercicioId());
            boolean gravou = upsert.gravar(new ExecucaoUpsert.Linha(r.id(), consultoriaId, alunoId, r.planoVersaoId(),
                    r.sessaoUid(), r.exercicioUid(), r.serieUid(),
                    // Troca "só hoje": o id da alternativa (já conferido na versão) vale no lugar do principal.
                    exercicioGravado, serie.trabalho(), r.data(),
                    carga, serie.unidade(), repeticoes, Boolean.TRUE.equals(r.concluida()),
                    limpar(r.observacao()), r.alteradoNoAparelhoEm(), serie.contaNoProgresso(),
                    etapas == null ? null : json.writeValueAsString(etapas), r.referenciaCarga(),
                    r.referenciaCarga() == null ? null : r.referenciaOrigem(), r.placas(), r.pesoDaPlacaKg(),
                    r.cargaExtra(), r.montagem() == null ? null : json.writeValueAsString(r.montagem()),
                    PlanoAnterior.marca(limites, versao.pastaId(), r.data()),
                    versao.ligacaoDoRegistro(r.exercicioUid(), exercicioGravado)));
            var agora = new ExecucaoUpsert.Gravado(
                    new ExecucaoUpsert.Chave(alunoId, r.planoVersaoId(), r.serieUid(), r.data()), exercicioGravado);
            if (gravou) {
                existentes.put(r.id(), agora);
            } else {
                existentes.putIfAbsent(r.id(), agora);
            }
            resultados.add(new ResultadoRegistro(r.id(), gravou ? Situacao.ACEITO : Situacao.IGNORADO_ANTIGO, null));
        }
        eventos.publishEvent(new AtividadeDoAluno(consultoriaId, alunoId));
        return new LoteResponse(resultados);
    }

    /**
     * O cardio do plano excluído leva o ✓ junto (28/12). Quem chama já conferiu dono, pasta e prazo e publica a atividade.
     * Aqui, e não num registro enviado pelo aparelho, porque ele pode não ter a série e apagaria o que ela guarda.
     */
    @Transactional
    public void desmarcarSerie(UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID serieUid, LocalDate data, Instant quando) {
        upsert.desmarcar(consultoriaId, alunoId, planoVersaoId, serieUid, data, quando);
    }

    /** Os {@code exercicioId} do lote que não são o do plano nem alternativa da versão: só valem pela troca livre. */
    private Map<UUID, Boolean> trocaLivre(UUID consultoriaId, List<RegistroExecucao> registros,
                                          Map<UUID, IndiceVersao> versoes) {
        Set<UUID> ids = new HashSet<>();
        for (RegistroExecucao r : registros) {
            IndiceVersao v = r.planoVersaoId() == null ? null : versoes.get(r.planoVersaoId());
            if (v != null && v.foraDaVersao(r.exercicioUid(), r.exercicioId())) {
                ids.add(r.exercicioId());
            }
        }
        return exerciciosDaTrocaLivre(consultoriaId, ids);
    }

    /**
     * Troca livre (D10 de {@code docs/planos/placas-no-aluno.md}), também usada pelas notas do exercício: dos {@code ids}, os
     * ATIVOS da biblioteca desta consultoria, com {@code true} = cardio (quem chama compara com o tipo do exercício do plano).
     * Uma consulta só para o lote inteiro (o {@code @TenantId} filtra a consultoria). {@code null} = a consultoria desligou a
     * opção (lida do banco, nunca do cliente). Chamar dentro de uma transação.
     */
    public Map<UUID, Boolean> exerciciosDaTrocaLivre(UUID consultoriaId, Set<UUID> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        if (!consultorias.findById(consultoriaId).map(Consultoria::isAlunoTrocaLivre).orElse(false)) {
            return null;
        }
        Map<UUID, Boolean> ativos = new HashMap<>();
        for (Exercicio e : biblioteca.findByIdIn(ids)) {
            if (e.isAtivo()) {
                ativos.put(e.getId(), e.getModalidade() == Exercicio.Modalidade.CARDIO);
            }
        }
        return ativos;
    }

    private static String motivoParaRecusar(RegistroExecucao r, UUID alunoId, Map<UUID, IndiceVersao> versoes,
                                            Map<UUID, ExecucaoUpsert.Gravado> existentes,
                                            Map<UUID, Boolean> trocaLivre,
                                            LocalDate hoje, Instant limiteFuturo) {
        if (r.id() == null || r.planoVersaoId() == null || r.sessaoUid() == null || r.exercicioUid() == null
                || r.serieUid() == null || r.data() == null || r.alteradoNoAparelhoEm() == null) {
            return "Registro incompleto.";
        }
        IndiceVersao versao = versoes.get(r.planoVersaoId());
        if (versao == null || !alunoId.equals(versao.alunoId())) {
            return "Plano não encontrado para este aluno.";
        }
        Optional<IndiceVersao.LocalSerie> serie = versao.serie(r.serieUid());
        if (serie.isEmpty() || !serie.get().sessaoUid().equals(r.sessaoUid())
                || !serie.get().exercicioUid().equals(r.exercicioUid())) {
            return "Série não existe nesta versão do plano.";
        }
        ExecucaoUpsert.Gravado existente = existentes.get(r.id());
        // Reenvio de troca já aceita (mesmo exercício gravado) não depende da opção nem do exercício seguir ativo hoje.
        boolean jaAceito = existente != null && r.exercicioId() != null && r.exercicioId().equals(existente.exercicioId());
        if (!jaAceito && versao.foraDaVersao(r.exercicioUid(), r.exercicioId())) {
            if (trocaLivre == null) {
                return "O exercício não é uma alternativa deste exercício nesta versão do plano.";
            }
            Boolean cardio = trocaLivre.get(r.exercicioId());
            if (cardio == null || cardio != versao.deCardio(r.exercicioUid())) {
                return "O exercício escolhido não está disponível para esta troca.";
            }
        }
        if (r.data().isBefore(hoje.minusDays(DIAS_PARA_TRAS))) {
            return "Data fora do período aceito (até " + DIAS_PARA_TRAS + " dias para trás).";
        }
        // Treino não se registra no futuro (hoje em Brasília é o limite). Só passa o desmarque de um registro que já
        // existia (app antigo que gravou no futuro e agora "move para hoje"): nunca uma marcação nova.
        if (r.data().isAfter(hoje) && (existente == null || Boolean.TRUE.equals(r.concluida()))) {
            return "Data no futuro: o treino só pode ser registrado até hoje. Atualize o app e abra o treino de hoje.";
        }
        if (r.alteradoNoAparelhoEm().isAfter(limiteFuturo)) {
            return "Horário do aparelho inválido.";
        }
        if (r.carga() != null && !cargaValida(r.carga())) {
            return "Carga precisa ficar entre 0 e 2000, com até 2 casas decimais.";
        }
        if (r.repeticoes() != null && (r.repeticoes() < 0 || r.repeticoes() > 500)) {
            return "Repetições precisam ficar entre 0 e 500.";
        }
        if (r.observacao() != null && r.observacao().length() > 500) {
            return "Observação com mais de 500 caracteres.";
        }
        String placas = motivoDasPlacas(r, serie.get());
        if (placas != null) {
            return placas;
        }
        String extra = motivoDaCargaExtra(r, serie.get());
        if (extra != null) {
            return extra;
        }
        String etapas = motivoDasEtapas(r, serie.get().etapas(), serie.get().unidade());
        if (etapas != null) {
            return etapas;
        }
        String montagem = motivoDaMontagem(r, serie.get());
        if (montagem != null) {
            return montagem;
        }
        if ((r.referenciaCarga() == null) != (r.referenciaOrigem() == null)) {
            return "Referência da carga incompleta.";
        }
        if (r.referenciaCarga() != null && (!cargaValida(r.referenciaCarga()) || !ORIGENS_DA_REFERENCIA.contains(r.referenciaOrigem()))) {
            return "Referência da carga inválida.";
        }
        if (existente != null
                && !existente.chave().equals(new ExecucaoUpsert.Chave(alunoId, r.planoVersaoId(), r.serieUid(), r.data()))) {
            return "Identificador já usado por outro registro.";
        }
        return null;
    }

    /**
     * Registro em placas (D1 a D4, D7): placas e peso juntos, dentro dos limites, com a carga igual a {@code placas × peso};
     * nunca em série com etapas nem em exercício livre (sem id da biblioteca, nem o do plano nem o da troca). O peso vem do
     * aparelho com a série: o servidor não consulta o peso atual do aluno. Com anilhas por cima das placas (carga extra),
     * quem confere com as placas é a base, em kg.
     */
    private static String motivoDasPlacas(RegistroExecucao r, IndiceVersao.LocalSerie serie) {
        if ((r.placas() == null) != (r.pesoDaPlacaKg() == null)) {
            return "Placas e peso da placa vão sempre juntos.";
        }
        if (r.placas() == null) {
            return null;
        }
        if (!"kg".equals(serie.unidade())) {
            return "Esta série não é registrada em placas.";
        }
        if (serie.etapas() != null) {
            return "Série com etapas não é registrada em placas.";
        }
        if (r.exercicioId() == null && serie.exercicioId() == null) {
            return "Exercício livre não é registrado em placas.";
        }
        if (!RegrasDePlacas.placasValidas(r.placas(), r.pesoDaPlacaKg())) {
            return "Placas de 1 a 50 e placa de 0,5 a 50 kg, com carga até 2000 kg.";
        }
        BigDecimal dasPlacas = r.carga();
        if (r.cargaExtra() != null) {
            ComponenteDeCarga base = r.cargaExtra().base();
            dasPlacas = base != null && "kg".equals(base.unidade()) ? base.valor() : null;
        }
        if (!RegrasDePlacas.cargaConfere(dasPlacas, r.placas(), r.pesoDaPlacaKg())) {
            return "A carga não confere com as placas.";
        }
        return null;
    }

    /**
     * Carga extra (V168): base e adicional válidos, com a carga igual à soma em kg ({@link RegrasDeCargaExtra}); nunca fora
     * de kg. Em série com etapas a composição é por etapa ({@link #motivoDasEtapas}), nunca na série. Sem composição, nada a
     * conferir: a carga simples segue as regras de sempre.
     */
    private static String motivoDaCargaExtra(RegistroExecucao r, IndiceVersao.LocalSerie serie) {
        if (r.cargaExtra() == null) {
            return null;
        }
        if (!"kg".equals(serie.unidade())) {
            return "Esta série não aceita carga extra.";
        }
        if (serie.etapas() != null) {
            return "Série com etapas leva a carga extra em cada etapa.";
        }
        if (!RegrasDeCargaExtra.valida(r.cargaExtra())) {
            return "Carga extra inválida: base e adicional maiores que zero, kg com 2 casas e lb com 1, soma até 2000 kg.";
        }
        if (!RegrasDeCargaExtra.cargaConfere(r.carga(), r.cargaExtra())) {
            return "A carga não confere com a base e o adicional.";
        }
        return null;
    }

    /**
     * Montagem do aparelho (V202): dentro dos limites ({@link RegrasDeMontagem}); as anilhas só em kg, sem placas nem carga
     * extra, e com os dois lados a carga é a soma deles. Na série com etapas há uma só (o peso por ponto) e quem confere com ela
     * é a carga das etapas; roda depois de {@link #motivoDasEtapas}.
     */
    private static String motivoDaMontagem(RegistroExecucao r, IndiceVersao.LocalSerie serie) {
        if (r.montagem() == null) {
            return null;
        }
        if (!RegrasDeMontagem.valida(r.montagem())) {
            return "Aparelho, ajustes ou anilhas fora do limite.";
        }
        if (!RegrasDeMontagem.temAnilhas(r.montagem())) {
            return null;
        }
        if (!"kg".equals(serie.unidade()) || r.placas() != null || r.cargaExtra() != null) {
            return "Esta série não aceita anilhas por lado.";
        }
        if (serie.etapas() != null) {
            return RegrasDeMontagem.etapasConferem(r.etapas(), serie.etapas(), r.montagem()) ? null
                    : "A carga das etapas não confere com as anilhas.";
        }
        if (!RegrasDeMontagem.cargaConfere(r.carga(), r.montagem())) {
            return "A carga não confere com as anilhas.";
        }
        return null;
    }

    private static boolean cargaValida(BigDecimal carga) {
        return carga.signum() >= 0 && carga.compareTo(CARGA_MAXIMA) <= 0 && carga.stripTrailingZeros().scale() <= 2;
    }

    /**
     * Confere as etapas contra a série da versão: obrigatórias (lista, mesmo vazia) quando a série tem etapas e proibidas
     * quando não tem; posição de 1 a N sem repetir; situação conhecida; etapa não realizada sem números; repetições de 0 a
     * 500 (sem recusar quem passou da meta) e carga como a da série. Concluída exige todas as posições.
     */
    private static String motivoDasEtapas(RegistroExecucao r, Integer quantas, String unidade) {
        List<EtapaRegistrada> etapas = r.etapas();
        if (quantas == null) {
            return etapas == null || etapas.isEmpty() ? null : "Esta série não é registrada por etapas.";
        }
        if (etapas == null) {
            return "Registre esta série etapa por etapa (atualize o app).";
        }
        Set<Integer> posicoes = new HashSet<>();
        for (EtapaRegistrada e : etapas) {
            if (e == null || e.posicao() == null || e.posicao() < 1 || e.posicao() > quantas || !posicoes.add(e.posicao())) {
                return "Etapa fora da série ou repetida.";
            }
            if (e.situacao() == null || !SITUACOES_DA_ETAPA.contains(e.situacao())) {
                return "Situação da etapa desconhecida.";
            }
            if (NAO_REALIZADA.equals(e.situacao()) && (e.repeticoes() != null || e.carga() != null || e.cargaExtra() != null)) {
                return "Etapa não realizada não leva repetições nem carga.";
            }
            if (e.repeticoes() != null && (e.repeticoes() < 0 || e.repeticoes() > 500)) {
                return "Repetições da etapa precisam ficar entre 0 e 500.";
            }
            if (e.carga() != null && !cargaValida(e.carga())) {
                return "Carga da etapa precisa ficar entre 0 e 2000, com até 2 casas decimais.";
            }
            if (e.cargaExtra() != null && (!"kg".equals(unidade) || !RegrasDeCargaExtra.valida(e.cargaExtra())
                    || !RegrasDeCargaExtra.cargaConfere(e.carga(), e.cargaExtra()))) {
                return "A carga da etapa não confere com a base e o adicional.";
            }
        }
        if (Boolean.TRUE.equals(r.concluida()) && posicoes.size() != quantas) {
            return "Série concluída com etapas pendentes.";
        }
        return null;
    }

    private static List<EtapaRegistrada> emOrdem(List<EtapaRegistrada> etapas) {
        return etapas.stream().sorted(Comparator.comparing(EtapaRegistrada::posicao)).toList();
    }

    /**
     * Total da série = soma das repetições das etapas feitas, só quando nenhuma está pendente e toda feita tem
     * repetições; senão nulo (parcial: a soma de uma parte não é o total). Sem etapa feita, nulo.
     */
    static Integer totalDasEtapas(List<EtapaRegistrada> etapas, int quantas) {
        List<EtapaRegistrada> feitas = etapas.stream().filter(e -> FEITA.equals(e.situacao())).toList();
        if (etapas.size() != quantas || feitas.isEmpty() || feitas.stream().anyMatch(e -> e.repeticoes() == null)) {
            return null;
        }
        int total = feitas.stream().mapToInt(EtapaRegistrada::repeticoes).sum();
        return total > 500 ? null : total;
    }

    /**
     * Carga da série = a carga comum das etapas feitas. Com cargas diferentes (ou alguma sem carga) fica nula, "carga
     * variável": nunca a maior nem a última como se fosse a da série inteira.
     */
    static BigDecimal cargaComum(List<EtapaRegistrada> etapas) {
        List<BigDecimal> cargas = etapas.stream().filter(e -> FEITA.equals(e.situacao())).map(EtapaRegistrada::carga).toList();
        if (cargas.isEmpty() || cargas.stream().anyMatch(Objects::isNull)) {
            return null;
        }
        BigDecimal primeira = cargas.get(0);
        return cargas.stream().allMatch(c -> c.compareTo(primeira) == 0) ? primeira : null;
    }

    private static String limpar(String texto) {
        return texto == null || texto.isBlank() ? null : texto.trim();
    }
}
