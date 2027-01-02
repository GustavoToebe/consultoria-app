package br.com.treinos.api.cuidados;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoDoAluno;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoDoAlunoRequest;
import br.com.treinos.api.cuidados.CuidadoDtos.DorRequest;
import br.com.treinos.api.cuidados.CuidadoDtos.MotivoDeRevisao;
import br.com.treinos.api.cuidados.CuidadoDtos.ParaRevisar;
import br.com.treinos.api.cuidados.CuidadoDtos.Relato;
import br.com.treinos.api.cuidados.CuidadoDtos.RevisaoRequest;
import br.com.treinos.api.cuidados.CuidadoSaude.Origem;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.biblioteca.CatalogoAlimento;
import br.com.treinos.api.biblioteca.CatalogoAlimentoRepository;
import br.com.treinos.api.biblioteca.GrupoDoAlimento;
import br.com.treinos.api.cuidados.CuidadoDtos.AnotacaoInterna;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoExportado;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoRequest;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoResponse;
import br.com.treinos.api.cuidados.CuidadoDtos.EventoExportado;
import br.com.treinos.api.cuidados.CuidadoDtos.ItemMantidoExportado;
import br.com.treinos.api.cuidados.CuidadoDtos.MantidoExportado;
import br.com.treinos.api.cuidados.CuidadoDtos.ResolverRequest;
import br.com.treinos.api.cuidados.CuidadoSaude.Lado;
import br.com.treinos.api.cuidados.CuidadoSaude.Regiao;
import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Cuidados de saúde do aluno ({@code docs/planos/cuidados-de-saude.md}, A1): a equipe registra; o sistema só guarda e mostra, sem
 * interpretar nem sugerir. Quem escreve trava o aluno ({@code buscarParaAlterar}): 409 se anonimizado e em fila com a anonimização.
 * Auditoria com resumo fixo, sem tipo, texto nem região.
 */
@Service
public class CuidadoService {

    private static final String CODIGO = "CUIDADO_INVALIDO";
    private static final ZoneId ZONA = ZoneId.of("America/Sao_Paulo");
    private static final int MAXIMO_POR_ALUNO = 200;

    private final CuidadoSaudeRepository cuidados;
    private final CuidadoEventoRepository eventos;
    private final CuidadoDispensaRepository dispensas;
    private final CuidadoMantidoRepository mantidosDoTreino;
    private final AlunoRepository alunos;
    private final AlimentoRepository alimentos;
    private final CatalogoAlimentoRepository catalogo;
    private final UsuarioRepository usuarios;
    private final Auditoria auditoria;
    private final ExercicioRepository exercicios;
    private final LiberacaoMedicaRepository liberacoes;
    private final AlunosDoEscopo escopo;

