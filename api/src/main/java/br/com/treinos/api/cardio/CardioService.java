package br.com.treinos.api.cardio;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.execucao.SincronizacaoService;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.LoteResponse;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ResultadoRegistro;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.Situacao;
import br.com.treinos.api.gamificacao.AtividadeDoAluno;
import br.com.treinos.api.pastas.TravaDaPastaConcluida;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoVersao;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Registro do que o aluno fez no cardio (docs/planos/cardio-registro-e-imagem.md). Cardio avulso nunca grava em
 * {@code execucao_serie} nem em {@code sessao_concluida}: não conta XP, semana, ranking nem reengajamento. A atividade publicada
 * serve só aos emblemas de cardio, que não dão XP. A consultoria e o aluno vêm sempre da sessão.
 */
@Service
public class CardioService {

    /** Mesmo prazo e mensagens do registro de série ({@code SincronizacaoService}). */
    private static final int DIAS_PARA_TRAS = 60;
    /** Sem chave natural, cada id novo é uma linha: o teto segura um envio em laço. */
    static final int AVULSOS_POR_DIA = 30;

    private final CardioUpsert upsert;
    private final RegistroCardioRepository registros;
    private final IndicesDeVersao indices;
    private final SincronizacaoService sincronizacao;
    private final ExercicioRepository biblioteca;
    private final TravaDaPastaConcluida trava;
    private final AlunoRepository alunos;
    private final PlanoTreinoVersaoRepository planos;
    private final ApplicationEventPublisher eventos;
    private final JsonMapper json;

    public CardioService(CardioUpsert upsert, RegistroCardioRepository registros, IndicesDeVersao indices,
                         SincronizacaoService sincronizacao, ExercicioRepository biblioteca, TravaDaPastaConcluida trava,
                         AlunoRepository alunos, PlanoTreinoVersaoRepository planos, ApplicationEventPublisher eventos,
                         JsonMapper json) {
        this.upsert = upsert;
        this.registros = registros;
        this.indices = indices;
        this.sincronizacao = sincronizacao;
        this.biblioteca = biblioteca;
        this.trava = trava;
        this.alunos = alunos;
        this.planos = planos;
        this.eventos = eventos;
        this.json = json;
    }

    /** O que vale para o lote inteiro, lido uma vez. */
    private record Lote(UUID consultoriaId, UUID alunoId, Map<UUID, IndiceVersao> versoes,
                        Map<UUID, CardioUpsert.Gravado> existentes, Map<UUID, Boolean> trocaLivre, Set<UUID> cardios,
                        Map<UUID, LocalDate> travadas, LocalDate hoje, Instant limiteFuturo) {
    }

    @Transactional
    public LoteResponse receber(UUID consultoriaId, UUID alunoId, List<CardioDtos.Registro> recebidos) {
        Map<UUID, IndiceVersao> versoes = indices.carregar(recebidos.stream()
                .map(CardioDtos.Registro::planoVersaoId).filter(Objects::nonNull).distinct().toList());
        Set<UUID> forasDaVersao = recebidos.stream()
                .filter(r -> versoes.containsKey(r.planoVersaoId())
                        && versoes.get(r.planoVersaoId()).foraDaVersao(r.exercicioUid(), r.exercicioId()))
                .map(CardioDtos.Registro::exercicioId).collect(Collectors.toSet());
        Set<UUID> dosAvulsos = recebidos.stream().filter(r -> r.serieUid() == null)
                .map(CardioDtos.Registro::exercicioId).filter(Objects::nonNull).collect(Collectors.toSet());
        // Exercício do avulso só fica se for um cardio da biblioteca desta consultoria (@TenantId).
        Set<UUID> cardios = dosAvulsos.isEmpty() ? Set.of() : biblioteca.findByIdIn(dosAvulsos).stream()
                .filter(e -> e.getModalidade() == Exercicio.Modalidade.CARDIO).map(Exercicio::getId).collect(Collectors.toSet());
        Lote lote = new Lote(consultoriaId, alunoId, versoes,
                upsert.existentes(recebidos.stream().map(CardioDtos.Registro::id).filter(Objects::nonNull).distinct().toList()),
                sincronizacao.exerciciosDaTrocaLivre(consultoriaId, forasDaVersao), cardios,
                trava.travadas(alunoId, versoes.values().stream()
                        .filter(v -> alunoId.equals(v.alunoId())).map(IndiceVersao::pastaId).toList()),
                LocalDate.now(Fuso.BRASILIA), Instant.now().plus(Duration.ofDays(2)));
        List<ResultadoRegistro> resultados = new ArrayList<>();
        for (CardioDtos.Registro r : recebidos) {
            resultados.add(receber(lote, r));
        }
        eventos.publishEvent(new AtividadeDoAluno(consultoriaId, alunoId));
        return new LoteResponse(resultados);
    }

