package br.com.treinos.api.marcacaodieta;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.LoteResponse;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ResultadoRegistro;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.Situacao;
import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.AlimentoMarcado;
import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.MarcacaoDoDia;
import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.MarcacoesDaDieta;
import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.RefeicaoDoDia;
import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.RegistroMarcacao;
import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.SubstitutoComido;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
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
 * Recebe o lote de dias marcados no aparelho (a mesma fila da água) e o grava de forma idempotente. Um registro ruim vira
 * {@code RECUSADO} com motivo curto, sem derrubar o lote e sem repetir o conteúdo (dado de dieta, nunca vai a log nem a
 * mensagem). A consultoria e o aluno vêm sempre da sessão; do cliente, só o id, o dia e o que foi marcado.
 *
 * <p>Não há conta aqui: kcal e macros são os do momento da marcação e a tela soma. O servidor só guarda e devolve.</p>
 */
@Service
public class MarcacaoDaDietaService {

    /** Fila offline atrasada: até 60 dias. A tela só oferece hoje e 6 dias para trás. */
    static final int DIAS_PARA_TRAS = 60;
    static final int MARCADOS_MAXIMO = 300;
    static final int REFEICOES_MAXIMO = 12;
    static final int ITENS_MAXIMO = 60;
    private static final int UID_MAXIMO = 64;
    private static final int PERIODO_MAXIMO_DIAS = 366;
    private static final BigDecimal VALOR_MAXIMO = BigDecimal.valueOf(99_999);
    private static final TypeReference<List<AlimentoMarcado>> MARCADOS = new TypeReference<>() { };
    private static final TypeReference<List<RefeicaoDoDia>> REFEICOES = new TypeReference<>() { };

    private final MarcacaoDaDietaUpsert upsert;
    private final MarcacaoDaDietaRepository registros;
    private final PreferenciaDeMarcacaoRepository preferencias;
    private final AlunoRepository alunos;
    private final JsonMapper json;

    public MarcacaoDaDietaService(MarcacaoDaDietaUpsert upsert, MarcacaoDaDietaRepository registros,
                                  PreferenciaDeMarcacaoRepository preferencias, AlunoRepository alunos, JsonMapper json) {
        this.upsert = upsert;
        this.registros = registros;
        this.preferencias = preferencias;
        this.alunos = alunos;
        this.json = json;
    }

    @Transactional
    public LoteResponse receber(UUID consultoriaId, UUID alunoId, List<RegistroMarcacao> lote) {
        Map<UUID, MarcacaoDaDietaUpsert.Chave> existentes = upsert.existentes(lote.stream()
                .map(RegistroMarcacao::id).filter(Objects::nonNull).distinct().toList());
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Instant limiteFuturo = Instant.now().plus(Duration.ofDays(2));
        List<ResultadoRegistro> resultados = new ArrayList<>();
        for (RegistroMarcacao r : lote) {
            String motivo = motivoParaRecusar(r, alunoId, existentes, hoje, limiteFuturo);
            if (motivo != null) {
                resultados.add(new ResultadoRegistro(r.id(), Situacao.RECUSADO, motivo));
                continue;
            }
            boolean gravou = upsert.gravar(r.id(), consultoriaId, alunoId, r.data(), json.writeValueAsString(r.marcados()),
                    json.writeValueAsString(r.refeicoes()), r.alteradoNoAparelhoEm());
            existentes.putIfAbsent(r.id(), new MarcacaoDaDietaUpsert.Chave(alunoId, r.data()));
            resultados.add(new ResultadoRegistro(r.id(), gravou ? Situacao.ACEITO : Situacao.IGNORADO_ANTIGO, null));
        }
        return new LoteResponse(resultados);
    }

    /** Liga ou desliga "Marcar alimentos da dieta". O último a chegar vence; um envio antigo é ignorado sem erro. */
    @Transactional
    public void definirPreferencia(UUID consultoriaId, UUID alunoId, boolean ativa, Instant alteradoNoAparelhoEm) {
        if (alteradoNoAparelhoEm.isAfter(Instant.now().plus(Duration.ofDays(2)))) {
            throw new BadRequestException("Horário do aparelho inválido.");
        }
        upsert.gravarPreferencia(consultoriaId, alunoId, ativa, alteradoNoAparelhoEm);
    }

    /** A marcação do próprio aluno (da sessão) no período. */
    @Transactional(readOnly = true)
    public MarcacoesDaDieta doAlunoDaSessao(UUID alunoId, LocalDate de, LocalDate ate) {
        return montar(alunoId, de, ate);
    }

    /** A marcação de um aluno, vista pela equipe. Aluno de outra consultoria = 404. */
    @Transactional(readOnly = true)
    public MarcacoesDaDieta doAluno(UUID alunoId, LocalDate de, LocalDate ate) {
        exigirAluno(alunoId);
        return montar(alunoId, de, ate);
    }