    public CuidadoService(CuidadoSaudeRepository cuidados, CuidadoEventoRepository eventos, CuidadoDispensaRepository dispensas,
                          AlunoRepository alunos,
                          AlimentoRepository alimentos, CatalogoAlimentoRepository catalogo, UsuarioRepository usuarios,
                          Auditoria auditoria, ExercicioRepository exercicios, LiberacaoMedicaRepository liberacoes,
                          AlunosDoEscopo escopo, CuidadoMantidoRepository mantidosDoTreino) {
        this.mantidosDoTreino = mantidosDoTreino;
        this.exercicios = exercicios;
        this.liberacoes = liberacoes;
        this.escopo = escopo;
        this.cuidados = cuidados;
        this.eventos = eventos;
        this.dispensas = dispensas;
        this.alunos = alunos;
        this.alimentos = alimentos;
        this.catalogo = catalogo;
        this.usuarios = usuarios;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public List<CuidadoResponse> listar(UUID alunoId) {
        exigirAluno(alunoId);
        // Descartado é interno: sai da ficha, fica na exportação.
        return respostas(cuidados.doAluno(alunoId).stream().filter(c -> c.getDados().situacao() != Situacao.DESCARTADO).toList());
    }

    private List<CuidadoResponse> respostas(List<CuidadoSaude> lista) {
        Map<UUID, String> nomes = nomes(lista.stream().map(CuidadoSaude::getInformadoPor).collect(Collectors.toSet()));
        Map<UUID, List<CuidadoEvento>> porCuidado = eventosDe(lista);
        Set<UUID> ids = porCuidado.values().stream().flatMap(List::stream).map(CuidadoEvento::getExercicioId).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<UUID, String> nomeDoExercicio = ids.isEmpty() ? Map.of()
                : exercicios.findAllById(ids).stream().collect(Collectors.toMap(Exercicio::getId, Exercicio::getNome));
        return lista.stream().map(c -> {
            List<CuidadoEvento> doCuidado = porCuidado.getOrDefault(c.getId(), List.of());
            return CuidadoResponse.de(c, quemInformou(c, nomes), doCuidado.stream()
                    .filter(e -> e.getTipo() == CuidadoEvento.Tipo.DOR_RELATADA)
                    .map(e -> new Relato(e.getEm(), e.getIntensidade(), e.getExercicioId() == null ? null : nomeDoExercicio.get(e.getExercicioId()))).toList(),
                    correcaoPendente(doCuidado));
        }).toList();
    }

    private Map<UUID, List<CuidadoEvento>> eventosDe(List<CuidadoSaude> lista) {
        return lista.isEmpty() ? Map.of()
                : eventos.findByCuidadoIdInOrderByCriadoEmAsc(lista.stream().map(CuidadoSaude::getId).toList()).stream()
                        .collect(Collectors.groupingBy(CuidadoEvento::getCuidadoId));
    }

    /** O pedido de correção vale até a equipe salvar ou confirmar o cuidado depois dele. */
    private static String correcaoPendente(List<CuidadoEvento> emOrdem) {
        String pendente = null;
        for (CuidadoEvento e : emOrdem) {
            switch (e.getTipo()) {
                case CORRECAO_PEDIDA -> pendente = e.getTexto();
                case EDITADO, CONFIRMADO, RESOLVIDO, DESCARTADO -> pendente = null;
                default -> { }
            }
        }
        return pendente;
    }

    /** Como {@link #listar}, sem os descartados, para o assistente: quando há o que ler, a leitura fica na auditoria. */
    @Transactional
    public List<CuidadoResponse> listarParaOAssistente(UUID alunoId) {
        var lidos = listar(alunoId).stream().filter(c -> c.situacao() != Situacao.DESCARTADO).toList();
        if (!lidos.isEmpty()) {
            auditoria.registrarEvento("CUIDADO_LIDO_POR_IA", "ALUNO", alunoId, "O assistente leu os cuidados de saúde do aluno.");
        }
        return lidos;
    }

    /** O reenvio do mesmo {@code pedidoId} devolve o já gravado; com outro conteúdo é 409, para nada se perder em silêncio. */
    @Transactional
    public CuidadoResponse criar(UUID alunoId, CuidadoRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId); // a trava do aluno põe os reenvios em fila
        CuidadoSaude feito = r.pedidoId() == null ? null : cuidados.findByAlunoIdAndPedidoId(alunoId, r.pedidoId()).orElse(null);
        DadosDoCuidado novos = dados(r, feito == null ? null : feito.getDados());
        if (feito != null) {
            if (!novos.equals(feito.getDados())) {
                throw new ConflictException("Este cadastro já foi salvo com outros dados. Recarregue para ver o que ficou gravado.",
                        "PEDIDO_JA_USADO");
            }
            return resposta(feito);
        }
        CuidadoSaude c = cuidados.saveAndFlush(new CuidadoSaude(alunoId, novos, usuarioId, Instant.now(), r.pedidoId()));
        eventos.save(new CuidadoEvento(c.getId(), CuidadoEvento.Tipo.INFORMADO, usuarioId));
        auditoria.registrarEvento("CUIDADO_REGISTRADO", "CUIDADO", c.getId(), "Registrou um cuidado de saúde.");
        return resposta(c);
    }

    @Transactional
    public CuidadoResponse alterar(UUID alunoId, UUID id, CuidadoRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        CuidadoSaude c = buscar(alunoId, id);
        exigirVersao(c, r.versao());
        DadosDoCuidado novos = dados(r, c.getDados());
        // Salvar sem mudar nada também é revisar a anotação antiga.
        // Com pedido de correção, salvar igual é a equipe mantendo o registro: o pedido deixa de estar pendente.
        if (novos.equals(c.getDados()) && !c.isAnotacaoARevisar() && correcaoPendente(eventosDe(List.of(c)).getOrDefault(id, List.of())) == null) {
            return resposta(c);
        }
        boolean resolveu = novos.situacao() == Situacao.RESOLVIDO && c.getDados().situacao() != Situacao.RESOLVIDO;
        return gravar(c, novos, resolveu, usuarioId);
    }