    private ResultadoRegistro receber(Lote lote, CardioDtos.Registro r) {
        long vinculos = java.util.stream.Stream.of(r.planoVersaoId(), r.sessaoUid(), r.exercicioUid(), r.serieUid())
                .filter(Objects::nonNull).count();
        if (r.id() == null || r.data() == null || r.alteradoNoAparelhoEm() == null || (vinculos != 0 && vinculos != 4)) {
            return recusado(r, "Registro incompleto.");
        }
        // Antes de 2000 é corpo forjado, e um ano absurdo derrubaria o lote inteiro no banco.
        if (r.data().getYear() < 2000 || r.alteradoNoAparelhoEm().isBefore(Instant.parse("2000-01-01T00:00:00Z"))) {
            return recusado(r, "Data ou horário do aparelho inválido.");
        }
        if (r.alteradoNoAparelhoEm().isAfter(lote.limiteFuturo())) {
            return recusado(r, "Horário do aparelho inválido.");
        }
        boolean doPlano = vinculos == 4;
        CardioUpsert.Chave chave = CardioUpsert.Chave.de(lote.alunoId(), r.planoVersaoId(), r.serieUid(), r.data());
        CardioUpsert.Gravado existente = lote.existentes().get(r.id());
        if (existente != null && !existente.chave().equals(chave)) {
            return recusado(r, "Identificador já usado por outro registro.");
        }
        boolean removido = Boolean.TRUE.equals(r.removido());
        // Remover o que o servidor nunca recebeu é aceito sem efeito (não deixa a fila do aparelho presa em falha).
        if (removido && !(doPlano
                ? upsert.existeDoPlano(lote.consultoriaId(), lote.alunoId(), r.planoVersaoId(), r.serieUid(), r.data())
                : existente != null)) {
            return new ResultadoRegistro(r.id(), Situacao.ACEITO, null);
        }
        IndiceVersao versao = null;
        if (doPlano) {
            versao = lote.versoes().get(r.planoVersaoId());
            if (versao == null || !lote.alunoId().equals(versao.alunoId())) {
                return recusado(r, "Plano não encontrado para este aluno.");
            }
            if (TravaDaPastaConcluida.recusa(lote.travadas(), versao.pastaId(), r.data())) {
                return new ResultadoRegistro(r.id(), Situacao.RECUSADO, TravaDaPastaConcluida.MOTIVO, TravaDaPastaConcluida.CODIGO);
            }
        }
        if (r.data().isBefore(lote.hoje().minusDays(DIAS_PARA_TRAS))) {
            return recusado(r, "Data fora do período aceito (até " + DIAS_PARA_TRAS + " dias para trás).");
        }
        if (r.data().isAfter(lote.hoje())) {
            return recusado(r, "Data no futuro: o treino só pode ser registrado até hoje. Atualize o app e abra o treino de hoje.");
        }
        if (removido) {
            boolean removeu = doPlano
                    ? upsert.removerDoPlano(lote.consultoriaId(), lote.alunoId(), r.planoVersaoId(), r.serieUid(), r.data(),
                            r.alteradoNoAparelhoEm())
                    : upsert.removerAvulso(lote.consultoriaId(), lote.alunoId(), r.id(), r.alteradoNoAparelhoEm());
            return new ResultadoRegistro(r.id(), removeu ? Situacao.ACEITO : Situacao.IGNORADO_ANTIGO, null);
        }
        LimitesDoCardio.Tipo tipo = LimitesDoCardio.Tipo.de(r.tipo());
        if (tipo == null) {
            return recusado(r, "Tipo de cardio desconhecido.");
        }
        UUID exercicioId = r.exercicioId() != null && lote.cardios().contains(r.exercicioId()) ? r.exercicioId() : null;
        if (doPlano) {
            IndiceVersao.LocalSerie serie = versao.serie(r.serieUid()).orElse(null);
            if (serie == null || !serie.sessaoUid().equals(r.sessaoUid()) || !serie.exercicioUid().equals(r.exercicioUid())) {
                return recusado(r, "Série não existe nesta versão do plano.");
            }
            if (!versao.deCardio(r.exercicioUid())) {
                return recusado(r, "O exercício desta série não é de cardio.");
            }
            // Como no ✓ da série: alternativa, troca livre (cardio por cardio) ou reenvio de uma troca já aceita.
            boolean jaAceito = existente != null && r.exercicioId() != null && r.exercicioId().equals(existente.exercicioId());
            if (!jaAceito && versao.foraDaVersao(r.exercicioUid(), r.exercicioId())) {
                if (lote.trocaLivre() == null) {
                    return recusado(r, "O exercício não é uma alternativa deste exercício nesta versão do plano.");
                }
                if (!Boolean.TRUE.equals(lote.trocaLivre().get(r.exercicioId()))) {
                    return recusado(r, "O exercício escolhido não está disponível para esta troca.");
                }
            }
            exercicioId = r.exercicioId() != null ? r.exercicioId() : serie.exercicioId();
        }
        var lido = LimitesDoCardio.ler(tipo, new LimitesDoCardio.Valores(r.duracaoSeg(), r.distanciaM(), r.inclinacao(), r.nivel(),
                r.andares(), r.batimentoMedio(), r.calorias(), r.esforco()), LimitesDoCardio.BATIMENTO_E_CALORIAS_LIBERADOS);
        if (lido.motivo() != null) {
            return recusado(r, lido.motivo());
        }
        if (!doPlano && existente == null && upsert.avulsosDoDia(lote.consultoriaId(), lote.alunoId(), r.data()) >= AVULSOS_POR_DIA) {
            return recusado(r, "Limite de cardios avulsos deste dia atingido.");
        }
        boolean gravou = upsert.gravar(lote.consultoriaId(), lote.alunoId(), r, tipo.name(), exercicioId, lido.valores());
        lote.existentes().put(r.id(), new CardioUpsert.Gravado(chave, exercicioId));
        return new ResultadoRegistro(r.id(), gravou ? Situacao.ACEITO : Situacao.IGNORADO_ANTIGO, null);
    }

