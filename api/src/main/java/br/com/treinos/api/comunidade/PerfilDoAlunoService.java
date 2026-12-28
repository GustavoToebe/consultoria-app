package br.com.treinos.api.comunidade;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.gamificacao.ConquistaAluno;
import br.com.treinos.api.gamificacao.ConquistaAlunoRepository;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.Familia;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ConquistaResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.PerfilPreferenciasRequest;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.PerfilPreferenciasResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.PerfilRecordesResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.RecordeDisponivel;
import br.com.treinos.api.recordes.RecordesService;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Preferências do próprio perfil na comunidade (V070; plano {@code perfil-estilo-steam}, passo 3): reservar o perfil, até 4
 * destaques (só tipos de conquista que o aluno já ganhou, com ordem), até 3 recordes em destaque, cor e moldura. Sempre o
 * aluno da sessão. Nada daqui vai
 * a log, auditoria ou mensagem de erro: a auditoria leva resumo fixo e só sai quando algo muda.
 */
@Service
public class PerfilDoAlunoService {

    static final int MAXIMO_DE_DESTAQUES = 4;
    /** Resumo fixo: nunca os valores escolhidos. */
    static final String RESUMO_ALTERADO = "O aluno alterou as preferências do próprio perfil na comunidade.";

    private final AlunoRepository alunos;
    private final ConquistaAlunoRepository conquistas;
    private final Auditoria auditoria;
    private final RecordesService recordes;
    private final ExercicioRepository exercicios;

    public PerfilDoAlunoService(AlunoRepository alunos, ConquistaAlunoRepository conquistas,
                                Auditoria auditoria, RecordesService recordes, ExercicioRepository exercicios) {
        this.alunos = alunos;
        this.conquistas = conquistas;
        this.auditoria = auditoria;
        this.recordes = recordes;
        this.exercicios = exercicios;
    }

    @Transactional(readOnly = true)
    public PerfilRecordesResponse obterRecordes(UsuarioAutenticado eu) {
        Aluno aluno = alunos.findById(AlunoAppService.alunoDaSessao(eu))
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        return respostaDosRecordes(aluno, recordesDe(aluno.getId()));
    }

    /** Substitui os recordes em destaque. 422 {@code PERFIL_INVALIDO} no campo {@code exercicios}. */
    @Transactional
    public PerfilRecordesResponse alterarRecordes(UsuarioAutenticado eu, List<UUID> pedidos) {
        Aluno aluno = alunos.buscarParaAlterar(AlunoAppService.alunoDaSessao(eu))
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        List<UUID> lista = pedidos == null ? List.of() : pedidos;
        List<RecordeDisponivel> opcoes = recordesDe(aluno.getId());
        Set<UUID> comRecorde = opcoes.stream().map(RecordeDisponivel::exercicioId).collect(Collectors.toSet());
        String erro = lista.size() > RegrasDoPerfil.MAXIMO_DE_MAIS_FORTES
                ? "Escolha no máximo " + RegrasDoPerfil.MAXIMO_DE_MAIS_FORTES + " recordes."
                : lista.stream().distinct().count() != lista.size() ? "Não repita um exercício."
                : !lista.stream().allMatch(id -> id != null && comRecorde.contains(id))
                ? "Só dá para destacar um exercício em que você já tem recorde." : null;
        if (erro != null) {
            throw new ValidacaoException("Confira o perfil.", "PERFIL_INVALIDO", List.of(new ApiError.FieldError("exercicios", erro)));
        }
        if (!lista.equals(aluno.getPerfilRecordes())) {
            aluno.definirPerfilRecordes(lista);
            auditoria.registrarEvento("ALUNO_PERFIL_COMUNIDADE_ALTERADO", "ALUNO", aluno.getId(), RESUMO_ALTERADO);
        }
        return respostaDosRecordes(aluno, opcoes);
    }