    @Transactional
    public CuidadoResponse resolver(UUID alunoId, UUID id, ResolverRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        CuidadoSaude c = buscar(alunoId, id);
        exigirVersao(c, r.versao());
        if (c.getDados().situacao() == Situacao.RESOLVIDO) {
            return resposta(c);
        }
        DadosDoCuidado novos = c.getDados().resolvido(r.fim());
        exigirDatas(novos);
        return gravar(c, novos, true, usuarioId);
    }

    @Transactional
    public void excluir(UUID alunoId, UUID id) {
        cuidados.delete(buscar(alunoId, id));
        auditoria.registrarEvento("CUIDADO_REMOVIDO", "CUIDADO", id, "Removeu um cuidado de saúde.");
    }

    /** Exportação do aluno (LGPD): todos os cuidados e o que aconteceu com cada um, sem a anotação interna. */
    @Transactional(readOnly = true)
    public List<CuidadoExportado> exportar(UUID alunoId) {
        exigirAluno(alunoId);
        List<CuidadoSaude> doAluno = cuidados.doAluno(alunoId);
        Map<UUID, List<EventoExportado>> porCuidado = eventos
                .findByCuidadoIdInOrderByCriadoEmAsc(doAluno.stream().map(CuidadoSaude::getId).toList()).stream()
                .collect(Collectors.groupingBy(CuidadoEvento::getCuidadoId,
                        Collectors.mapping(e -> new EventoExportado(e.getTipo(), e.getCriadoEm(), e.getEm(), e.getIntensidade(),
                                e.getTipo() == CuidadoEvento.Tipo.CORRECAO_PEDIDA ? e.getTexto() : null), Collectors.toList())));
        List<CuidadoDispensa> dispensados = dispensas
                .findByCuidadoIdInOrderByCriadoEmAsc(doAluno.stream().map(CuidadoSaude::getId).toList());
        Map<UUID, String> comidas = nomesDasComidas(dispensados.stream().map(CuidadoDispensa::getAlimentoId).collect(Collectors.toSet()));
        Map<UUID, List<MantidoExportado>> mantidos = dispensados.stream()
                .collect(Collectors.groupingBy(CuidadoDispensa::getCuidadoId, Collectors.mapping(
                        x -> new MantidoExportado(x.getPlanoId(), x.getAlimentoId(),
                                comidas.getOrDefault(x.getAlimentoId(), "Item escrito à mão"), x.getCriadoEm()), Collectors.toList())));
        Map<UUID, List<ItemMantidoExportado>> itensMantidos = mantidosDoTreino
                .findByCuidadoIdInOrderByCriadoEmAsc(doAluno.stream().map(CuidadoSaude::getId).toList()).stream()
                .collect(Collectors.groupingBy(CuidadoMantido::getCuidadoId, Collectors.mapping(
                        x -> new ItemMantidoExportado(x.getPlanoId(), x.getItemNome(), x.getCriadoEm()), Collectors.toList())));
        return doAluno.stream().map(c -> {
            DadosDoCuidado d = c.getDados();
            return new CuidadoExportado(c.getId(), d.tipo(), d.codigo(), d.grupoDoAlimento(), d.nomeDoAlimento(), d.oQue(), d.regiao(), d.regiaoTexto(),
                    d.lado(), d.gravidadeInformada(), d.intensidade(), d.inicio(), d.fim(), d.situacao(), d.emRecuperacao(), d.nivel(),
                    d.orientacao(), c.getOrigem(), c.getInformadoEm(), c.getConfirmadoEm(),
                    porCuidado.getOrDefault(c.getId(), List.of()),
                    mantidos.getOrDefault(c.getId(), List.of()), itensMantidos.getOrDefault(c.getId(), List.of()));
        }).toList();
    }

    /** Alimento da consultoria ou do catálogo; o que não está em nenhum é o item escrito à mão (id derivado do texto). */
    private Map<UUID, String> nomesDasComidas(Set<UUID> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<UUID, String> saida = new java.util.HashMap<>();
        catalogo.findAllById(ids).forEach(c -> saida.put(c.getId(), c.getNome()));
        alimentos.findAllById(ids).forEach(a -> saida.put(a.getId(), a.getNome()));
        return saida;
    }

