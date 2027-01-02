package br.com.treinos.api.cuidados;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Cuidado;
import br.com.treinos.api.cuidados.CruzamentoDeExercicios.Motivo;
import br.com.treinos.api.cuidados.CuidadoDtos.AlertasDoTreino;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoNoAviso;
import br.com.treinos.api.cuidados.CuidadoDtos.ExercicioComAviso;
import br.com.treinos.api.cuidados.CuidadoDtos.ItemPreferido;
import br.com.treinos.api.cuidados.CuidadoDtos.MotivoNoAviso;
import br.com.treinos.api.cuidados.CuidadoDtos.MovimentoComAviso;
import br.com.treinos.api.mobilidade.PlanoMobilidadeRepository;
import br.com.treinos.api.mobilidade.PlanoMobilidadeVersaoRepository;
import br.com.treinos.api.receitas.ConteudoMobilidade;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Avisos de exercício e de movimento da mobilidade pelo que o aluno informou e a consultoria confirmou, calculados na hora.
 * Mesma chave dos alertas da dieta ({@code TREINOS_CUIDADOS_ALERTAS}). Número fixo de consultas (o corte sem dado sensível lê
 * os planos do aluno). O treinador decide: publicar mantém o item, e fica registrado quem manteve ({@code cuidado_mantido}).
 */
@Service
public class AlertasDoTreinoService {

    /**
     * Um item do conteúdo com região principal, marca ou item ligado de um cuidado "Não usar", que a publicação ainda precisa
     * confirmar. {@code onde} é a posição para ler, sem nome de exercício nem motivo.
     */
    public record Pendencia(String caminho, String onde, UUID itemId, String itemNome, UUID cuidadoId, int revisao) {
    }

    private static final AlertasDoTreino NADA = new AlertasDoTreino(false, List.of(), List.of(), List.of(), List.of(), List.of());

    private final boolean ligados;
    private final CuidadoSaudeRepository cuidados;
    private final CuidadoMantidoRepository mantidos;
    private final OrientacaoDeCuidadoRepository orientacoes;
    private final AlunoRepository alunos;
    private final ExercicioRepository exercicios;
    private final ClassificacaoDeExercicios classificacao;
    private final UsuarioRepository usuarios;
    private final PlanoTreinoRepository planos;
    private final PlanoTreinoVersaoRepository versoes;
    private final PlanoMobilidadeRepository mobilidades;
    private final PlanoMobilidadeVersaoRepository versoesDaMobilidade;
    private final JsonMapper json;

    public AlertasDoTreinoService(@Value("${treinos.cuidados.alertas:true}") boolean ligados, CuidadoSaudeRepository cuidados,
                                  CuidadoMantidoRepository mantidos, OrientacaoDeCuidadoRepository orientacoes, AlunoRepository alunos,
                                  ExercicioRepository exercicios, ClassificacaoDeExercicios classificacao, UsuarioRepository usuarios,
                                  PlanoTreinoRepository planos, PlanoTreinoVersaoRepository versoes,
                                  PlanoMobilidadeRepository mobilidades, PlanoMobilidadeVersaoRepository versoesDaMobilidade,
                                  JsonMapper json) {
        this.ligados = ligados;
        this.cuidados = cuidados;
        this.mantidos = mantidos;
        this.orientacoes = orientacoes;
        this.alunos = alunos;
        this.exercicios = exercicios;
        this.classificacao = classificacao;
        this.usuarios = usuarios;
        this.planos = planos;
        this.versoes = versoes;
        this.mobilidades = mobilidades;
        this.versoesDaMobilidade = versoesDaMobilidade;
        this.json = json;
    }