    /** Exportação de dados: tudo, sem o limite de período das telas. Quem chama confere as permissões. */
    @Transactional(readOnly = true)
    public List<MarcacaoDoDia> completoDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        return carregar(alunoId, LocalDate.of(2000, 1, 1), LocalDate.now(Fuso.BRASILIA).plusDays(1));
    }

    /** Anonimização e "Excluir minha conta": roda dentro da transação de quem chama. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        upsert.apagarDoAluno(consultoriaId, alunoId);
    }

    private MarcacoesDaDieta montar(UUID alunoId, LocalDate de, LocalDate ate) {
        LocalDate fim = ate == null ? LocalDate.now(Fuso.BRASILIA) : ate;
        LocalDate inicio = de == null ? fim.minusDays(6) : de;
        if (inicio.isAfter(fim) || ChronoUnit.DAYS.between(inicio, fim) > PERIODO_MAXIMO_DIAS) {
            throw new BadRequestException("Período inválido (até 1 ano).");
        }
        boolean ativa = preferencias.findById(alunoId).map(PreferenciaDeMarcacao::isAtiva).orElse(true);
        return new MarcacoesDaDieta(ativa, carregar(alunoId, inicio, fim));
    }

    private List<MarcacaoDoDia> carregar(UUID alunoId, LocalDate inicio, LocalDate fim) {
        return registros.findByAlunoIdAndDataBetweenOrderByDataDesc(alunoId, inicio, fim).stream()
                .map(r -> new MarcacaoDoDia(r.getData(), json.readValue(r.getMarcados(), MARCADOS),
                        json.readValue(r.getRefeicoes(), REFEICOES)))
                .toList();
    }

    private void exigirAluno(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId), () -> new NaoEncontradoException("Aluno não encontrado."));
    }

    /** Motivos fixos: nunca repetem o que o aluno comeu. */
    private static String motivoParaRecusar(RegistroMarcacao r, UUID alunoId, Map<UUID, MarcacaoDaDietaUpsert.Chave> existentes,
                                            LocalDate hoje, Instant limiteFuturo) {
        if (r.id() == null || r.data() == null || r.marcados() == null || r.refeicoes() == null
                || r.alteradoNoAparelhoEm() == null) {
            return "Registro incompleto.";
        }
        if (r.marcados().size() > MARCADOS_MAXIMO) {
            return "Alimentos marcados demais (até " + MARCADOS_MAXIMO + " por dia).";
        }
        String motivoDosMarcados = motivoDosMarcados(r.marcados());
        if (motivoDosMarcados != null) {
            return motivoDosMarcados;
        }
        if (!refeicoesValidas(r.refeicoes())) {
            return "Refeições fora do aceito (até " + REFEICOES_MAXIMO + ", com 0 a " + ITENS_MAXIMO + " itens).";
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
        MarcacaoDaDietaUpsert.Chave existente = existentes.get(r.id());
        if (existente != null && !existente.equals(new MarcacaoDaDietaUpsert.Chave(alunoId, r.data()))) {
            return "Identificador já usado por outro registro.";
        }
        return null;
    }

    private static String motivoDosMarcados(List<AlimentoMarcado> marcados) {
        Set<List<String>> vistos = new HashSet<>();
        for (AlimentoMarcado m : marcados) {
            if (m == null || !uidValido(m.refeicaoUid()) || !uidValido(m.opcaoUid()) || !uidValido(m.itemUid())) {
                return "Registro incompleto.";
            }
            if (!valorValido(m.kcal()) || !valorValido(m.proteina()) || !valorValido(m.carboidrato())
                    || !valorValido(m.gordura()) || !substitutoValido(m.substituto())) {
                return "Valor de alimento marcado fora do aceito.";
            }
            if (!vistos.add(List.of(m.refeicaoUid(), m.opcaoUid(), m.itemUid()))) {
                return "Alimento marcado repetido no dia.";
            }
        }
        return null;
    }

    private static boolean refeicoesValidas(List<RefeicaoDoDia> refeicoes) {
        if (refeicoes.size() > REFEICOES_MAXIMO) {
            return false;
        }
        for (RefeicaoDoDia f : refeicoes) {
            if (f == null || !uidValido(f.uid()) || f.nome() == null || f.nome().length() > 120
                    || f.itens() == null || f.itens() < 0 || f.itens() > ITENS_MAXIMO) {
                return false;
            }
        }
        return true;
    }

    private static boolean substitutoValido(SubstitutoComido s) {
        return s == null || (s.nome() != null && !s.nome().isBlank() && s.nome().length() <= 120
                && s.unidade() != null && s.unidade().length() <= 5
                && (s.quantidade() == null || s.quantidade().signum() >= 0) && valorValido(s.kcal()));
    }

    private static boolean uidValido(String uid) {
        return uid != null && !uid.isEmpty() && uid.length() <= UID_MAXIMO;
    }

    private static boolean valorValido(BigDecimal v) {
        return v == null || (v.signum() >= 0 && v.compareTo(VALOR_MAXIMO) <= 0);
    }
}
