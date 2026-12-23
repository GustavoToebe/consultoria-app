package br.com.treinos.api.agua;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.gamificacao.AtividadeDoAluno;
import org.springframework.context.ApplicationEventPublisher;
import br.com.treinos.api.agua.AguaDoDiaDtos.AguaRegistrada;
import br.com.treinos.api.agua.AguaDoDiaDtos.ItemDeAgua;
import br.com.treinos.api.agua.AguaDoDiaDtos.PreferenciaRequest;
import br.com.treinos.api.agua.AguaDoDiaDtos.PreferenciaResposta;
import br.com.treinos.api.agua.AguaDoDiaDtos.Recipiente;
import br.com.treinos.api.agua.AguaDoDiaDtos.RegistroAgua;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.LoteResponse;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ResultadoRegistro;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.Situacao;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Recebe o lote de água marcada no aparelho (a mesma fila das séries e da mobilidade) e o grava de forma idempotente. Um
 * registro ruim vira {@code RECUSADO} com motivo fixo (nunca repete o que o aluno mandou), sem derrubar o lote, e só sai na
 * resposta (nada recusado é guardado). A consultoria e o aluno vêm sempre da sessão; do cliente, só o id, o dia, as marcações
 * e os mililitros. Guarda também os recipientes e a meta própria do aluno (a preferência).
 *
 * <p>O servidor não decide qual meta vale: a "Água por dia" é da dieta, a meta do treinador no cadastro é do
 * {@link MetaDeAguaDoTreinadorService} (só lida aqui, em {@code metaDoTreinadorMl}) e a do aluno é a preferência; a tela compara.</p>
 */
@Service
public class AguaDoDiaService {

    /** Fila offline atrasada: até 60 dias. A tela só oferece hoje e 6 dias para trás. */
    static final int DIAS_PARA_TRAS = 60;
    static final int AGUA_MAXIMA_ML = 20_000;
    static final int MARCACOES_MAXIMO = 100;
    static final int MARCACAO_MAXIMA_ML = 5_000;
    static final int RECIPIENTES_MAXIMO = 3;
    static final int RECIPIENTE_NOME_MAXIMO = 30;
    static final int RECIPIENTE_MAXIMO_ML = 5_000;
    static final int META_MINIMA_ML = 500;
    static final int META_MAXIMA_ML = 10_000;
    private static final int ID_MAXIMO = 64;
    private static final int PERIODO_MAXIMO_DIAS = 366;
    private static final TypeReference<List<ItemDeAgua>> ITENS = new TypeReference<>() { };
    private static final TypeReference<List<Recipiente>> RECIPIENTES = new TypeReference<>() { };
    /** Padrão de fábrica de quem nunca configurou: "Copo · 250 ml" e "Garrafa · 500 ml". Os ids são fixos, o aparelho os devolve ao editar. */
    static final PreferenciaResposta FABRICA = new PreferenciaResposta(
            List.of(new Recipiente("padrao-copo", "Copo", 250), new Recipiente("padrao-garrafa", "Garrafa", 500)), null, null);

    private final AguaDoDiaUpsert upsert;
    private final AguaDoDiaRepository registros;
    private final PreferenciaDeAguaRepository preferencias;
    private final MetaDeAguaDoAlunoRepository metasDoTreinador;
    private final AlunoRepository alunos;
    private final JsonMapper json;

    private final ApplicationEventPublisher eventos;

    public AguaDoDiaService(AguaDoDiaUpsert upsert, AguaDoDiaRepository registros, PreferenciaDeAguaRepository preferencias,
                            MetaDeAguaDoAlunoRepository metasDoTreinador, AlunoRepository alunos, JsonMapper json, ApplicationEventPublisher eventos) {
        this.eventos = eventos;
        this.upsert = upsert;
        this.registros = registros;
        this.preferencias = preferencias;
        this.metasDoTreinador = metasDoTreinador;
        this.alunos = alunos;
        this.json = json;
    }

    @Transactional
    public LoteResponse receber(UUID consultoriaId, UUID alunoId, List<RegistroAgua> lote) {
        Map<UUID, AguaDoDiaUpsert.Chave> existentes = upsert.existentes(lote.stream()
                .map(RegistroAgua::id).filter(Objects::nonNull).distinct().toList());
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Instant limiteFuturo = Instant.now().plus(Duration.ofDays(2));
        List<ResultadoRegistro> resultados = new ArrayList<>();
        for (RegistroAgua r : lote) {
            String motivo = motivoParaRecusar(r, alunoId, existentes, hoje, limiteFuturo);
            if (motivo != null) {
                resultados.add(new ResultadoRegistro(r.id(), Situacao.RECUSADO, motivo));
                continue;
            }
            // Com marcações, o total é a soma delas; sem (aparelho só com o total), vale o aguaMl e as marcações guardadas ficam.
            int total = r.registros() == null ? r.aguaMl() : soma(r.registros());
            String registrosJson = r.registros() == null ? null : json.writeValueAsString(r.registros());
            boolean gravou = upsert.gravar(r.id(), consultoriaId, alunoId, r.data(), total, registrosJson, r.alteradoNoAparelhoEm());
            existentes.putIfAbsent(r.id(), new AguaDoDiaUpsert.Chave(alunoId, r.data()));
            resultados.add(new ResultadoRegistro(r.id(), gravou ? Situacao.ACEITO : Situacao.IGNORADO_ANTIGO, null));
        }
        eventos.publishEvent(new AtividadeDoAluno(consultoriaId, alunoId));
        return new LoteResponse(resultados);
    }