    /**
     * Para os editores de treino e de mobilidade: o que pede conferência. Sem {@code veSaude} vão só os itens dos planos do
     * próprio aluno, sem motivo: a biblioteca inteira marcada diria qual é a região.
     */
    @Transactional(readOnly = true)
    public AlertasDoTreino paraEquipe(UUID alunoId, boolean veSaude) {
        if (alunos.findById(alunoId).isEmpty()) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
        if (!ligados) {
            return NADA;
        }
        Orientacoes daConsultoria = new Orientacoes(orientacoes.findAll());
        List<CuidadoSaude> confirmados = cuidados.doAluno(alunoId).stream()
                .filter(c -> c.getDados().situacao() == CuidadoSaude.Situacao.CONFIRMADO).toList();
        List<Cuidado> relevantes = relevantes(confirmados, daConsultoria);
        // Região sem exercício classificado (torácica, pé, outra): o cuidado existe, mas não gera aviso, e a tela diz.
        List<String> semAlerta = confirmados.stream().filter(c -> CruzamentoDeExercicios.noCorpo(c.getDados()))
                .filter(c -> c.getDados().regiao() == CuidadoSaude.Regiao.OUTRA || c.getDados().regiao() == CuidadoSaude.Regiao.TORACICA
                        || c.getDados().regiao() == CuidadoSaude.Regiao.PE)
                .map(c -> c.getDados().titulo()).distinct().toList();
        if (relevantes.isEmpty()) {
            return veSaude ? new AlertasDoTreino(false, List.of(), semAlerta, List.of(), List.of(), List.of()) : NADA;
        }
        List<Exercicio> biblioteca = veSaude ? exercicios.findAll() : exercicios.findAllById(idsDosPlanos(alunoId));
        List<ExercicioComAviso> achados = new ArrayList<>();
        List<UUID> semRegioes = new ArrayList<>();
        for (Exercicio e : biblioteca) {
            var regioes = classificacao.de(e.getNome());
            var motivos = CruzamentoDeExercicios.motivos(e.getId(), regioes, relevantes, daConsultoria);
            if (!motivos.isEmpty()) {
                achados.add(new ExercicioComAviso(e.getId(), motivos.stream().anyMatch(Motivo::naoUsar), noAviso(motivos)));
            } else if (regioes == null) {
                semRegioes.add(e.getId());
            }
        }
        Set<String> dosPlanos = veSaude ? null : movimentosDosPlanos(alunoId);
        List<MovimentoComAviso> movimentos = new ArrayList<>();
        for (String nome : veSaude ? classificacao.movimentos() : dosPlanos) {
            var motivos = CruzamentoDeExercicios.motivos(classificacao.deMobilidade(nome), relevantes, daConsultoria);
            if (!motivos.isEmpty()) {
                movimentos.add(veSaude
                        ? new MovimentoComAviso(nome, motivos.stream().anyMatch(Motivo::naoUsar), noAviso(motivos))
                        : new MovimentoComAviso(nome, false, List.of()));
            }
        }
        if (!veSaude) {
            return new AlertasDoTreino(true, List.of(), List.of(), achados.stream()
                    .map(a -> new ExercicioComAviso(a.exercicioId(), false, List.of())).toList(), List.of(), movimentos);
        }
        UUID consultoria = TenantContext.get();
        Map<UUID, String> nomes = usuarios
                .findAllById(confirmados.stream().map(CuidadoSaude::getInformadoPor).collect(Collectors.toSet())).stream()
                .filter(u -> u.getConsultoriaId().equals(consultoria)).collect(Collectors.toMap(Usuario::getId, Usuario::getNome));
        String nomeDoAluno = alunos.findById(alunoId).map(a -> a.getNome()).orElse(null);
        Map<UUID, String> nomeDoExercicio = biblioteca.stream().collect(Collectors.toMap(Exercicio::getId, Exercicio::getNome));
        Set<UUID> ids = relevantes.stream().map(Cuidado::id).collect(Collectors.toSet());
        List<CuidadoNoAviso> citados = confirmados.stream().filter(c -> ids.contains(c.getId())).map(c -> {
            var d = c.getDados();
            var o = daConsultoria.para(d);
            var preferidos = daConsultoria.preferirExercicios(d).stream().filter(nomeDoExercicio::containsKey)
                    .map(id -> new ItemPreferido(id, nomeDoExercicio.get(id))).toList();
            // O que veio do aluno é dele, mesmo quando o link sem login foi gravado em nome de quem o enviou.
            String informadoPor = c.getOrigem() == CuidadoSaude.Origem.FICHA ? nomes.get(c.getInformadoPor()) : nomeDoAluno;
            return new CuidadoNoAviso(c.getId(), d.titulo(), daConsultoria.nivel(d), informadoPor, c.getOrigem(),
                    c.getInformadoEm(), d.orientacao(), o == null ? null : o.getTexto(), preferidos);
        }).toList();
        return new AlertasDoTreino(false, citados, semAlerta, achados, semRegioes, movimentos);
    }