    /**
     * Os recordes de carga do aluno com o nome, da maior para a menor; exercício que sumiu da biblioteca fica de fora em vez de
     * aparecer sem nome. Lê o histórico de séries uma vez.
     */
    @Transactional(readOnly = true)
    public List<RecordeDisponivel> recordesDe(UUID alunoId) {
        List<RecordesService.MaiorCarga> maiores = recordes.maioresCargas(alunoId, Integer.MAX_VALUE);
        Map<UUID, String> nomes = exercicios.findAllById(maiores.stream().map(RecordesService.MaiorCarga::exercicioId).toList())
                .stream().collect(Collectors.toMap(Exercicio::getId, Exercicio::getNome));
        return maiores.stream().filter(m -> nomes.containsKey(m.exercicioId()))
                .map(m -> new RecordeDisponivel(m.exercicioId(), nomes.get(m.exercicioId()), m.carga())).toList();
    }

    private static PerfilRecordesResponse respostaDosRecordes(Aluno aluno, List<RecordeDisponivel> opcoes) {
        Set<UUID> comRecorde = opcoes.stream().map(RecordeDisponivel::exercicioId).collect(Collectors.toSet());
        // Só os ainda válidos: reenviar o que se leu nunca dá 422.
        return new PerfilRecordesResponse(aluno.getPerfilRecordes().stream().filter(comRecorde::contains).toList(), opcoes);
    }

    /** Leitura pura: as opções de destaque são os emblemas já ganhos (quem grava é a gamificação), sem a família Diário. */
    @Transactional(readOnly = true)
    public PerfilPreferenciasResponse obter(UsuarioAutenticado eu) {
        Aluno aluno = alunos.findById(AlunoAppService.alunoDaSessao(eu))
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        return resposta(aluno);
    }