    /** Só os cuidados com anotação interna (decisão 7). O título segue {@code tituloDoCuidado} do app. */
    @Transactional(readOnly = true)
    public List<AnotacaoInterna> anotacoesInternas(UUID alunoId) {
        exigirAluno(alunoId);
        return cuidados.doAluno(alunoId).stream()
                // A cópia das lesões (V627) pode ter trazido observação em branco: não é anotação.
                .filter(c -> c.getDados().anotacaoInterna() != null && !c.getDados().anotacaoInterna().isBlank())
                .map(c -> {
                    DadosDoCuidado d = c.getDados();
                    String titulo = d.nomeDoAlimento() != null ? d.nomeDoAlimento() : d.oQue() != null ? d.oQue() : d.codigo() != null ? d.codigo().rotulo()
                            : d.grupoDoAlimento() != null ? d.grupoDoAlimento() : d.tipo().rotulo();
                    return new AnotacaoInterna(c.getId(), d.tipo(), titulo, d.situacao(), d.anotacaoInterna());
                }).toList();
    }

    /** Anonimização e "Excluir minha conta": some tudo do aluno (os eventos saem pelo cascade do banco). */
    @Transactional
    public void apagarDoAluno(UUID alunoId) {
        cuidados.deleteAll(cuidados.doAluno(alunoId));
    }

    @Transactional
    public CuidadoResponse confirmar(UUID alunoId, UUID id, RevisaoRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        CuidadoSaude c = buscar(alunoId, id);
        exigirVersao(c, r.versao());
        if (c.getDados().situacao() == Situacao.INFORMADO) {
            c.alterar(c.getDados().comSituacao(Situacao.CONFIRMADO));
        }
        c.confirmadoPor(usuarioId, Instant.now());
        cuidados.saveAndFlush(c);
        eventos.save(new CuidadoEvento(id, CuidadoEvento.Tipo.CONFIRMADO, usuarioId));
        auditoria.registrarEvento("CUIDADO_ALTERADO", "CUIDADO", id, "Confirmou um cuidado de saúde.");
        return respostas(List.of(c)).getFirst();
    }

    /** Só o que o aluno informou e ninguém confirmou; o motivo fica no histórico, só para a consultoria. */
    @Transactional
    public void descartar(UUID alunoId, UUID id, RevisaoRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        CuidadoSaude c = buscar(alunoId, id);
        exigirVersao(c, r.versao());
        String motivo = Buscas.opcional(r.motivo());
        if (motivo == null) {
            throw invalido("motivo", "Escreva o motivo.");
        }
        if (c.getDados().situacao() != Situacao.INFORMADO) {
            throw new ConflictException("Só dá para descartar o que ainda falta confirmar.", "CONFLITO_EDICAO");
        }
        c.alterar(c.getDados().comSituacao(Situacao.DESCARTADO));
        cuidados.saveAndFlush(c);
        eventos.save(new CuidadoEvento(id, CuidadoEvento.Tipo.DESCARTADO, usuarioId, motivo));
        auditoria.registrarEvento("CUIDADO_ALTERADO", "CUIDADO", id, "Descartou um cuidado de saúde informado.");
    }

    /** "Cuidados para revisar" do Início: só alunos ativos que quem pede alcança. Número fixo de consultas. */
    @Transactional(readOnly = true)
    public List<ParaRevisar> paraRevisar() {
        List<CuidadoSaude> abertos = cuidados.paraRevisar();
        Map<UUID, List<CuidadoEvento>> porCuidado = eventosDe(abertos);
        List<LiberacaoMedica> vencidas = liberacoes.vencidas(LocalDate.now(ZONA));
        Set<UUID> ids = new HashSet<>();
        abertos.forEach(c -> ids.add(c.getAlunoId()));
        vencidas.forEach(l -> ids.add(l.getAlunoId()));
        Map<UUID, Aluno> donos = alunos.findAllById(escopo.alcancaveis(ids)).stream().filter(Aluno::isAtivo)
                .collect(Collectors.toMap(Aluno::getId, a -> a));
        List<ParaRevisar> saida = new ArrayList<>();
        for (CuidadoSaude c : abertos) {
            Aluno a = donos.get(c.getAlunoId());
            List<CuidadoEvento> doCuidado = porCuidado.getOrDefault(c.getId(), List.of());
            MotivoDeRevisao motivo = c.getDados().situacao() == Situacao.INFORMADO
                    ? c.getOrigem() == Origem.TREINO ? MotivoDeRevisao.SENTI_DOR : MotivoDeRevisao.FALTA_CONFIRMAR
                    : correcaoPendente(doCuidado) != null ? MotivoDeRevisao.CORRECAO_PEDIDA : null;
            if (a != null && motivo != null) {
                Instant ultimo = doCuidado.isEmpty() ? c.getInformadoEm() : doCuidado.getLast().getCriadoEm();
                saida.add(new ParaRevisar(a.getId(), a.getNome(), motivo, c.getDados().titulo(), LocalDate.ofInstant(ultimo, ZONA)));
            }
        }
        vencidas.forEach(l -> {
            Aluno a = donos.get(l.getAlunoId());
            if (a != null) {
                saida.add(new ParaRevisar(a.getId(), a.getNome(), MotivoDeRevisao.LIBERACAO_VENCIDA, "Liberação médica",
                        l.getValidade()));
            }
        });
        saida.sort(Comparator.comparing(ParaRevisar::em).reversed());
        return saida;
    }