    /** O que a publicação do treino pede para confirmar (principal e alternativas) e ainda não foi mantido neste plano. */
    @Transactional(readOnly = true)
    public List<Pendencia> pendentes(UUID alunoId, UUID planoId, ConteudoTreino conteudo) {
        if (!ligados) {
            return List.of();
        }
        Orientacoes daConsultoria = new Orientacoes(orientacoes.findAll());
        List<Cuidado> relevantes = relevantes(cuidados.doAluno(alunoId), daConsultoria);
        if (relevantes.isEmpty()) {
            return List.of();
        }
        Map<UUID, Exercicio> biblioteca = exercicios.findAllById(ids(conteudo)).stream()
                .collect(Collectors.toMap(Exercicio::getId, e -> e));
        List<Pendencia> saida = new ArrayList<>();
        conteudo.sessoesPorCaminho().forEach((caminho, sessao) -> {
            var lista = sessao.exerciciosOuVazio();
            for (int i = 0; i < lista.size(); i++) {
                var item = lista.get(i);
                String onde = (caminho.startsWith("semanas[")
                        ? "Semana " + (Integer.parseInt(caminho.substring(8, caminho.indexOf(']'))) + 1) + ", " : "")
                        + (sessao.nome() == null || sessao.nome().isBlank() ? "Sessão" : sessao.nome()) + ", exercício " + (i + 1);
                String lugar = caminho + ".exercicios[" + i + "]";
                Stream.concat(Stream.of(item.exercicioId()), item.alternativas().stream().map(ConteudoTreino.Alternativa::exercicioId))
                        .filter(Objects::nonNull).distinct().map(biblioteca::get).filter(Objects::nonNull)
                        .forEach(e -> CruzamentoDeExercicios
                                .motivos(e.getId(), classificacao.de(e.getNome()), relevantes, daConsultoria).stream()
                                .filter(Motivo::naoUsar)
                                .forEach(m -> saida.add(pendencia(lugar, onde, e.getId(), e.getNome(), m, relevantes))));
            }
        });
        return semOsMantidos(planoId, saida);
    }

    /** O mesmo para a mobilidade, pelo nome do movimento. */
    @Transactional(readOnly = true)
    public List<Pendencia> pendentesDaMobilidade(UUID alunoId, UUID planoId, ConteudoMobilidade conteudo) {
        if (!ligados) {
            return List.of();
        }
        Orientacoes daConsultoria = new Orientacoes(orientacoes.findAll());
        List<Cuidado> relevantes = relevantes(cuidados.doAluno(alunoId), daConsultoria);
        if (relevantes.isEmpty()) {
            return List.of();
        }
        List<Pendencia> saida = new ArrayList<>();
        for (int s = 0; s < conteudo.secoes().size(); s++) {
            var secao = conteudo.secoes().get(s);
            for (int i = 0; i < secao.itens().size(); i++) {
                String nome = secao.itens().get(i).nome();
                var regioes = classificacao.deMobilidade(nome);
                if (regioes == null) {
                    continue;
                }
                String lugar = "secoes[" + s + "].itens[" + i + "]";
                String onde = (secao.titulo() == null || secao.titulo().isBlank() ? "Seção" : secao.titulo()) + ", item " + (i + 1);
                UUID itemId = UUID.nameUUIDFromBytes(
                        ("mobilidade:" + CruzamentoDeAlergenos.chave(nome)).getBytes(StandardCharsets.UTF_8));
                CruzamentoDeExercicios.motivos(regioes, relevantes, daConsultoria).stream().filter(Motivo::naoUsar)
                        .forEach(m -> saida.add(pendencia(lugar, onde, itemId, nome.strip(), m, relevantes)));
            }
        }
        return semOsMantidos(planoId, saida);
    }