    /** Os recipientes e a meta do aluno da sessão (mais a do treinador, só leitura); sem preferência gravada, o padrão de fábrica. */
    @Transactional(readOnly = true)
    public PreferenciaResposta preferenciaDoAluno(UUID alunoId) {
        PreferenciaResposta propria = preferencias.findById(alunoId).map(this::resposta).orElse(FABRICA);
        return comMetaDoTreinador(propria, alunoId);
    }

    /** Grava os recipientes e a meta. O último a chegar vence; um envio antigo é ignorado sem erro. Recusa com 400 e motivo fixo. */
    @Transactional
    public void definirPreferencia(UUID consultoriaId, UUID alunoId, PreferenciaRequest pedido) {
        if (pedido.alteradoNoAparelhoEm().isAfter(Instant.now().plus(Duration.ofDays(2)))) {
            throw new BadRequestException("Horário do aparelho inválido.");
        }
        List<Recipiente> limpos = recipientesValidos(pedido.recipientes());
        Integer meta = pedido.metaMl();
        if (meta != null && (meta < META_MINIMA_ML || meta > META_MAXIMA_ML)) {
            throw new BadRequestException("Meta de água fora do aceito (500 ml a 10 L).");
        }
        upsert.gravarPreferencia(consultoriaId, alunoId, json.writeValueAsString(limpos), meta, pedido.alteradoNoAparelhoEm());
    }

    /** A água do próprio aluno (da sessão) no período. */
    @Transactional(readOnly = true)
    public List<AguaRegistrada> doAlunoDaSessao(UUID alunoId, LocalDate de, LocalDate ate) {
        return montar(alunoId, de, ate);
    }

    /** A água de um aluno, vista pela equipe. Aluno de outra consultoria = 404. */
    @Transactional(readOnly = true)
    public List<AguaRegistrada> doAluno(UUID alunoId, LocalDate de, LocalDate ate) {
        exigirAluno(alunoId);
        return montar(alunoId, de, ate);
    }