    // ---- O próprio aluno (sempre o da sessão). ----

    @Transactional(readOnly = true)
    public List<CuidadoDoAluno> doProprioAluno(UUID alunoId) {
        List<CuidadoSaude> lista = cuidados.doAluno(alunoId);
        Map<UUID, String> nomes = nomes(lista.stream().map(CuidadoSaude::getInformadoPor).collect(Collectors.toSet()));
        Map<UUID, List<CuidadoEvento>> porCuidado = eventosDe(lista);
        return lista.stream().map(c -> doAlunoResposta(c, quemInformou(c, nomes),
                correcaoPendente(porCuidado.getOrDefault(c.getId(), List.of())) != null)).toList();
    }

    /** Reenvio do mesmo {@code pedidoId} devolve o já gravado, mesmo que a equipe já o tenha mudado: a tela nunca trava. */
    @Transactional
    public CuidadoDoAluno informar(UUID alunoId, CuidadoDoAlunoRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        CuidadoSaude feito = r.pedidoId() == null ? null : cuidados.findByAlunoIdAndPedidoId(alunoId, r.pedidoId()).orElse(null);
        if (feito == null) {
            exigirEspaco(alunoId);
            feito = cuidados.saveAndFlush(CuidadoSaude.informado(alunoId, dados(comoPedido(r, null), null), Origem.ALUNO, usuarioId,
                    Instant.now(), r.pedidoId()));
            eventos.save(new CuidadoEvento(feito.getId(), CuidadoEvento.Tipo.INFORMADO, usuarioId));
            auditoria.registrarEvento("CUIDADO_REGISTRADO", "CUIDADO", feito.getId(), "Registrou um cuidado de saúde.");
        }
        return doAlunoResposta(feito, quemInformou(feito, nomes(Set.of(feito.getInformadoPor()))), false);
    }

    /**
     * O que o aluno marcou na pergunta "Cuidados de saúde" da anamnese, na transação do envio (a auditoria é a do envio).
     * {@code autorId}: o usuário do aluno ou, no link sem login, quem enviou a anamnese; a tela mostra sempre o aluno.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void informarDaAnamnese(UUID alunoId, List<CuidadoDoAlunoRequest> pedidos, UUID autorId) {
        exigirAlunoParaGravar(alunoId);
        for (CuidadoDoAlunoRequest r : pedidos) {
            if (cuidados.findByAlunoIdAndPedidoId(alunoId, r.pedidoId()).isPresent()) {
                continue;
            }
            exigirEspaco(alunoId);
            CuidadoSaude c = cuidados.saveAndFlush(CuidadoSaude.informado(alunoId, dados(comoPedido(r, null), null), Origem.ALUNO,
                    autorId, Instant.now(), r.pedidoId()));
            eventos.save(new CuidadoEvento(c.getId(), CuidadoEvento.Tipo.INFORMADO, autorId));
        }
    }

    /** Só enquanto "Falta confirmar"; depois, o aluno pede correção. */
    @Transactional
    public CuidadoDoAluno editarPeloAluno(UUID alunoId, UUID id, CuidadoDoAlunoRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        CuidadoSaude c = buscar(alunoId, id);
        exigirVersao(c, r.versao());
        if (c.getDados().situacao() != Situacao.INFORMADO) {
            throw new ConflictException("A equipe já viu este cuidado. Use Pedir correção.", "CONFLITO_EDICAO");
        }
        c.alterar(dados(comoPedido(r, c.getDados()), c.getDados()).comSituacao(Situacao.INFORMADO));
        cuidados.saveAndFlush(c);
        eventos.save(new CuidadoEvento(id, CuidadoEvento.Tipo.INFORMADO, usuarioId));
        auditoria.registrarEvento("CUIDADO_ALTERADO", "CUIDADO", id, "Alterou um cuidado de saúde.");
        return doAlunoResposta(c, quemInformou(c, nomes(Set.of(c.getInformadoPor()))), false);
    }