    /** Resumo do que precisa ter sido visto para confirmar (cuidado, revisão e item). Nulo sem pendência. */
    public static String assinatura(List<Pendencia> pendencias) {
        if (pendencias.isEmpty()) {
            return null;
        }
        String vistas = pendencias.stream().map(p -> chave(p.cuidadoId(), p.revisao(), p.itemId())).distinct().sorted()
                .collect(Collectors.joining(","));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(vistas.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /**
     * Publicação confirmada, na mesma transação. {@code vista} é a assinatura confirmada: se um cuidado mudou no meio, nada é
     * publicado. Só quem vê dados sensíveis mantém ({@code veSaude}): sem isso publica, e o aviso volta para quem vê.
     */
    @Transactional
    public void registrarMantidos(UUID planoId, List<Pendencia> pendencias, String vista, boolean veSaude, UUID usuarioId) {
        if (pendencias.isEmpty()) {
            return;
        }
        if (!assinatura(pendencias).equals(vista)) {
            throw new ConflictException("Os cuidados do aluno mudaram. Publique de novo e confira os avisos.", "CONFLITO_EDICAO");
        }
        if (!veSaude) {
            return;
        }
        pendencias.stream()
                .collect(Collectors.toMap(p -> chave(p.cuidadoId(), p.revisao(), p.itemId()), p -> p, (a, b) -> a, LinkedHashMap::new))
                .values().forEach(p -> mantidos.save(new CuidadoMantido(p.cuidadoId(), p.revisao(), planoId, p.itemId(),
                        p.itemNome().length() > 160 ? p.itemNome().substring(0, 160) : p.itemNome(), usuarioId)));
    }

    /**
     * Os exercícios que o aluno não escolhe sozinho na troca: região principal, marca ou item ligado de um cuidado "Não usar".
     * Só ids, sem motivo. Registro feito sem internet antes disso continua aceito na sincronização.
     */
    @Transactional(readOnly = true)
    public List<UUID> bloqueadosNaTroca(UUID alunoId) {
        if (!ligados) {
            return List.of();
        }
        Orientacoes daConsultoria = new Orientacoes(orientacoes.findAll());
        List<Cuidado> relevantes = relevantes(cuidados.doAluno(alunoId), daConsultoria);
        if (relevantes.isEmpty()) {
            return List.of();
        }
        return exercicios.findAll().stream()
                .filter(e -> CruzamentoDeExercicios.motivos(e.getId(), classificacao.de(e.getNome()), relevantes, daConsultoria)
                        .stream().anyMatch(Motivo::naoUsar))
                .map(Exercicio::getId).toList();
    }

    private static List<Cuidado> relevantes(List<CuidadoSaude> doAluno, Orientacoes orientacoes) {
        return doAluno.stream().filter(c -> CruzamentoDeExercicios.entra(c.getDados(), orientacoes))
                .map(c -> new Cuidado(c.getId(), c.getRevisao(), c.getDados())).toList();
    }

    private static List<MotivoNoAviso> noAviso(List<Motivo> motivos) {
        return motivos.stream().map(m -> new MotivoNoAviso(m.cuidadoId(), m.como().name(), m.detalhe())).toList();
    }

    private static Pendencia pendencia(String caminho, String onde, UUID itemId, String itemNome, Motivo motivo,
                                       List<Cuidado> relevantes) {
        int revisao = relevantes.stream().filter(c -> c.id().equals(motivo.cuidadoId())).findFirst().orElseThrow().revisao();
        return new Pendencia(caminho, onde, itemId, itemNome, motivo.cuidadoId(), revisao);
    }

    private List<Pendencia> semOsMantidos(UUID planoId, List<Pendencia> pendencias) {
        if (pendencias.isEmpty()) {
            return pendencias;
        }
        Set<String> jaMantidos = mantidos.findByPlanoId(planoId).stream()
                .map(m -> chave(m.getCuidadoId(), m.getCuidadoRevisao(), m.getItemId())).collect(Collectors.toSet());
        return pendencias.stream().filter(p -> !jaMantidos.contains(chave(p.cuidadoId(), p.revisao(), p.itemId()))).toList();
    }

    private static String chave(UUID cuidadoId, int revisao, UUID itemId) {
        return cuidadoId + ":" + revisao + ":" + itemId;
    }

    /** Os exercícios (e alternativas) dos treinos do aluno: rascunhos e versões publicadas. */
    private Set<UUID> idsDosPlanos(UUID alunoId) {
        Set<UUID> saida = new HashSet<>();
        for (var plano : planos.findByAlunoIdOrderByCriadoEmDesc(alunoId)) {
            saida.addAll(ids(json.readValue(plano.getRascunho(), ConteudoTreino.class)));
            versoes.findByPlanoIdOrderByNumeroAsc(plano.getId())
                    .forEach(v -> saida.addAll(ids(json.readValue(v.getConteudo(), ConteudoTreino.class))));
        }
        return saida;
    }

    /** Os movimentos (pela chave do nome) das mobilidades do aluno: rascunhos e versões publicadas. */
    private Set<String> movimentosDosPlanos(UUID alunoId) {
        Set<String> saida = new HashSet<>();
        for (var plano : mobilidades.findByAlunoIdOrderByCriadoEmDesc(alunoId)) {
            saida.addAll(movimentos(json.readValue(plano.getRascunho(), ConteudoMobilidade.class)));
            versoesDaMobilidade.findByPlanoIdOrderByNumeroAsc(plano.getId())
                    .forEach(v -> saida.addAll(movimentos(json.readValue(v.getConteudo(), ConteudoMobilidade.class))));
        }
        return saida;
    }

    private static List<String> movimentos(ConteudoMobilidade conteudo) {
        return conteudo.secoes().stream().flatMap(s -> s.itens().stream()).map(ConteudoMobilidade.Item::nome)
                .filter(Objects::nonNull).map(CruzamentoDeAlergenos::chave).toList();
    }

    private static Set<UUID> ids(ConteudoTreino conteudo) {
        Set<UUID> saida = new HashSet<>();
        conteudo.todasAsSessoes().forEach(s -> s.exerciciosOuVazio().forEach(e -> {
            saida.add(e.exercicioId());
            e.alternativas().forEach(a -> saida.add(a.exercicioId()));
        }));
        saida.remove(null);
        return saida;
    }
}
