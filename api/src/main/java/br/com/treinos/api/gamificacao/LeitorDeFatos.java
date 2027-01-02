package br.com.treinos.api.gamificacao;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.execucao.ExecucaoSerie;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndiceVersao.LocalSerie;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.ligacoes.LigacoesDosPlanos;
import br.com.treinos.api.gamificacao.regras.Calculo.Ciclo;
import br.com.treinos.api.gamificacao.regras.Calculo.Fatos;
import br.com.treinos.api.gamificacao.regras.Calculo.Periodo;
import br.com.treinos.api.gamificacao.regras.Calculo.Recorde;
import br.com.treinos.api.gamificacao.regras.Calculo.SemanaDaVersao;
import br.com.treinos.api.gamificacao.regras.Calculo.Treino;
import br.com.treinos.api.pastas.PastaRepository;
import br.com.treinos.api.recordes.RecordesDaSemana;
import br.com.treinos.api.recordes.RecordesDaSemana.SerieDoPeriodo;
import br.com.treinos.api.recordes.RecordesPessoais;
import br.com.treinos.api.recordes.RecordesPessoais.Marca;
import br.com.treinos.api.retorno.RetornoProperties;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoVersao;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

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
import java.util.stream.Stream;

/**
 * Junta o que o aluno já registrou para o {@code Calculo}. shortcut: relê o histórico inteiro do aluno a cada evento; se passar
 * de 200 ms com aluno antigo, calcular só a semana afetada.
 */
@Component
class LeitorDeFatos {

    private final FatosRepository fatos;
    private final SessaoConcluidaRepository sessoes;
    private final PlanoTreinoVersaoRepository versoes;
    private final PastaRepository pastas;
    private final ExecucaoSerieRepository execucoes;
    private final IndicesDeVersao indices;
    private final LigacoesDosPlanos ligacoes;
    private final RetornoProperties retorno;
    private final JsonMapper json;

    LeitorDeFatos(FatosRepository fatos, SessaoConcluidaRepository sessoes, PlanoTreinoVersaoRepository versoes, PastaRepository pastas,
                  ExecucaoSerieRepository execucoes, IndicesDeVersao indices, RetornoProperties retorno, JsonMapper json,
                  LigacoesDosPlanos ligacoes) {
        this.ligacoes = ligacoes;
        this.fatos = fatos;
        this.sessoes = sessoes;
        this.versoes = versoes;
        this.pastas = pastas;
        this.execucoes = execucoes;
        this.indices = indices;
        this.retorno = retorno;
        this.json = json;
    }

    /** {@code hoje} limita as séries dos recordes. */
    Fatos ler(Aluno aluno, LocalDate hoje) {
        UUID id = aluno.getId();
        List<Treino> treinos = sessoes.sessoesParaXp(id).stream()
                .map(s -> new Treino(s.data(), s.resultado(), s.planoVersaoId(), s.sessaoUid())).toList();
        List<Periodo> planos = fatos.periodosDePlano(id).stream()
                .map(p -> new Periodo(p.inicio() != null ? p.inicio() : dia(p.publicadoEm()), p.fim(), p.versaoId(),
                        dia(p.publicadoEm())))
                .toList();
        return new Fatos(treinos,
                versoesDe(Stream.concat(treinos.stream().map(Treino::versaoId), planos.stream().map(Periodo::versaoId))
                        .collect(Collectors.toSet())),
                planos,
                recordes(id, hoje),
                series(id),
                fatos.diasDeMobilidade(id),
                fatos.diasDeDieta(id).stream().filter(d -> d.marcadas() != null && !"[]".equals(d.marcadas().strip()))
                        .map(FatosRepository.DiaMarcado::data).toList(),
                fatos.diasDeAgua(id),
                pastas.findByAlunoIdOrderByCriadoEmDesc(id).stream().filter(p -> p.getConcluidaEm() != null)
                        .map(p -> new Ciclo(p.getInicio(), p.getFim(), dia(p.getConcluidaEm()))).toList(),
                fatos.atualizacoesEnviadas(id).stream().filter(e -> !dia(e.enviadaEm()).isAfter(e.combinada()))
                        .map(FatosRepository.Envio::combinada).toList(),
                primeiraVoz(aluno.getUsuarioId()),
                enquetes(aluno.getUsuarioId()),
                fatos.cardiosAPe(id));
    }

    /** Os dias das séries que contam para os emblemas: anotar aquecimento ou feeder é opcional e não soma. */
    private List<LocalDate> series(UUID alunoId) {
        List<FatosRepository.SerieMarcada> marcadas = fatos.series(alunoId);
        Map<UUID, IndiceVersao> porVersao = indices.carregar(
                marcadas.stream().map(FatosRepository.SerieMarcada::planoVersaoId).distinct().toList());
        return marcadas.stream().filter(s -> IndiceVersao.contaComoSerie(porVersao.get(s.planoVersaoId()), s.serieUid()))
                .map(FatosRepository.SerieMarcada::data).toList();
    }

    static LocalDate dia(Instant quando) {
        return quando.atZone(Fuso.BRASILIA).toLocalDate();
    }