    @Transactional
    public void pedirCorrecao(UUID alunoId, UUID id, String texto, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        CuidadoSaude c = buscar(alunoId, id);
        if (c.getDados().situacao() == Situacao.DESCARTADO) {
            throw new NaoEncontradoException("Cuidado de saúde não encontrado.");
        }
        exigirEspacoDeEventos(id);
        eventos.save(new CuidadoEvento(id, CuidadoEvento.Tipo.CORRECAO_PEDIDA, usuarioId, texto.strip()));
        auditoria.registrarEvento("CUIDADO_ALTERADO", "CUIDADO", id, "Pediu a correção de um cuidado de saúde.");
    }

    /** Mesma região e lado ainda sem revisão: soma um relato ao item em vez de criar outro. */
    @Transactional
    public void relatarDor(UUID alunoId, DorRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        FaixaDeData.exigir(CODIGO, FaixaDeData.REGISTRO.campo("data", "Data", r.data()));
        List<CuidadoSaude> doAluno = cuidados.doAluno(alunoId);
        if (!doAluno.isEmpty() && eventos.existsByCuidadoIdInAndPedidoId(doAluno.stream().map(CuidadoSaude::getId).toList(), r.pedidoId())) {
            return;
        }
        DadosDoCuidado novos = dados(new CuidadoRequest(Tipo.DOR, null, null, null, null, null, null, r.regiao(), r.regiaoTexto(), r.lado(),
                null, r.intensidade(), r.data(), null, null, null, null, null, null, null, null), null).comSituacao(Situacao.INFORMADO);
        CuidadoSaude c = doAluno.stream().filter(x -> x.getDados().situacao() == Situacao.INFORMADO && x.getDados().tipo() == Tipo.DOR
                        && x.getDados().regiao() == novos.regiao() && x.getDados().lado() == novos.lado()
                        && Objects.equals(x.getDados().regiaoTexto(), novos.regiaoTexto()))
                .findFirst().orElse(null);
        if (c == null) {
            exigirEspaco(alunoId);
            c = cuidados.saveAndFlush(CuidadoSaude.informado(alunoId, novos, Origem.TREINO, usuarioId, Instant.now(), null));
            auditoria.registrarEvento("CUIDADO_REGISTRADO", "CUIDADO", c.getId(), "Registrou um cuidado de saúde.");
        } else {
            exigirEspacoDeEventos(c.getId());
        }
        // Exercício que saiu da biblioteca enquanto o aparelho estava sem internet: o relato vale sem ele.
        UUID exercicio = r.exercicioId() == null ? null : exercicios.findById(r.exercicioId()).map(Exercicio::getId).orElse(null);
        eventos.save(CuidadoEvento.dor(c.getId(), usuarioId, r.intensidade(), r.data(), exercicio, r.pedidoId()));
    }

    private static CuidadoRequest comoPedido(CuidadoDoAlunoRequest r, DadosDoCuidado atual) {
        return new CuidadoRequest(r.tipo(), r.codigo(), null, null, null, r.nomeDoAlimento(), r.oQue(), r.regiao(), r.regiaoTexto(), r.lado(),
                r.gravidadeInformada(), null, r.inicio(), null, null, null, null, atual == null ? null : atual.orientacao(),
                atual == null ? null : atual.anotacaoInterna(), null, null);
    }

    private static CuidadoDoAluno doAlunoResposta(CuidadoSaude c, String informadoPor, boolean correcao) {
        DadosDoCuidado d = c.getDados();
        return new CuidadoDoAluno(c.getId(), d.tipo(), d.codigo(), d.nomeDoAlimento(), d.oQue(), d.regiao(), d.regiaoTexto(), d.lado(),
                d.gravidadeInformada(), d.intensidade(), d.inicio(), d.situacao(), d.situacao() == Situacao.DESCARTADO ? null : d.orientacao(),
                c.getOrigem(), informadoPor, c.getInformadoEm(), c.getVersao(), correcao, d.grupoDoAlimento());
    }