    private static ResultadoRegistro recusado(CardioDtos.Registro r, String motivo) {
        return new ResultadoRegistro(r.id(), Situacao.RECUSADO, motivo);
    }

    /** O próprio aluno: os não removidos do período (padrão: 14 dias). */
    @Transactional(readOnly = true)
    public List<CardioDtos.Registro> doAluno(UUID alunoId, LocalDate de, LocalDate ate) {
        return noPeriodo(alunoId, de, ate).stream().map(c -> c.registro(false)).toList();
    }

    /** A equipe: aluno de outra consultoria = 404; sem {@code ALUNO_SENSIVEL_LER}, restrito. */
    @Transactional(readOnly = true)
    public List<CardioDtos.DoTreinador> paraTreinador(UUID alunoId, LocalDate de, LocalDate ate) {
        exigirAluno(alunoId);
        return comNomes(noPeriodo(alunoId, de, ate));
    }

    /**
     * Exportação de dados: tudo, inclusive os removidos (seguem guardados), sem o limite de período. Batimento, calorias e esforço
     * só com {@code ALUNO_SENSIVEL_LER}; quem chama confere {@code REGISTRO_LER}.
     */
    @Transactional(readOnly = true)
    public List<CardioDtos.DoTreinador> completoDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        return comNomes(registros.findByAlunoIdOrderByDataDescAlteradoNoAparelhoEmDesc(alunoId));
    }

    private List<RegistroCardio> noPeriodo(UUID alunoId, LocalDate de, LocalDate ate) {
        LocalDate fim = ate == null ? LocalDate.now(Fuso.BRASILIA) : ate;
        LocalDate inicio = de == null ? fim.minusDays(13) : de;
        // shortcut: sem teto de período, porque a evolução e os recordes leem o histórico inteiro; paginar quando um aluno passar
        // de alguns milhares de registros.
        if (inicio.isAfter(fim)) {
            throw new BadRequestException("Período inválido.");
        }
        return registros.findByAlunoIdAndRemovidoFalseAndDataBetweenOrderByDataDescAlteradoNoAparelhoEmDesc(alunoId, inicio, fim);
    }

    private List<CardioDtos.DoTreinador> comNomes(List<RegistroCardio> lista) {
        boolean restrito = !AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        Map<UUID, IndiceVersao> versoes = indices.carregar(lista.stream()
                .map(RegistroCardio::getPlanoVersaoId).filter(Objects::nonNull).distinct().toList());
        // Biblioteca filtrada pela consultoria da sessão (@TenantId).
        Map<UUID, String> nomes = biblioteca.findAllById(lista.stream().map(RegistroCardio::getExercicioId)
                        .filter(Objects::nonNull).distinct().toList()).stream()
                .collect(Collectors.toMap(Exercicio::getId, Exercicio::getNome));
        Map<UUID, Map<UUID, PedidoDoCardio>> pedidos = pedidos(versoes.keySet());
        return lista.stream().map(c -> {
            IndiceVersao v = c.getPlanoVersaoId() == null ? null : versoes.get(c.getPlanoVersaoId());
            // Como no histórico de séries: o nome da versão executada; a biblioteca só na troca livre e no avulso.
            String nome = c.getExercicioId() == null ? null : nomes.get(c.getExercicioId());
            if (v != null) {
                nome = v.foraDaVersao(c.getExercicioUid(), c.getExercicioId())
                        ? nomes.getOrDefault(c.getExercicioId(), v.nomeExercicio(c.getExercicioUid()))
                        : v.nomeExercicio(c.getExercicioUid(), c.getExercicioId());
            }
            PedidoDoCardio pedido = c.getPlanoVersaoId() == null ? null
                    : pedidos.getOrDefault(c.getPlanoVersaoId(), Map.of()).get(c.getSerieUid());
            return new CardioDtos.DoTreinador(c.registro(restrito), c.getPlanoVersaoId() != null, nome, restrito, pedido);
        }).toList();
    }

    /** Por versão executada e série, o que o plano pedia. */
    private Map<UUID, Map<UUID, PedidoDoCardio>> pedidos(Set<UUID> versaoIds) {
        Map<UUID, Map<UUID, PedidoDoCardio>> mapa = new HashMap<>();
        if (versaoIds.isEmpty()) {
            return mapa;
        }
        for (PlanoTreinoVersao v : planos.findByIdIn(versaoIds)) {
            Map<UUID, PedidoDoCardio> daVersao = new HashMap<>();
            json.readValue(v.getConteudo(), ConteudoTreino.class).todasAsSessoes().forEach(s -> s.exerciciosOuVazio()
                    .forEach(e -> e.seriesOuVazio().forEach(serie -> {
                        PedidoDoCardio pedido = PedidoDoCardio.de(serie.cardio());
                        if (serie.uid() != null && pedido != null) {
                            daVersao.put(serie.uid(), pedido);
                        }
                    })));
            mapa.put(v.getId(), daVersao);
        }
        return mapa;
    }

    private void exigirAluno(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId), () -> new NaoEncontradoException("Aluno não encontrado."));
    }
}