    private LocalDate primeiraVoz(UUID usuarioId) {
        if (usuarioId == null) {
            return null;
        }
        return Stream.of(fatos.primeiraPublicacao(usuarioId), fatos.primeiroComentarioNoMural(usuarioId),
                        fatos.primeiroComentarioEmAula(usuarioId))
                .filter(Objects::nonNull).min(Instant::compareTo).map(LeitorDeFatos::dia).orElse(null);
    }

    /** Uma data por enquete votada (trocar o voto ou marcar várias opções não conta de novo). */
    private List<LocalDate> enquetes(UUID usuarioId) {
        if (usuarioId == null) {
            return List.of();
        }
        Map<UUID, Instant> porPost = new HashMap<>();
        fatos.votos(usuarioId).forEach(v -> porPost.merge(v.postId(), v.votadoEm(), (a, b) -> a.isBefore(b) ? a : b));
        return porPost.values().stream().map(LeitorDeFatos::dia).toList();
    }

    private Map<UUID, List<SemanaDaVersao>> versoesDe(Set<UUID> ids) {
        Map<UUID, List<SemanaDaVersao>> mapa = new HashMap<>();
        if (ids.isEmpty()) {
            return mapa;
        }
        for (PlanoTreinoVersao v : versoes.findByIdIn(ids)) {
            ConteudoTreino conteudo = json.readValue(v.getConteudo(), ConteudoTreino.class);
            List<List<ConteudoTreino.Sessao>> semanas = conteudo.temSemanas()
                    ? conteudo.semanasOuVazio().stream().map(ConteudoTreino.Semana::sessoesOuVazio).toList()
                    : List.of(conteudo.sessoesOuVazio());
            mapa.put(v.getId(), semanas.stream().map(lista -> {
                List<ConteudoTreino.Sessao> treinos = lista.stream()
                        .filter(s -> s.uid() != null && ConteudoTreino.TREINO.equals(s.tipo())).toList();
                return new SemanaDaVersao(treinos.stream().map(ConteudoTreino.Sessao::uid).collect(Collectors.toSet()),
                        treinos.stream().filter(s -> s.diaSemana() != null).map(ConteudoTreino.Sessao::uid)
                                .collect(Collectors.toSet()),
                        (int) treinos.stream().map(ConteudoTreino.Sessao::diaSemana).filter(Objects::nonNull).distinct().count());
            }).toList());
        }
        return mapa;
    }

    /**
     * Os recordes de carga de cada dia, pela mesma regra e pelas mesmas séries simples dos recordes do app; o primeiro dia de um
     * exercício nunca conta. Com {@code TREINOS_RETORNO_HABILITADO} desligado não há recorde.
     */
    private List<Recorde> recordes(UUID alunoId, LocalDate hoje) {
        if (!retorno.habilitado()) {
            return List.of();
        }
        List<UUID> exercicios = execucoes.exerciciosComSerieFeita(alunoId);
        if (exercicios.isEmpty()) {
            return List.of();
        }
        List<ExecucaoSerie> series = execucoes
                .findByAlunoIdAndExercicioIdInAndConcluidaTrueAndCargaNotNullAndRepeticoesNotNullAndEtapasIsNullAndDataBefore(
                        alunoId, exercicios, hoje.plusDays(1));
        Map<UUID, IndiceVersao> porVersao = indices.carregar(series.stream().map(ExecucaoSerie::getPlanoVersaoId).distinct().toList());
        Map<String, List<SerieDoPeriodo<UUID>>> porExercicio = new HashMap<>();
        // Item 52: ligar um exercício não muda pontos nem medalhas do que já tinha sido feito.
        Map<UUID, LocalDate> ligadas = ligacoes.dias(List.of(alunoId));
        for (ExecucaoSerie e : series) {
            IndiceVersao indice = porVersao.get(e.getPlanoVersaoId());
            // Estrito, como o perfil do colega: série que a versão não confirma simples não entra nem na base.
            Marca marca = IndiceVersao.simplesParaXp(indice, e.getSerieUid(), e.getData()) && RecordesPessoais.conta(e.getCarga(), e.getRepeticoes())
                    ? new Marca(e.getCarga(), e.getRepeticoes()) : null;
            int ordem = indice == null ? 0 : indice.serie(e.getSerieUid()).map(LocalSerie::ordem).orElse(0);
            porExercicio.computeIfAbsent(RecordesPessoais.chave(e.getExercicioId(), e.getPerfilId()), k -> new ArrayList<>())
                    .add(new SerieDoPeriodo<>(e.getData(), ordem, marca, e.getExercicioId(), ligadas.get(e.getLigacaoId())));
        }
        List<Recorde> recordes = new ArrayList<>();
        porExercicio.values().forEach(lista -> RecordesDaSemana.doPeriodo(null, lista).stream()
                .filter(r -> r.recordes().stream().anyMatch(x -> x.tipo() == RecordesPessoais.Tipo.MAIOR_CARGA))
                .forEach(r -> recordes.add(new Recorde(r.data(), r.origem().toString()))));
        return recordes;
    }
}