    /** O que o aluno cria tem teto: o mesmo das liberações. */
    private void exigirEspaco(UUID alunoId) {
        if (cuidados.doAluno(alunoId).size() >= MAXIMO_POR_ALUNO) {
            throw new ValidacaoException("Há muitos cuidados registrados. Fale com o seu treinador.", "CUIDADO_LIMITE", List.of());
        }
    }

    private void exigirEspacoDeEventos(UUID cuidadoId) {
        if (eventos.countByCuidadoId(cuidadoId) >= MAXIMO_POR_ALUNO) {
            throw new ValidacaoException("Há muitos registros neste cuidado. Fale com o seu treinador.", "CUIDADO_LIMITE", List.of());
        }
    }

    private CuidadoResponse gravar(CuidadoSaude c, DadosDoCuidado novos, boolean resolveu, UUID usuarioId) {
        boolean confirmou = c.getDados().situacao() == Situacao.INFORMADO;
        c.alterar(novos);
        c.confirmadoPor(usuarioId, Instant.now());
        cuidados.saveAndFlush(c);
        eventos.save(new CuidadoEvento(c.getId(), resolveu ? CuidadoEvento.Tipo.RESOLVIDO
                : confirmou ? CuidadoEvento.Tipo.CONFIRMADO : CuidadoEvento.Tipo.EDITADO, usuarioId));
        auditoria.registrarEvento(resolveu ? "CUIDADO_RESOLVIDO" : "CUIDADO_ALTERADO", "CUIDADO", c.getId(),
                resolveu ? "Marcou um cuidado de saúde como resolvido." : "Alterou um cuidado de saúde.");
        return resposta(c);
    }

    /** O pedido limpo: o que não é do tipo sai, o que falta é recusado. A mensagem nunca repete o que foi digitado. */
    private DadosDoCuidado dados(CuidadoRequest r, DadosDoCuidado atual) {
        Tipo tipo = r.tipo();
        boolean alimentar = tipo == Tipo.ALERGIA_ALIMENTAR || tipo == Tipo.INTOLERANCIA;
        boolean noCorpo = tipo == Tipo.LESAO || tipo == Tipo.DOR;
        Situacao situacao = r.situacao() == null ? Situacao.CONFIRMADO : r.situacao();
        if (situacao != Situacao.CONFIRMADO && situacao != Situacao.RESOLVIDO) {
            throw invalido("situacao", "Use Confirmado ou Resolvido.");
        }
        Regiao regiao = noCorpo ? r.regiao() : null;
        if (noCorpo && regiao == null) {
            throw invalido("regiao", "Escolha a região do corpo.");
        }
        String regiaoTexto = regiao == Regiao.OUTRA ? Buscas.opcional(r.regiaoTexto()) : null;
        if (regiao == Regiao.OUTRA && regiaoTexto == null) {
            throw invalido("regiaoTexto", "Escreva qual é a região.");
        }
        Lado lado = regiao == null || regiao == Regiao.CERVICAL || regiao == Regiao.TORACICA || regiao == Regiao.LOMBAR ? null : r.lado();
        String oQue = Buscas.opcional(r.oQue());
        UUID alimentoId = alimentar ? r.alimentoId() : null;
        UUID catalogoId = alimentar ? r.catalogoAlimentoId() : null;
        String grupo = alimentar ? GrupoDoAlimento.normalizar(r.grupoDoAlimento()) : null;
        var codigo = alimentar ? r.codigo() : null;
        long alvos = Stream.of(codigo, alimentoId, catalogoId, grupo).filter(Objects::nonNull).count();
        if (alvos > 1) {
            throw invalido("codigo", "Escolha um só: um item da lista, um alimento ou um grupo.");
        }
        // O nome do alimento fica no cuidado, à parte do detalhe: se o item sair da biblioteca, o registro continua legível.
        String nome = !alimentar ? null : nomeDoAlimento(r, atual, codigo, alimentoId, catalogoId, grupo);
        if (tipo == Tipo.ALERGIA_ALIMENTAR && nome == null) {
            throw invalido("nomeDoAlimento", "Informe o nome do alimento.");
        }
        if (nome == null && oQue == null && alvos == 0 && !noCorpo && tipo != Tipo.GESTACAO_E_POS_PARTO) {
            throw invalido("oQue", "Escreva o que é.");
        }
        DadosDoCuidado dados = new DadosDoCuidado(tipo, codigo, alimentoId, catalogoId, grupo, nome, oQue, regiao, regiaoTexto, lado,
                Buscas.opcional(r.gravidadeInformada()), tipo == Tipo.DOR ? r.intensidade() : null, r.inicio(), r.fim(), situacao,
                tipo == Tipo.LESAO && situacao == Situacao.CONFIRMADO && Boolean.TRUE.equals(r.emRecuperacao()), r.nivel(), Buscas.opcional(r.orientacao()),
                Buscas.opcional(r.anotacaoInterna()));
        exigirDatas(dados);
        return dados;
    }