    /**
     * Substitui as quatro preferências. Erros: 422 {@code PERFIL_INVALIDO} com o
     * campo ({@code destaques}, {@code cor}, {@code moldura}) e mensagem fixa; anonimizado = 409 {@code ALUNO_ANONIMIZADO}.
     */
    @Transactional
    public PerfilPreferenciasResponse alterar(UsuarioAutenticado eu, PerfilPreferenciasRequest pedido) {
        Aluno aluno = alunos.buscarParaAlterar(AlunoAppService.alunoDaSessao(eu))
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        var erros = new ArrayList<ApiError.FieldError>();
        Boolean reservado = reservado(erros, pedido.perfilReservado());
        List<String> destaques = destaques(erros, pedido.destaques(), tiposGanhos(aluno));
        CorDoPerfil cor = escolha(erros, "cor", pedido.cor(), CorDoPerfil::ler, "Escolha uma das cores da lista.");
        MolduraDoPerfil moldura = escolha(erros, "moldura", pedido.moldura(), MolduraDoPerfil::ler,
                "Escolha uma das molduras da lista.");
        ExibicaoDoNome exibicao = exibicao(erros, pedido.exibicaoDoNome(), aluno.getExibicaoDoNome());
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira o perfil.", "PERFIL_INVALIDO", erros);
        }
        boolean mudou = !Objects.equals(reservado, aluno.getPerfilReservado())
                || !destaques.equals(aluno.getPerfilDestaques()) || cor != aluno.getPerfilCor() || moldura != aluno.getPerfilMoldura()
                || efetiva(exibicao) != efetiva(aluno.getExibicaoDoNome());
        if (mudou) {
            aluno.definirPerfil(reservado, destaques, cor, moldura);
            aluno.definirExibicaoDoNome(exibicao);
            auditoria.registrarEvento("ALUNO_PERFIL_COMUNIDADE_ALTERADO", "ALUNO", aluno.getId(), RESUMO_ALTERADO);
        }
        return resposta(aluno);
    }

    /** Ausente ou de outro tipo = 422 no campo; {@code null} explícito vale (volta à regra da idade). A mensagem não repete o valor. */
    private static Boolean reservado(List<ApiError.FieldError> erros, JsonNode valor) {
        if (valor != null && valor.isNull()) {
            return null;
        }
        if (valor == null || !valor.isBoolean()) {
            erros.add(new ApiError.FieldError("perfilReservado", "Informe se o perfil fica reservado (sim, não ou a regra da idade)."));
            return null;
        }
        return valor.asBoolean();
    }

    /**
     * Ausente = a escolha gravada fica; {@code null} explícito ou texto em branco = padrão (grava nulo); texto fora da lista ou de
     * outro tipo = erro no campo, sem repetir o valor.
     */
    private static ExibicaoDoNome exibicao(List<ApiError.FieldError> erros, JsonNode valor, ExibicaoDoNome atual) {
        if (valor == null) {
            return atual;
        }
        if (valor.isNull()) {
            return null;
        }
        return escolha(erros, "exibicaoDoNome", valor.isString() ? valor.asString() : "?", ExibicaoDoNome::ler,
                "Escolha uma das formas da lista.");
    }

    /** Nulo e {@code NOME} são a mesma coisa para quem vê: trocar de um para o outro não é mudança (nem auditoria). */
    private static ExibicaoDoNome efetiva(ExibicaoDoNome e) {
        return e == null ? ExibicaoDoNome.PADRAO : e;
    }

    private PerfilPreferenciasResponse resposta(Aluno aluno) {
        List<ConquistaAluno> ganhas = destacaveis(aluno);
        Set<String> tipos = ganhas.stream().map(ConquistaAluno::getTipo).collect(Collectors.toSet());
        // Conquista não se perde, mas o filtro protege de um destaque gravado com tipo que deixou de existir.
        List<String> destaques = aluno.getPerfilDestaques().stream().filter(tipos::contains).toList();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        return new PerfilPreferenciasResponse(aluno.getPerfilReservado(),
                RegrasDoPerfil.reservadoEfetivo(aluno.getPerfilReservado(), aluno.getDataNascimento(), hoje), destaques,
                (aluno.getPerfilCor() == null ? CorDoPerfil.PADRAO : aluno.getPerfilCor()).name(),
                (aluno.getPerfilMoldura() == null ? MolduraDoPerfil.PADRAO : aluno.getPerfilMoldura()).name(),
                ganhas.stream().map(c -> ConquistaResponse.de(c.getId(), Emblema.valueOf(c.getTipo()), c.getConquistadaEm())).toList(),
                efetiva(aluno.getExibicaoDoNome()).name());
    }

    private Set<String> tiposGanhos(Aluno aluno) {
        return destacaveis(aluno).stream().map(ConquistaAluno::getTipo).collect(Collectors.toSet());
    }

    private List<ConquistaAluno> destacaveis(Aluno aluno) {
        return conquistas.findByAlunoIdOrderByConquistadaEmDesc(aluno.getId()).stream()
                .filter(c -> Emblema.de(c.getTipo()).filter(e -> e.familia() != Familia.DIARIO).isPresent())
                .toList();
    }

    /** Até 4, sem repetir, cada um um emblema que o aluno já ganhou; a ordem do pedido é a gravada. */
    private static List<String> destaques(List<ApiError.FieldError> erros, List<String> pedidos, Set<String> ganhos) {
        List<String> lista = pedidos == null ? List.of() : pedidos;
        if (lista.size() > MAXIMO_DE_DESTAQUES) {
            erros.add(new ApiError.FieldError("destaques", "Escolha no máximo " + MAXIMO_DE_DESTAQUES + " destaques."));
            return List.of();
        }
        if (lista.stream().distinct().count() != lista.size()) {
            erros.add(new ApiError.FieldError("destaques", "Não repita um destaque."));
            return List.of();
        }
        for (String tipo : lista) {
            if (tipo == null || !ganhos.contains(tipo)) {
                erros.add(new ApiError.FieldError("destaques", "Só dá para destacar uma conquista que você já ganhou."));
                return List.of();
            }
        }
        return List.copyOf(lista);
    }

    /** Nulo ou em branco = padrão (grava nulo); texto fora da lista = erro no campo, sem repetir o valor. */
    private static <E> E escolha(List<ApiError.FieldError> erros, String campo, String texto,
                                 java.util.function.Function<String, E> ler, String mensagem) {
        if (texto == null || texto.isBlank()) {
            return null;
        }
        E valor = ler.apply(texto);
        if (valor == null) {
            erros.add(new ApiError.FieldError(campo, mensagem));
        }
        return valor;
    }
}
