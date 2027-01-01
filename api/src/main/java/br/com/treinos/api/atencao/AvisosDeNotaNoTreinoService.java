package br.com.treinos.api.atencao;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.atencao.AvisosDeNotaNoTreinoDtos.Aviso;
import br.com.treinos.api.atencao.AvisosDeNotaNoTreinoDtos.Avisos;
import br.com.treinos.api.atencao.AvisosDeNotaNoTreinoDtos.Marcadas;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoVersao;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Os avisos de nota no treino para o treinador (D7): dos últimos {@value #DIAS} dias, de alunos ativos, até {@value #LIMITE}, os
 * não vistos com dor primeiro, depois os outros não vistos e por fim os vistos, cada grupo do mais novo ao mais antigo: o aluno, o exercício, a sessão, as datas e, só com {@code ALUNO_SENSIVEL_LER}, um trecho curto da nota
 * (D7, 07/12). O nome do exercício sai da versão do plano em que a nota foi escrita (o da alternativa, se o aluno trocou), como no
 * resto das notas.
 */
@Service
public class AvisosDeNotaNoTreinoService {

    static final int DIAS = 14;
    static final int LIMITE = 50;
    static final int TRECHO = 80;
    private static final Pattern ESPACOS = Pattern.compile("\\s+", Pattern.UNICODE_CHARACTER_CLASS);

    private final AvisoNotaNoTreinoRepository avisos;
    private final PlanoTreinoVersaoRepository versoes;
    private final JsonMapper json;
    private final Auditoria auditoria;
    private final AlunosDoEscopo escopo;

    public AvisosDeNotaNoTreinoService(AvisoNotaNoTreinoRepository avisos, PlanoTreinoVersaoRepository versoes, JsonMapper json,
                                       Auditoria auditoria, AlunosDoEscopo escopo) {
        this.avisos = avisos;
        this.versoes = versoes;
        this.json = json;
        this.auditoria = auditoria;
        this.escopo = escopo;
    }

    /**
     * "Marcar como vista": vale para a equipe toda (o aviso tem um só {@code visto_em}) e guarda quem deu. Idempotente: o primeiro
     * "visto" fica. Aviso de outra consultoria ou inexistente = 404. Não auditado (um toque por nota, como o "Visto" do treino).
     */
    @Transactional
    public void marcarVista(UUID id, UUID usuarioId) {
        exigir(id);
        avisos.marcarVisto(id, TenantContext.get(), usuarioId, agora());
    }

    /** Desfaz o "visto" (o "Desfazer" do aviso rápido). Sem marca, nada muda; aviso de outra consultoria = 404. */
    @Transactional
    public void desmarcarVista(UUID id) {
        exigir(id);
        avisos.desmarcarVisto(id, TenantContext.get());
    }

    /**
     * "Marcar todas como vistas": os avisos que a tela mostra. Um id que não é desta consultoria derruba o pedido inteiro com 404
     * (nada é marcado), para não vazar nem marcar parcial; com a trava "só os próprios alunos", um aviso de aluno de outro responsável
     * também (mesmo 404, antes de qualquer escrita). Nota que menciona dor no texto inteiro ({@link DorNaNota}) não é marcada e volta em
     * {@code mantidasPorDor}, mesmo que a tela a tenha mandado. Auditado: só a contagem, nunca texto, aluno nem ids.
     */
    @Transactional
    public Marcadas marcarVistas(java.util.Collection<UUID> ids, UUID usuarioId) {
        Set<UUID> unicos = new HashSet<>(ids);
        List<UUID> alunos = avisos.alunosDosAvisos(unicos);
        if (alunos.size() != unicos.size() || !escopo.alcancaTodos(alunos)) {
            throw new NaoEncontradoException("Nota não encontrada.");
        }
        List<UUID> comDor = avisos.textosDosAvisos(unicos).stream().filter(t -> DorNaNota.menciona(t.texto()))
                .map(AvisoNotaNoTreinoRepository.TextoDoAviso::id).toList();
        comDor.forEach(unicos::remove);
        int marcadas = unicos.isEmpty() ? 0 : avisos.marcarVistos(unicos, TenantContext.get(), usuarioId, agora());
        if (marcadas > 0) {
            auditoria.registrarEvento("NOTAS_MARCADAS_VISTAS", "NOTA_NO_TREINO", null, "Marcou " + marcadas + " notas para ver como vistas.");
        }
        return new Marcadas(marcadas, comDor);
    }

    private void exigir(UUID id) {
        if (avisos.contarDaConsultoria(Set.of(id)) == 0) {
            throw new NaoEncontradoException("Nota não encontrada.");
        }
    }

    /** Microssegundos, a precisão do timestamptz (o mesmo instante na resposta e no banco). */
    private static Instant agora() {
        return Instant.now().truncatedTo(ChronoUnit.MICROS);
    }

    /**
     * {@code responsavelId} nulo = todos os alunos ativos da consultoria; senão só os dele. {@code dias} é o filtro "Período": só
     * encurta a janela (fora de 1 a {@value #DIAS} = 400), e o total para ver segue a janela pedida.
     */
    @Transactional(readOnly = true)
    public Avisos listar(UUID responsavelId, int dias) {
        if (dias < 1 || dias > DIAS) {
            throw new BadRequestException("Escolha de 1 a " + DIAS + " dias.", "DIAS_INVALIDOS");
        }
        Instant desde = Instant.now().minus(dias, ChronoUnit.DAYS);
        boolean comTexto = AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        // shortcut: lê a janela inteira (com o texto) e classifica aqui; se o volume pesar, gravar "dor" na nota e ordenar no banco.
        List<AvisoNotaNoTreinoRepository.Linha> daJanela = avisos.daJanela(desde, responsavelId, comTexto);
        Set<UUID> comDor = daJanela.stream().filter(l -> DorNaNota.menciona(l.texto()))
                .map(AvisoNotaNoTreinoRepository.Linha::id).collect(Collectors.toSet());
        int totalParaVer = (int) daJanela.stream().filter(l -> l.vistoEm() == null).count();
        // Ordem estável: a consulta já vem do mais novo ao mais antigo; antes do corte, não visto com dor, não visto, visto.
        List<AvisoNotaNoTreinoRepository.Linha> linhas = daJanela.stream()
                .sorted(Comparator.comparingInt(l -> l.vistoEm() != null ? 2 : comDor.contains(l.id()) ? 0 : 1)).limit(LIMITE).toList();
        Map<UUID, Map<UUID, ConteudoTreino.ExercicioPlano>> porVersao = exerciciosDasVersoes(
                new HashSet<>(linhas.stream().map(AvisoNotaNoTreinoRepository.Linha::planoVersaoId).toList()));
        return new Avisos(linhas.stream().map(l -> new Aviso(l.id(), l.alunoId(), l.alunoNome(),
                nomeDoExercicio(porVersao.get(l.planoVersaoId()), l.exercicioUid(), l.exercicioId()), l.exercicioUid(), l.sessaoUid(),
                l.data(), l.criadoEm(), l.vistoEm(), l.vistoPorNome(), comTexto ? trecho(l.texto()) : null,
                comTexto ? comDor.contains(l.id()) : null)).toList(), totalParaVer);
    }

    /** Uma linha só, até {@value #TRECHO} caracteres, cortada no último espaço (ou no limite, sem partir emoji), com "…" se cortou. */
    static String trecho(String texto) {
        if (texto == null) {
            return null;
        }
        String t = ESPACOS.matcher(texto).replaceAll(" ").strip();
        if (t.length() <= TRECHO) {
            return t;
        }
        int corte = t.lastIndexOf(' ', TRECHO);
        if (corte <= 0) {
            corte = Character.isHighSurrogate(t.charAt(TRECHO - 1)) ? TRECHO - 1 : TRECHO;
        }
        return t.substring(0, corte).stripTrailing() + "…";
    }

    private Map<UUID, Map<UUID, ConteudoTreino.ExercicioPlano>> exerciciosDasVersoes(Set<UUID> ids) {
        Map<UUID, Map<UUID, ConteudoTreino.ExercicioPlano>> mapa = new HashMap<>();
        if (ids.isEmpty()) {
            return mapa;
        }
        for (PlanoTreinoVersao v : versoes.findByIdIn(ids)) {
            Map<UUID, ConteudoTreino.ExercicioPlano> exercicios = new HashMap<>();
            for (ConteudoTreino.Sessao s : json.readValue(v.getConteudo(), ConteudoTreino.class).todasAsSessoes()) {
                for (ConteudoTreino.ExercicioPlano e : s.exerciciosOuVazio()) {
                    if (e.uid() != null) {
                        exercicios.put(e.uid(), e);
                    }
                }
            }
            mapa.put(v.getId(), exercicios);
        }
        return mapa;
    }

    /** O nome da alternativa que o aluno fez, se trocou; senão o do exercício do plano; nulo se a versão não o tem. */
    private static String nomeDoExercicio(Map<UUID, ConteudoTreino.ExercicioPlano> daVersao, UUID exercicioUid, UUID exercicioId) {
        ConteudoTreino.ExercicioPlano e = daVersao == null ? null : daVersao.get(exercicioUid);
        if (e == null) {
            return null;
        }
        if (exercicioId != null && e.alternativas() != null) {
            for (ConteudoTreino.Alternativa a : e.alternativas()) {
                if (exercicioId.equals(a.exercicioId()) && a.nome() != null && !a.nome().isBlank()) {
                    return a.nome();
                }
            }
        }
        return e.nome();
    }
}
