package br.com.treinos.api.tarefas;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.Inscricao;
import br.com.treinos.api.inscricoes.InscricaoRepository;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tarefas.TarefaDtos.Pessoa;
import br.com.treinos.api.tarefas.TarefaDtos.TarefaExportada;
import br.com.treinos.api.tarefas.TarefaDtos.TarefaRequest;
import br.com.treinos.api.tarefas.TarefaDtos.TarefaResponse;
import br.com.treinos.api.tarefas.TarefaDtos.TipoDePessoa;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Tarefas de cada membro da equipe. O dono é sempre quem está na sessão: a de outro membro (inclusive para o Administrador) ou de
 * outra consultoria = 404. Aluno ou interessado precisa estar no alcance de quem liga; se o acesso acabar depois, a tarefa fica,
 * sem nome e sem link. Sem auditoria: é lista pessoal, e título e observação nunca vão a log nem a erro.
 */
@Service
public class TarefaService {

    static final int TITULO_MAXIMO = 200;
    static final int OBSERVACAO_MAXIMA = 2000;
    private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

    private final TarefaRepository tarefas;
    private final AlunoRepository alunos;
    private final InscricaoRepository inscricoes;
    private final AlunosDoEscopo escopo;
    private final TransactionTemplate transacao;

    public TarefaService(TarefaRepository tarefas, AlunoRepository alunos, InscricaoRepository inscricoes,
                         AlunosDoEscopo escopo, PlatformTransactionManager transacoes) {
        this.tarefas = tarefas;
        this.alunos = alunos;
        this.inscricoes = inscricoes;
        this.escopo = escopo;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Transactional(readOnly = true)
    public List<TarefaResponse> listar(UUID dono) {
        return respostas(tarefas.findByDonoIdOrderByCriadaEmAscIdAsc(dono));
    }

    /** Idempotente pelo {@code pedidoId}: reenviar devolve a mesma, inclusive quando os dois pedidos chegam juntos. */
    public TarefaResponse criar(UUID dono, TarefaRequest r) {
        if (r.pedidoId() == null) {
            throw invalido("pedidoId", "Informe o identificador do pedido.");
        }
        try {
            return transacao.execute(status -> tarefas.findByDonoIdAndPedidoId(dono, r.pedidoId())
                    .map(this::resposta)
                    .orElseGet(() -> {
                        Tarefa tarefa = new Tarefa(dono, r.pedidoId());
                        escrever(tarefa, r);
                        ligar(tarefa, r.alunoId(), r.inscricaoId());
                        return resposta(tarefas.saveAndFlush(tarefa));
                    }));
        } catch (DataIntegrityViolationException corrida) {
            return transacao.execute(status -> tarefas.findByDonoIdAndPedidoId(dono, r.pedidoId())
                    .map(this::resposta).orElseThrow(() -> corrida));
        }
    }

    @Transactional
    public TarefaResponse alterar(UUID dono, UUID id, TarefaRequest r) {
        Tarefa tarefa = tarefas.findByIdAndDonoId(id, dono).orElseThrow(TarefaService::naoEncontrada);
        if (r.versao() == null || !r.versao().equals(tarefa.getVersao())) {
            throw new ConflictException("Esta tarefa foi alterada em outra janela. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
        escrever(tarefa, r);
        // Vínculo oculto (sem acesso) chega como nulo e fica: ninguém tira o que não vê.
        boolean manterOculto = r.alunoId() == null && r.inscricaoId() == null && oculto(tarefa);
        boolean mesmo = Objects.equals(r.alunoId(), tarefa.getAlunoId()) && Objects.equals(r.inscricaoId(), tarefa.getInscricaoId());
        if (!manterOculto && !mesmo) {
            ligar(tarefa, r.alunoId(), r.inscricaoId());
        }
        return resposta(tarefas.saveAndFlush(tarefa));
    }

    /**
     * Idempotente. Se repete, nasce a próxima, uma vez só por origem. O aluno é travado ANTES da tarefa (a ordem da
     * anonimização): sem isso a próxima podia nascer enquanto ela apagava as dele.
     */
    @Transactional
    public TarefaResponse concluir(UUID dono, UUID id) {
        var aluno = tarefas.alunoDaTarefa(id, dono);
        aluno.ifPresent(alunos::buscarParaAlterar);
        Tarefa tarefa = tarefas.travar(id, dono).orElseThrow(TarefaService::naoEncontrada);
        // Religada a outro aluno entre a leitura e a trava: a próxima nasceria sem ele travado.
        if (!aluno.equals(tarefas.alunoDaTarefa(id, dono))) {
            throw new ConflictException("Esta tarefa foi alterada em outra janela. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
        if (tarefa.getConcluidaEm() == null) {
            tarefa.concluir(Instant.now().truncatedTo(ChronoUnit.MICROS));
            if (tarefa.getRepeticao() != Repeticao.NUNCA && tarefas.findByDonoIdAndGeradaDeId(dono, id).isEmpty()) {
                tarefas.save(tarefa.seguinte(tarefa.getConcluidaEm()));
            }
            tarefas.flush();
        }
        return resposta(tarefa);
    }

    /** O "Desfazer": idempotente, e leva junto a próxima que nasceu da conclusão, se ninguém mexeu nela. */
    @Transactional
    public TarefaResponse reabrir(UUID dono, UUID id) {
        Tarefa tarefa = tarefas.travar(id, dono).orElseThrow(TarefaService::naoEncontrada);
        if (tarefa.getConcluidaEm() != null) {
            tarefa.reabrir();
            tarefas.findByDonoIdAndGeradaDeId(dono, id).filter(Tarefa::intocada).ifPresent(tarefas::delete);
            tarefas.flush();
        }
        return resposta(tarefa);
    }

    @Transactional(readOnly = true)
    public List<TarefaExportada> exportar(UUID alunoId) {
        var autenticacao = SecurityContextHolder.getContext().getAuthentication();
        if (autenticacao == null || !(autenticacao.getPrincipal() instanceof UsuarioAutenticado eu)) return List.of();
        return tarefas.doDonoSobre(eu.usuarioId(), alunoId).stream()
                .map(t -> new TarefaExportada(t.getCriadaEm(), t.getTitulo(), t.getObservacao(), t.getData(), t.getHora(),
                        t.getRepeticao(), t.getConcluidaEm()))
                .toList();
    }

    /** Tudo é conferido aqui, antes do banco: o erro de CHECK do Postgres traria o texto da linha. */
    private void escrever(Tarefa tarefa, TarefaRequest r) {
        String titulo = r.titulo() == null ? "" : r.titulo().strip();
        if (titulo.isEmpty() || titulo.length() > TITULO_MAXIMO || titulo.indexOf('\0') >= 0) {
            throw invalido("titulo", "Escreva um título de até " + TITULO_MAXIMO + " caracteres.");
        }
        String observacao = r.observacao() == null || r.observacao().isBlank() ? null : r.observacao().strip();
        if (observacao != null && (observacao.length() > OBSERVACAO_MAXIMA || observacao.indexOf('\0') >= 0)) {
            throw invalido("observacao", "A observação vai até " + OBSERVACAO_MAXIMA + " caracteres.");
        }
        LocalDate data = r.data();
        if (data != null && (data.getYear() < 2000 || data.getYear() > 2100)) {
            throw invalido("data", "Informe uma data válida.");
        }
        LocalTime hora = r.hora() == null ? null : r.hora().truncatedTo(ChronoUnit.MINUTES);
        if (hora != null && data == null) {
            throw invalido("hora", "Escolha o dia para marcar a hora.");
        }
        Repeticao repeticao = r.repeticao() == null ? Repeticao.NUNCA : r.repeticao();
        if (repeticao != Repeticao.NUNCA && data == null) {
            throw invalido("repeticao", "Escolha o dia para repetir.");
        }
        Set<DayOfWeek> dias = new HashSet<>();
        if (r.diasDaSemana() != null) {
            r.diasDaSemana().stream().filter(Objects::nonNull).forEach(dias::add);
        }
        if (repeticao == Repeticao.SEMANAL && dias.isEmpty()) {
            throw invalido("diasDaSemana", "Escolha ao menos um dia da semana.");
        }
        tarefa.escrever(titulo, observacao, data, hora, repeticao, dias);
    }

    private void ligar(Tarefa tarefa, UUID alunoId, UUID inscricaoId) {
        if (alunoId != null && inscricaoId != null) {
            throw invalido("inscricaoId", "Escolha o aluno ou o interessado, não os dois.");
        }
        if (alunoId != null) {
            // Travado: a anonimização em curso apaga as tarefas dele, e esta não pode nascer depois.
            Aluno aluno = alunos.buscarParaAlterar(alunoId).filter(a -> AcessoAtual.pode("ALUNO_LER") && AlunosDoEscopo.alcanca(a))
                    .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
            if (aluno.isAnonimizado()) {
                throw new ConflictException("Este aluno foi anonimizado e não pode ganhar tarefas.", "ALUNO_ANONIMIZADO");
            }
        }
        if (inscricaoId != null) {
            Inscricao inscricao = inscricoes.findById(inscricaoId).filter(i -> AcessoAtual.pode("INSCRICAO_LER"))
                    .orElseThrow(() -> new NaoEncontradoException("Inscrição não encontrada."));
            if (inscricao.getAlunoId() != null && !escopo.alcancaTodos(List.of(inscricao.getAlunoId()))) {
                throw new NaoEncontradoException("Inscrição não encontrada.");
            }
        }
        tarefa.ligar(alunoId, inscricaoId);
    }

    private boolean oculto(Tarefa tarefa) {
        Pessoa pessoa = resposta(tarefa).pessoa();
        return pessoa != null && pessoa.id() == null;
    }

    private TarefaResponse resposta(Tarefa tarefa) {
        return respostas(List.of(tarefa)).getFirst();
    }

    /** Os nomes numa busca só por tipo, e apenas os que quem pede ainda alcança. */
    private List<TarefaResponse> respostas(List<Tarefa> lista) {
        Map<UUID, String> doAluno = nomesDosAlunos(lista.stream().map(Tarefa::getAlunoId).filter(Objects::nonNull)
                .collect(Collectors.toSet()));
        Map<UUID, String> doInteressado = nomesDosInteressados(lista.stream().map(Tarefa::getInscricaoId)
                .filter(Objects::nonNull).collect(Collectors.toSet()));
        return lista.stream().map(t -> {
            Pessoa pessoa = t.getAlunoId() != null ? pessoa(TipoDePessoa.ALUNO, t.getAlunoId(), doAluno)
                    : t.getInscricaoId() != null ? pessoa(TipoDePessoa.INTERESSADO, t.getInscricaoId(), doInteressado)
                    : null;
            return new TarefaResponse(t.getId(), t.getTitulo(), t.getObservacao(), t.getData(),
                    t.getHora() == null ? null : HORA.format(t.getHora()), t.getRepeticao(),
                    t.getDiasDaSemana().stream().sorted().toList(), pessoa, t.getConcluidaEm(), t.getVersao());
        }).toList();
    }

    private static Pessoa pessoa(TipoDePessoa tipo, UUID id, Map<UUID, String> nomes) {
        String nome = nomes.get(id);
        return new Pessoa(tipo, nome == null ? null : id, nome);
    }

    private Map<UUID, String> nomesDosAlunos(Set<UUID> ids) {
        if (ids.isEmpty() || !AcessoAtual.pode("ALUNO_LER")) return Map.of();
        return alunos.findAllById(ids).stream().filter(AlunosDoEscopo::alcanca)
                .collect(Collectors.toMap(Aluno::getId, Aluno::getNome));
    }

    private Map<UUID, String> nomesDosInteressados(Set<UUID> ids) {
        if (ids.isEmpty() || !AcessoAtual.pode("INSCRICAO_LER")) return Map.of();
        List<Inscricao> achadas = inscricoes.findAllById(ids);
        Set<UUID> alcancaveis = escopo.alcancaveis(achadas.stream().map(Inscricao::getAlunoId).filter(Objects::nonNull).toList());
        return achadas.stream().filter(i -> i.getAlunoId() == null || alcancaveis.contains(i.getAlunoId()))
                .collect(Collectors.toMap(Inscricao::getId, Inscricao::getNome));
    }

    private static NaoEncontradoException naoEncontrada() {
        return new NaoEncontradoException("Tarefa não encontrada.");
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException(mensagem, "TAREFA_INVALIDA", List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