    /** Exportação de dados: tudo, sem o limite de período das telas. Quem chama confere as permissões. */
    @Transactional(readOnly = true)
    public List<AguaRegistrada> completoDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        return carregar(alunoId, LocalDate.of(2000, 1, 1), LocalDate.now(Fuso.BRASILIA).plusDays(1));
    }

    /**
     * Exportação: a preferência só existe se o aluno a gravou ou se o treinador definiu uma meta (o padrão de fábrica não é dado
     * dele). Quem chama confere as permissões.
     */
    @Transactional(readOnly = true)
    public List<PreferenciaResposta> preferenciaParaExportar(UUID alunoId) {
        exigirAluno(alunoId);
        var propria = preferencias.findById(alunoId).map(this::resposta);
        var daEquipe = metasDoTreinador.findById(alunoId);
        if (propria.isEmpty() && daEquipe.isEmpty()) {
            return List.of();
        }
        // Só a meta do treinador gravada: o padrão de fábrica dos recipientes não é dado do aluno e não sai na exportação.
        return List.of(comMetaDoTreinador(propria.orElse(new PreferenciaResposta(List.of(), null, null)), alunoId));
    }

    /** Anonimização e "Excluir minha conta": roda dentro da transação de quem chama. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        upsert.apagarDoAluno(consultoriaId, alunoId);
    }

    private PreferenciaResposta resposta(PreferenciaDeAgua p) {
        return new PreferenciaResposta(json.readValue(p.getRecipientes(), RECIPIENTES), p.getMetaMl(), null);
    }

    private PreferenciaResposta comMetaDoTreinador(PreferenciaResposta p, UUID alunoId) {
        Integer meta = metasDoTreinador.findById(alunoId).map(MetaDeAguaDoAluno::getMetaMl).orElse(null);
        return new PreferenciaResposta(p.recipientes(), p.metaMl(), meta);
    }

    private List<AguaRegistrada> montar(UUID alunoId, LocalDate de, LocalDate ate) {
        LocalDate fim = ate == null ? LocalDate.now(Fuso.BRASILIA) : ate;
        LocalDate inicio = de == null ? fim.minusDays(6) : de;
        if (inicio.isAfter(fim) || ChronoUnit.DAYS.between(inicio, fim) > PERIODO_MAXIMO_DIAS) {
            throw new BadRequestException("Período inválido (até 1 ano).");
        }
        return carregar(alunoId, inicio, fim);
    }

    private List<AguaRegistrada> carregar(UUID alunoId, LocalDate inicio, LocalDate fim) {
        return registros.findByAlunoIdAndDataBetweenOrderByDataDesc(alunoId, inicio, fim).stream()
                .map(r -> new AguaRegistrada(r.getData(), r.getAguaMl(), json.readValue(r.getRegistros(), ITENS)))
                .toList();
    }

    private void exigirAluno(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId), () -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private static int soma(List<ItemDeAgua> itens) {
        return itens.stream().mapToInt(ItemDeAgua::ml).sum();
    }

    /** Lista de recipientes limpa (nome aparado) ou 400 com motivo fixo; nunca repete o nome recebido. */
    private static List<Recipiente> recipientesValidos(List<Recipiente> recebidos) {
        if (recebidos.size() > RECIPIENTES_MAXIMO) {
            throw new BadRequestException("Recipientes demais (até " + RECIPIENTES_MAXIMO + ").");
        }
        Set<String> ids = new HashSet<>();
        List<Recipiente> limpos = new ArrayList<>();
        for (Recipiente r : recebidos) {
            if (r == null || !idValido(r.id()) || !ids.add(r.id())) {
                throw new BadRequestException("Recipiente sem identificador ou repetido.");
            }
            String nome = r.nome() == null ? "" : r.nome().strip();
            if (nome.isEmpty() || nome.length() > RECIPIENTE_NOME_MAXIMO || nome.codePoints().anyMatch(Character::isISOControl)) {
                throw new BadRequestException("Nome do recipiente fora do aceito (1 a " + RECIPIENTE_NOME_MAXIMO + " caracteres).");
            }
            if (r.ml() == null || r.ml() < 1 || r.ml() > RECIPIENTE_MAXIMO_ML) {
                throw new BadRequestException("Tamanho do recipiente fora do aceito (1 ml a 5 L).");
            }
            limpos.add(new Recipiente(r.id(), nome, r.ml()));
        }
        return limpos;
    }

    private static boolean idValido(String id) {
        return id != null && !id.isBlank() && id.length() <= ID_MAXIMO;
    }

    /** Motivos fixos: nunca repetem o que o aluno enviou. */
    private static String motivoParaRecusar(RegistroAgua r, UUID alunoId, Map<UUID, AguaDoDiaUpsert.Chave> existentes,
                                            LocalDate hoje, Instant limiteFuturo) {
        if (r.id() == null || r.data() == null || (r.aguaMl() == null && r.registros() == null)
                || r.alteradoNoAparelhoEm() == null) {
            return "Registro incompleto.";
        }
        if (r.registros() != null) {
            String motivo = motivoDasMarcacoes(r.registros(), r.aguaMl());
            if (motivo != null) {
                return motivo;
            }
        } else if (r.aguaMl() < 0 || r.aguaMl() > AGUA_MAXIMA_ML) {
            return "Quantidade de água fora do aceito (0 a 20 L).";
        }
        if (r.data().isAfter(hoje)) {
            return "Dia que ainda não chegou.";
        }
        if (r.data().isBefore(hoje.minusDays(DIAS_PARA_TRAS))) {
            return "Data fora do período aceito (até 60 dias para trás).";
        }
        if (r.alteradoNoAparelhoEm().isAfter(limiteFuturo)) {
            return "Horário do aparelho inválido.";
        }
        AguaDoDiaUpsert.Chave existente = existentes.get(r.id());
        if (existente != null && !existente.equals(new AguaDoDiaUpsert.Chave(alunoId, r.data()))) {
            return "Identificador já usado por outro registro.";
        }
        return null;
    }

    private static String motivoDasMarcacoes(List<ItemDeAgua> itens, Integer aguaMlEnviado) {
        if (itens.size() > MARCACOES_MAXIMO) {
            return "Marcações demais no dia (até " + MARCACOES_MAXIMO + ").";
        }
        Set<String> ids = new HashSet<>();
        long total = 0;
        for (ItemDeAgua i : itens) {
            if (i == null || !idValido(i.id()) || i.hora() == null || i.ml() == null) {
                return "Registro incompleto.";
            }
            if (i.ml() < 1 || i.ml() > MARCACAO_MAXIMA_ML) {
                return "Quantidade de uma marcação fora do aceito (1 ml a 5 L).";
            }
            if (!ids.add(i.id())) {
                return "Marcação repetida no dia.";
            }
            total += i.ml();
        }
        if (total > AGUA_MAXIMA_ML) {
            return "Quantidade de água fora do aceito (0 a 20 L).";
        }
        if (aguaMlEnviado != null && aguaMlEnviado != total) {
            return "O total do dia não bate com a soma das marcações.";
        }
        return null;
    }
}