    /**
     * O nome do item escolhido; sem item, o escrito. Mantido o mesmo item, fica o nome já gravado (renomear na biblioteca não
     * reescreve o registro).
     */
    private String nomeDoAlimento(CuidadoRequest r, DadosDoCuidado atual, CuidadoSaude.Alergeno codigo, UUID alimentoId,
                                  UUID catalogoId, String grupo) {
        if (alimentoId != null) {
            return atual != null && alimentoId.equals(atual.alimentoId()) ? atual.nomeDoAlimento()
                    : alimentos.findById(alimentoId).map(Alimento::getNome)
                            .orElseThrow(() -> new NaoEncontradoException("Alimento não encontrado."));
        }
        if (catalogoId != null) {
            return atual != null && catalogoId.equals(atual.catalogoAlimentoId()) ? atual.nomeDoAlimento()
                    : catalogo.findById(catalogoId).map(CatalogoAlimento::getNome)
                            .orElseThrow(() -> new NaoEncontradoException("Alimento não encontrado."));
        }
        if (codigo != null) {
            return codigo.rotulo();
        }
        return grupo != null ? grupo : Buscas.opcional(r.nomeDoAlimento());
    }

    private static void exigirDatas(DadosDoCuidado d) {
        FaixaDeData.exigir(CODIGO, FaixaDeData.REGISTRO.campo("inicio", "Início", d.inicio()),
                FaixaDeData.REGISTRO.campo("fim", "Fim", d.fim()));
        if (d.inicio() != null && d.fim() != null && d.fim().isBefore(d.inicio())) {
            throw invalido("fim", "O fim não pode ser antes do início.");
        }
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException(mensagem, CODIGO, List.of(new ApiError.FieldError(campo, mensagem)));
    }

    private static void exigirVersao(CuidadoSaude c, Long versao) {
        if (versao == null || versao != c.getVersao()) {
            throw new ConflictException("Outra pessoa alterou este registro. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
        }
    }

    private CuidadoResponse resposta(CuidadoSaude c) {
        return CuidadoResponse.de(c, quemInformou(c, nomes(Set.of(c.getInformadoPor()))));
    }

    /** O que veio do aluno é dele, mesmo quando o link sem login foi gravado em nome de quem enviou a anamnese. */
    private String quemInformou(CuidadoSaude c, Map<UUID, String> equipe) {
        return c.getOrigem() == Origem.FICHA ? equipe.get(c.getInformadoPor())
                : alunos.findById(c.getAlunoId()).map(Aluno::getNome).orElse(null);
    }

    /** Quem informou, só de gente desta consultoria ({@code Usuario} não tem {@code @TenantId}). */
    private Map<UUID, String> nomes(Set<UUID> ids) {
        UUID consultoria = TenantContext.get();
        return usuarios.findAllById(ids).stream().filter(u -> u.getConsultoriaId().equals(consultoria))
                .collect(Collectors.toMap(Usuario::getId, Usuario::getNome));
    }

    private CuidadoSaude buscar(UUID alunoId, UUID id) {
        return cuidados.findByIdAndAlunoId(id, alunoId)
                .orElseThrow(() -> new NaoEncontradoException("Cuidado de saúde não encontrado."));
    }

    private void exigirAluno(UUID alunoId) {
        if (alunos.findById(alunoId).isEmpty()) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
    }

    /** Gravar dado novo: o aluno existe e não foi anonimizado; a trava evita correr junto com a anonimização. */
    private void exigirAlunoParaGravar(UUID alunoId) {
        AlunoService.exigirNaoAnonimizado(
                alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado.")));
    }
}
