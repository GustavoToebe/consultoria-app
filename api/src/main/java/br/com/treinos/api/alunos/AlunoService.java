package br.com.treinos.api.alunos;

import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe;
import br.com.treinos.api.alunos.dto.AlunoDtos.Endereco;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoRequest;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoResumo;
import br.com.treinos.api.alunos.dto.AlunoDtos.PaginaAlunos;
import br.com.treinos.api.alunos.dto.AlunoDtos.PlanoAtivoResumo;
import br.com.treinos.api.alunos.dto.AlunoDtos.Profissoes;
import br.com.treinos.api.alunos.dto.AlunoDtos.SituacaoAtualizacao;
import br.com.treinos.api.tags.TagsDeAlunoDtos.TagResumo;
import br.com.treinos.api.atualizacoes.AtualizacaoRepository;
import br.com.treinos.api.atualizacoes.RegrasAtualizacao;
import br.com.treinos.api.gamificacao.RelogioDaGamificacao;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.cardio.RegistroCardioRepository;
import br.com.treinos.api.comunidade.ComunidadePod;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.RedesSociais;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.treino.PlanoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.web.Buscas;
import br.com.plataforma.comum.web.ConflictException;
import br.com.plataforma.comum.web.ForbiddenException;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.Formatos;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.ValidacaoException;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;
import java.util.stream.Collectors;

/** Alunos da consultoria do treinador. Aluno de outra consultoria não é encontrado (404). */
@Service
public class AlunoService {

    private static final Set<String> SITUACOES = Set.of("ATIVO", "INATIVO", "TODOS");
    private static final int LOTE_DE_IDS = 1000;

    private final AlunoRepository alunos;
    private final UsuarioRepository usuarios;
    private final br.com.treinos.api.auth.AcessoRetirado acessoRetirado;
    private final br.com.treinos.api.push.PushService push;
    private final PlanoTreinoRepository planos;
    private final ExecucaoSerieRepository execucoes;
    private final RegistroCardioRepository cardios;
    private final br.com.treinos.api.auditoria.Auditoria auditoria;
    private final AtualizacaoRepository atualizacoes;
    private final br.com.treinos.api.conta.PlanoDaConsultoria plano;
    private final br.com.treinos.api.pagamentos.PagamentosDoAluno pagamentos;
    private final br.com.treinos.api.ciclo.CicloMenstrualService ciclo;
    private final br.com.treinos.api.agenda.AgendaService agenda;
    private final ConsultoriaRepository consultorias;
    private final br.com.treinos.api.pastas.PastaRepository pastas;
    private final LimiteDoTreinador limiteDoTreinador;
    private final br.com.treinos.api.comunidade.ComunidadePodRepository pods;
    private final UltimoPlanoPublicadoService ultimoPlano;
    private final br.com.treinos.api.tags.TagsDeAlunoService tags;
    private final br.com.treinos.api.pagamentos.AtrasoDosAlunos atraso;
    private final br.com.treinos.api.pagamentos.AlunosDoPlanoComercial alunosDoPlano;
    private final AcessoAutomaticoDoAluno acessoAutomatico;

    private final RelogioDaGamificacao relogio;
    private final br.com.treinos.api.versao.VersaoDoAppRepositorio versoesDoApp;
    private final br.com.treinos.api.versao.BloqueioDoAndroid bloqueioDoAndroid;
    private final br.com.treinos.api.vitrine.RetiradaPorLinkService retirada;
    private final br.com.treinos.api.pagamentos.HistoricoDoRepasse historicoDoRepasse;

    public AlunoService(AlunoRepository alunos, UsuarioRepository usuarios, br.com.treinos.api.auth.AcessoRetirado acessoRetirado,
                        PlanoTreinoRepository planos, ExecucaoSerieRepository execucoes,br.com.treinos.api.auditoria.Auditoria auditoria,
                        AtualizacaoRepository atualizacoes, br.com.treinos.api.conta.PlanoDaConsultoria plano,
                        br.com.treinos.api.pagamentos.PagamentosDoAluno pagamentos,
                        br.com.treinos.api.ciclo.CicloMenstrualService ciclo,
                        br.com.treinos.api.agenda.AgendaService agenda, ConsultoriaRepository consultorias,
                        br.com.treinos.api.pastas.PastaRepository pastas, LimiteDoTreinador limiteDoTreinador,
                        br.com.treinos.api.push.PushService push,
                        br.com.treinos.api.comunidade.ComunidadePodRepository pods, UltimoPlanoPublicadoService ultimoPlano,
                        br.com.treinos.api.tags.TagsDeAlunoService tags,
                        br.com.treinos.api.pagamentos.AtrasoDosAlunos atraso, AcessoAutomaticoDoAluno acessoAutomatico,
                        br.com.treinos.api.pagamentos.AlunosDoPlanoComercial alunosDoPlano, RelogioDaGamificacao relogio,
                        RegistroCardioRepository cardios,
                        br.com.treinos.api.versao.VersaoDoAppRepositorio versoesDoApp,
                        br.com.treinos.api.versao.BloqueioDoAndroid bloqueioDoAndroid,
                        br.com.treinos.api.vitrine.RetiradaPorLinkService retirada,
                        br.com.treinos.api.pagamentos.HistoricoDoRepasse historicoDoRepasse) {
        this.historicoDoRepasse = historicoDoRepasse;
        this.retirada = retirada;
        this.versoesDoApp = versoesDoApp;
        this.bloqueioDoAndroid = bloqueioDoAndroid;
        this.cardios = cardios;
        this.relogio = relogio;
        this.acessoAutomatico = acessoAutomatico;
        this.atraso = atraso;
        this.alunosDoPlano = alunosDoPlano;
        this.tags = tags;
        this.ultimoPlano = ultimoPlano;
        this.pods = pods;
        this.push = push;
        this.limiteDoTreinador = limiteDoTreinador;
        this.pastas = pastas;
        this.agenda = agenda;
        this.consultorias = consultorias;
        this.plano = plano;
        this.pagamentos = pagamentos;
        this.ciclo = ciclo;
        this.alunos = alunos;
        this.usuarios = usuarios;
        this.acessoRetirado = acessoRetirado;
        this.planos = planos;
        this.execucoes = execucoes;
        this.auditoria = auditoria;
        this.atualizacoes = atualizacoes;
    }

    @Transactional(readOnly = true)
    public PaginaAlunos listar(String busca, String situacao, int pagina, int tamanho) {
        return listar(busca,situacao,pagina,tamanho,false);
    }

    @Transactional(readOnly = true)
    public PaginaAlunos listar(String busca, String situacao, int pagina, int tamanho, boolean meus) {
        return listar(busca, situacao, pagina, tamanho, meus, FiltrosDaListaDeAlunos.Pedido.vazio());
    }

    /**
     * Lista paginada com os filtros avançados ({@link FiltrosDaListaDeAlunos}). Sem filtro calculado, a página sai do
     * banco como sempre; com algum (atualização, pasta a renovar, último registro), lê os candidatos do escopo (já
     * filtrados no banco pelo resto), aplica os calculados em memória e só então corta a página: o {@code total} é quantos
     * passaram em todos os filtros. Ordem por nome, ou pelo atraso com {@code ordem=ATRASO} (a mesma da consulta, que os
     * filtros em memória preservam).
     */
    @Transactional(readOnly = true)
    public PaginaAlunos listar(String busca, String situacao, int pagina, int tamanho, boolean meus,
                               FiltrosDaListaDeAlunos.Pedido pedido) {
        String filtro = situacao == null ? "ATIVO" : situacao.toUpperCase(Locale.ROOT);
        if (!SITUACOES.contains(filtro)) {
            throw new BadRequestException("Situação precisa ser ATIVO, INATIVO ou TODOS.", FiltrosDaListaDeAlunos.CODIGO);
        }
        FiltrosDaListaDeAlunos filtros = FiltrosDaListaDeAlunos.ler(pedido, meus);
        exigirPermissoesDosFiltros(filtros);
        Set<UUID> responsaveis = meus ? Set.of(((br.com.treinos.api.security.UsuarioAutenticado)
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication().getPrincipal()).usuarioId())
                : filtros.responsaveis();
        if (!meus) responsaveis.forEach(this::exigirResponsavel);
        // Trava "só os próprios alunos": a lista é sempre a de quem pede; filtrar por outro responsável (ou "sem responsável") não
        // acha ninguém, em vez de devolver os dele.
        UUID travado = AlunosDoEscopo.responsavelTravado();
        if (travado != null) {
            if (!meus && filtros.filtraResponsavel() && !filtros.responsaveis().contains(travado)) return new PaginaAlunos(List.of(), 0);
            filtros = filtros.soDoResponsavel(travado);
            responsaveis = filtros.responsaveis();
        }
        tags.exigirExistem(filtros.tags()); // tag de outra consultoria ou inexistente = 404
        alunosDoPlano.exigirExistem(filtros.planosComerciais()); // plano comercial de outra consultoria ou inexistente = 404
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Specification<Aluno> consulta = filtros.especificacao(Buscas.padraoSemAcento(busca), filtro, responsaveis, hoje,
                relogio.atual(relogio.agora()));
        int numero = Math.max(0, pagina);
        int porPagina = Math.clamp(tamanho, 1, 100);
        List<Aluno> daPagina;
        long total;
        if (filtros.temCalculado()) {
            List<Aluno> passaram = aplicarCalculados(alunos.findAll(consulta), filtros);
            total = passaram.size();
            long inicio = (long) numero * porPagina;
            daPagina = inicio >= total ? List.of()
                    : passaram.subList((int) inicio, (int) Math.min(total, inicio + porPagina));
        } else {
            Page<Aluno> page = alunos.findAll(consulta, PageRequest.of(numero, porPagina));
            daPagina = page.getContent();
            total = page.getTotalElements();
        }
        List<UUID> ids = daPagina.stream().map(Aluno::getId).toList();
        Map<UUID, PlanoTreino> planoAtivo = ids.isEmpty() ? Map.of() : planos.findByAlunoIdInAndAtivoTrue(ids).stream()
                .collect(Collectors.toMap(PlanoTreino::getAlunoId, p -> p));
        Map<UUID, LocalDate> ultimo = ultimosRegistros(ids);
        Map<UUID, SituacaoAtualizacao> situacoes = situacoesDasAtualizacoes(ids);
        Map<UUID, List<TagResumo>> tagsDosAlunos = ids.isEmpty() ? Map.of() : tags.dosAlunos(ids); // uma consulta por lote, sem N+1
        Map<UUID, Integer> diasDeAtraso = br.com.treinos.api.equipe.AcessoAtual.pode("FINANCEIRO_LER")
                ? atraso.maiorAtraso(ids, hoje) : Map.of(); // uma consulta pela página, sem N+1
        Map<UUID, String> telefones = ids.isEmpty() ? Map.of() : alunos.telefones(ids).stream().filter(t -> t.telefone() != null)
                .collect(Collectors.toMap(TelefoneDoAluno::alunoId, TelefoneDoAluno::telefone)); // uma consulta pela página
        List<AlunoResumo> itens = daPagina.stream().map(a -> {
            PlanoTreino p = planoAtivo.get(a.getId());
            return new AlunoResumo(a.getId(), a.getNome(), a.isAtivo(), a.getUsuarioId() != null,
                    (p == null || !br.com.treinos.api.equipe.AcessoAtual.pode("TREINO_LER")) ? null : new PlanoAtivoResumo(p.getId(), p.getTitulo()), br.com.treinos.api.equipe.AcessoAtual.pode("REGISTRO_LER") ? ultimo.get(a.getId()) : null,a.getResponsavelId(),
                    situacoes.get(a.getId()), tagsDosAlunos.getOrDefault(a.getId(), List.of()),
                    MotivoDoAcessoDesativado.paraEquipe(a.getAcessoDesativadoMotivo()), diasDeAtraso.get(a.getId()), telefones.get(a.getId()));
        }).toList();
        return new PaginaAlunos(itens, total);
    }

    /**
     * As profissões dos alunos com quantos têm cada uma, na mesma situação da lista ({@code ATIVO}, padrão, {@code INATIVO} ou
     * {@code TODOS}) e com a mesma trava "só os próprios alunos". Os outros filtros da lista não entram na contagem.
     */
    @Transactional(readOnly = true)
    public Profissoes profissoes(String situacao, boolean meus) {
        String filtro = situacao == null ? "ATIVO" : situacao.toUpperCase(Locale.ROOT);
        if (!SITUACOES.contains(filtro)) {
            throw new BadRequestException("Situação precisa ser ATIVO, INATIVO ou TODOS.", FiltrosDaListaDeAlunos.CODIGO);
        }
        var eu = (br.com.treinos.api.security.UsuarioAutenticado)
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return FiltroDeProfissao.contar(alunos.profissoesDoEscopo("TODOS".equals(filtro) ? null : "ATIVO".equals(filtro),
                AlunosDoEscopo.responsavel(meus, eu.usuarioId())));
    }

    /** Cada filtro pede a permissão de quem já vê aquele dado na lista; sem ela, 403 (o app nem mostra o filtro). */
    private static void exigirPermissoesDosFiltros(FiltrosDaListaDeAlunos f) {
        boolean semPermissao = (!f.atualizacao().isEmpty() && !(br.com.treinos.api.equipe.AcessoAtual.pode("ATUALIZACAO_LER")
                        && br.com.treinos.api.equipe.AcessoAtual.pode("ALUNO_SENSIVEL_LER")))
                || ((f.plano() != null || f.pastaARenovar()) && !br.com.treinos.api.equipe.AcessoAtual.pode("TREINO_LER"))
                || (f.registro() != null && !br.com.treinos.api.equipe.AcessoAtual.pode("REGISTRO_LER"))
                // A mesma permissão da lista por patente em Configurações › Gamificação.
                || (f.patente() != null && !br.com.treinos.api.equipe.AcessoAtual.pode("COMUNIDADE_MODERAR"))
                || ((f.usaAtraso() || !f.planosComerciais().isEmpty())
                        && !br.com.treinos.api.equipe.AcessoAtual.pode("FINANCEIRO_LER"));
        if (semPermissao) {
            throw new ForbiddenException("Seu perfil não permite este filtro.", "PERMISSAO_NEGADA");
        }
    }

    /** O responsável escolhido no filtro precisa ser membro da equipe desta consultoria (senão 404), como em {@code GET /atualizacoes}. */
    private void exigirResponsavel(UUID id) {
        boolean daEquipe = usuarios.findById(id)
                .filter(u -> u.getConsultoriaId() != null && u.getConsultoriaId().equals(br.com.treinos.api.tenant.TenantContext.get())
                        && u.getPapel() == br.com.treinos.api.auth.Papel.TREINADOR && !u.isTecnico())
                .isPresent();
        if (!daEquipe) throw new NaoEncontradoException("Responsável não encontrado.");
    }

    /** Atualização, pasta a renovar e último registro, nessa ordem, sobre os candidatos (que já vêm em ordem de nome). */
    private List<Aluno> aplicarCalculados(List<Aluno> candidatos, FiltrosDaListaDeAlunos f) {
        List<Aluno> resto = candidatos;
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        if (!f.atualizacao().isEmpty() && !resto.isEmpty()) {
            Map<UUID, String> fases = new HashMap<>();
            for (List<UUID> lote : lotes(resto)) {
                linhasDaLista(lote).forEach((aluno, l) -> fases.put(aluno,
                        RegrasAtualizacao.calcular(hoje, l.data(), l.atrasoAte(), l.estado()).fase()));
            }
            resto = resto.stream().filter(a -> f.atualizacao().contains(fases.getOrDefault(a.getId(), FiltrosDaListaDeAlunos.SEM_PASTA))).toList();
        }
        if (f.pastaARenovar() && !resto.isEmpty()) {
            // A mesma consulta do painel (PastaRepository.aRenovar): só alunos ativos, fim até hoje + 7.
            Set<UUID> aRenovar = pastas.aRenovar(null, hoje.plusDays(br.com.treinos.api.painel.PainelService.DIAS_PARA_RENOVAR)).stream()
                    .map(br.com.treinos.api.pastas.PastaPlano::getAlunoId).collect(Collectors.toSet());
            resto = resto.stream().filter(a -> aRenovar.contains(a.getId())).toList();
        }
        if (f.registro() != null && !resto.isEmpty()) {
            Map<UUID, LocalDate> ultimo = ultimosRegistros(resto.stream().map(Aluno::getId).toList());
            FiltrosDaListaDeAlunos.Registro r = f.registro();
            resto = resto.stream().filter(a -> {
                LocalDate data = ultimo.get(a.getId());
                return r == FiltrosDaListaDeAlunos.Registro.NUNCA ? data == null
                        : data != null && data.isBefore(hoje.minusDays(r.dias()));
            }).toList();
        }
        return resto;
    }

    private Map<UUID, LocalDate> ultimosRegistros(List<UUID> ids) {
        Map<UUID, LocalDate> ultimo = new HashMap<>();
        for (List<UUID> lote : lotesDeIds(ids)) {
            execucoes.ultimoRegistro(lote).forEach(u -> ultimo.put(u.alunoId(), u.data()));
            // Cardio por conta própria também é registro (28/12): quem só fez isso sai do "nunca registrou".
            cardios.ultimoAvulso(lote).forEach(c -> ultimo.merge(c.alunoId(), c.data(), (a, b) -> a.isAfter(b) ? a : b));
        }
        return ultimo;
    }

    /** Lotes de até {@value #LOTE_DE_IDS} ids, para o {@code in} das consultas não crescer sem limite. */
    private static List<List<UUID>> lotes(List<Aluno> alunosDoLote) {
        return lotesDeIds(alunosDoLote.stream().map(Aluno::getId).toList());
    }

    public static List<List<UUID>> lotesDeIds(List<UUID> ids) {
        List<List<UUID>> lotes = new ArrayList<>();
        for (int i = 0; i < ids.size(); i += LOTE_DE_IDS) {
            lotes.add(ids.subList(i, Math.min(ids.size(), i + LOTE_DE_IDS)));
        }
        return lotes;
    }

    /** Mesma exigência dos painéis de atualização: ler atualizações e dados sensíveis (as respostas são de saúde). */
    private Map<UUID, SituacaoAtualizacao> situacoesDasAtualizacoes(List<UUID> ids) {
        if (ids.isEmpty() || !br.com.treinos.api.equipe.AcessoAtual.pode("ATUALIZACAO_LER")
                || !br.com.treinos.api.equipe.AcessoAtual.pode("ALUNO_SENSIVEL_LER")) {
            return Map.of();
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Map<UUID, SituacaoAtualizacao> situacoes = new HashMap<>();
        linhasDaLista(ids).forEach((aluno, l) -> {
            var r = RegrasAtualizacao.calcular(hoje, l.data(), l.atrasoAte(), l.estado());
            situacoes.put(aluno, new SituacaoAtualizacao(l.atualizacaoId(), r.fase(), l.data(), r.diasParaData(),
                    r.diasDeAtraso(), l.atrasoAte()));
        });
        return situacoes;
    }

    /**
     * A linha de atualização de cada aluno na lista: a ocorrência que representa o aluno na pasta vigente
     * ({@code OcorrenciasDaPasta.principal} para o treinador) ou, se ela não espera revisão e há uma ENVIADA de
     * pasta anterior, a mais antiga dessas. Assim filtro, grupo e selo "Para revisar" da lista batem com a fila de
     * Atualizações e com os Números (a mesma {@code AtualizacaoRepository.ENVIADAS}). Duas consultas por lote.
     */
    private Map<UUID, br.com.treinos.api.atualizacoes.LinhaAtualizacao> linhasDaLista(List<UUID> ids) {
        Map<UUID, br.com.treinos.api.atualizacoes.LinhaAtualizacao> porAluno = new HashMap<>();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Map<UUID, List<br.com.treinos.api.atualizacoes.LinhaAtualizacao>> vigentes = new HashMap<>();
        atualizacoes.linhasDosAlunos(ids).stream().filter(br.com.treinos.api.atualizacoes.LinhaAtualizacao::temOcorrencia)
                .forEach(l -> vigentes.computeIfAbsent(l.alunoId(), k -> new java.util.ArrayList<>()).add(l));
        vigentes.forEach((aluno, linhas) -> porAluno.put(aluno, br.com.treinos.api.atualizacoes.OcorrenciasDaPasta.principal(linhas,
                l -> RegrasAtualizacao.calcular(hoje, l.data(), l.atrasoAte(), l.estado()).fase(),
                br.com.treinos.api.atualizacoes.LinhaAtualizacao::data, l -> false, true)));
        // Vêm da mais antiga para a mais nova: a primeira ENVIADA fica; a vigente ENVIADA nunca é trocada.
        atualizacoes.enviadasDosAlunos(ids).forEach(e -> porAluno.merge(e.alunoId(), e,
                (atual, enviada) -> "ENVIADA".equals(atual.estado()) ? atual : enviada));
        return porAluno;
    }

    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="ALUNO_CRIADO",entidade="ALUNO",resumo="Cadastrou um aluno.")
    public AlunoDetalhe criar(AlunoRequest r) {
        exigirEscritaSensivel(r);
        // Trava "só os próprios alunos": quem a tem só cadastra aluno dele (o responsável é sempre quem pede; outro = 403).
        UUID travado = AlunosDoEscopo.responsavelTravado();
        if (travado != null && r.responsavelId() != null && !travado.equals(r.responsavelId())) {
            throw new ForbiddenException("Seu perfil vê só os próprios alunos: o responsável do aluno novo é você.", "PERMISSAO_NEGADA");
        }
        plano.exigirVagaDeAluno();
        boolean sensivel = br.com.treinos.api.equipe.AcessoAtual.pode("ALUNO_SENSIVEL_ALTERAR");
        Dados dados = Dados.de(r, sensivel);
        Aluno aluno = new Aluno(r.nome().trim(), email(r.email()), Buscas.opcional(r.objetivo()),
                Buscas.opcional(r.observacoes()), r.diasAtualizacao());
        // Aluno novo nasce sem usuário: o telefone fica no cadastro (V048) e passa ao usuário se o acesso pelo e-mail for liberado abaixo.
        aluno.guardarTelefoneSemAcesso(dados.telefone());
        if (sensivel) {
            exigirCpfLivre(dados.cpf(), null);
            aluno.alterarCpf(dados.cpf());
            aluno.alterarEndereco(dados.endereco());
            if (r.metaDoPeso() != null) aluno.alterarMetaDoPeso(r.metaDoPeso().paraMeta());
            if (dados.metaDoPesoKg() != null) aluno.alterarMetaDoPesoKg(dados.metaDoPesoKg());
        }
        var auth=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        UUID responsavel=usuarios.responsavelDosNovos(br.com.treinos.api.tenant.TenantContext.get(),
                auth!=null && auth.getPrincipal() instanceof br.com.treinos.api.security.UsuarioAutenticado eu ? eu : null);
        if(responsavel!=null) aluno.alterarResponsavel(responsavel);
        definirResponsavel(aluno,r.responsavelId());
        // O responsável final (o criador ou o escolhido) recebe um aluno ativo novo: só ele é conferido (D7, D8).
        limiteDoTreinador.exigirVaga(aluno.getResponsavelId(), 1, null);
        aplicarSexo(aluno, r.sexo());
        aluno.alterarDataNascimento(dados.dataNascimento());
        aluno.alterarRedes(dados.instagram(), dados.tiktok(), dados.youtube(), dados.facebook(), dados.linkedin(), dados.telegram());
        aluno.alterarProfissao(Buscas.opcional(r.profissao()));
        Aluno gravado = gravar(aluno);
        acessoAutomatico.liberarPeloEmail(gravado); // D4: com e-mail livre o acesso nasce liberado (entra pelo código); em uso, salva sem acesso
        return detalheDe(gravado);
    }

    @Transactional(readOnly = true)
    public AlunoDetalhe detalhe(UUID id) {
        return detalheDe(buscar(id));
    }

    /**
     * A ficha com o telefone e o e-mail de login do usuário do aluno (nulos se ele ainda não tem acesso). Toda resposta que devolve o aluno
     * passa por aqui, para o telefone nunca sumir de uma tela que o mostra.
     */
    public AlunoDetalhe detalheDe(Aluno aluno) {
        var app = aluno.getUsuarioId() == null ? null
                : versoesDoApp.ultimoDoUsuario(aluno.getConsultoriaId(), aluno.getUsuarioId()).map(bloqueioDoAndroid::situacaoDe).orElse(null);
        return montarDetalhe(aluno, ultimoPlano.de(aluno.getId()), app);
    }

    /**
     * A ficha para a exportação LGPD (D5, 18/11): sem {@code ultimoPlanoPublicado}, porque o nome de quem publicou é dado de um membro da
     * equipe, não do aluno; as versões publicadas e as datas saem nas seções de treino, dieta e mobilidade.
     */
    @Transactional(readOnly = true)
    public AlunoDetalhe detalheParaExportar(UUID id) {
        return montarDetalhe(buscar(id), null, null);
    }

    private AlunoDetalhe montarDetalhe(Aluno aluno, br.com.treinos.api.alunos.dto.AlunoDtos.UltimoPlanoPublicado ultimoPlanoPublicado,
                                       br.com.treinos.api.versao.SituacaoDoApp app) {
        Usuario usuario = aluno.getUsuarioId() == null ? null : usuarios.findById(aluno.getUsuarioId()).orElse(null);
        var planosAtivos = aluno.isAnonimizado() ? null : pagamentos.planosAtivos(aluno.getId()).orElse(null);
        return AlunoDetalhe.de(aluno, usuario, podParaAFicha(aluno), ultimoPlanoPublicado, planosAtivos,
                tags.doAluno(aluno.getId()), app);
    }

    /**
     * Grupo atual do aluno, só para quem modera a comunidade. Lido do banco agora (inativar zera {@code pod_id} por UPDATE e a
     * entidade em memória fica velha); o pod sai do repositório do tenant, então nunca é de outra consultoria. Só a ficha chama:
     * a lista de alunos não carrega pod (sem N+1).
     */
    private ComunidadePod podParaAFicha(Aluno aluno) {
        if (!br.com.treinos.api.equipe.AcessoAtual.pode("COMUNIDADE_MODERAR")) return null;
        return alunos.podDoAluno(aluno.getId()).flatMap(pods::findById).orElse(null);
    }

    @Transactional
    public AlunoDetalhe alterar(UUID id, AlunoRequest r) {
        Aluno aluno = buscar(id);
        exigirNaoAnonimizado(aluno);
        if (r.versao() == null || !r.versao().equals(aluno.getVersao())) {
            throw conflitoDeEdicao();
        }
        exigirEscritaSensivel(r);
        boolean sensivel = br.com.treinos.api.equipe.AcessoAtual.pode("ALUNO_SENSIVEL_ALTERAR");
        Dados dados = Dados.de(r, sensivel);
        var antes = fotografia(aluno);
        // D15: só confere quando o aluno termina ativo com um responsável novo (manter o mesmo, ou editar inativo, nunca é barrado).
        // Antes de mexer no aluno: a consultoria é travada antes de qualquer escrita nele (D9), sem esperar a descarga do Hibernate.
        if (aluno.isAtivo() && r.responsavelId() != null && !r.responsavelId().equals(aluno.getResponsavelId())) {
            limiteDoTreinador.exigirVaga(responsavelValido(r.responsavelId()).getId(), 1, aluno.getId());
        }
        aluno.alterarDados(r.nome().trim(), email(r.email()), sensivel ? Buscas.opcional(r.objetivo()) : aluno.getObjetivo(),
                sensivel ? Buscas.opcional(r.observacoes()) : aluno.getObservacoes(), r.diasAtualizacao());
        if (sensivel) { // sem a permissão, CPF, endereço e meta do peso do corpo são ignorados e o que está gravado fica
            if (dados.cpf() != null && !dados.cpf().equals(aluno.getCpf())) exigirCpfLivre(dados.cpf(), aluno.getId());
            aluno.alterarCpf(dados.cpf());
            aluno.alterarEndereco(dados.endereco());
            // Como o sexo: ausente/nulo não mexe; PADRAO_DA_CONSULTORIA grava nulo. Auditoria sem o valor (sensível).
            boolean mudouDirecao = r.metaDoPeso() != null && r.metaDoPeso().paraMeta() != aluno.getMetaDoPeso();
            if (mudouDirecao) aluno.alterarMetaDoPeso(r.metaDoPeso().paraMeta());
            // Em kg: ausente/nulo não mexe; em branco apaga (dados.metaDoPesoKg() fica nulo).
            boolean mudouKg = r.metaDoPesoKg() != null && !java.util.Objects.equals(dados.metaDoPesoKg(), aluno.getMetaDoPesoKg());
            if (mudouKg) aluno.alterarMetaDoPesoKg(dados.metaDoPesoKg());
            if (mudouDirecao || mudouKg) {
                auditoria.registrarEvento("ALUNO_META_DO_PESO_ALTERADA", "ALUNO", aluno.getId(), "Alterou a meta do peso do aluno.");
            }
        }
        // O JSON sem "sexo" chega aqui como nulo (o DTO não distingue ausente de nulo): nulo não altera o sexo nem desliga o ciclo.
        // Quem apaga o sexo é a própria aluna (PUT /aluno/meus-dados); texto em branco ainda limpa, como em aplicarSexo.
        if (r.sexo() != null) {
            aplicarSexo(aluno, r.sexo());
        }
        trocarTelefone(aluno, r.telefone(), dados.telefone());
        // Nulo (ou ausente) não mexe na data de nascimento; em branco apaga (dados.dataNascimento() fica nulo).
        if (r.dataNascimento() != null) {
            aluno.alterarDataNascimento(dados.dataNascimento());
        }
        // Cada rede sozinha: nulo mantém o gravado, em branco apaga, preenchido grava (usuário no Instagram e no TikTok, link nas outras).
        aluno.alterarRedes(r.instagram() == null ? aluno.getInstagram() : dados.instagram(),
                r.tiktok() == null ? aluno.getTiktok() : dados.tiktok(),
                r.youtube() == null ? aluno.getYoutube() : dados.youtube(),
                r.facebook() == null ? aluno.getFacebook() : dados.facebook(),
                r.linkedin() == null ? aluno.getLinkedin() : dados.linkedin(),
                r.telegram() == null ? aluno.getTelegram() : dados.telegram());
        if (r.profissao() != null) { // nulo mantém, em branco apaga (como as redes)
            aluno.alterarProfissao(Buscas.opcional(r.profissao()));
        }
        UUID anterior=aluno.getResponsavelId();
        definirResponsavel(aluno,r.responsavelId());
        guardarResponsavelAnterior(aluno,anterior);
        if(!java.util.Objects.equals(anterior,aluno.getResponsavelId()))
            auditoria.registrarEvento("ALUNO_RESPONSAVEL_ALTERADO","ALUNO",aluno.getId(),"Alterou o responsável do aluno.");
        var depois = fotografia(aluno);
        Aluno gravado = gravar(aluno);
        if (!java.util.Objects.equals(anterior, gravado.getResponsavelId()))
            avisarNovoResponsavel(gravado.getResponsavelId(), List.of(gravado.getId()));
        // Auditoria com os NOMES dos campos que mudaram, nunca os valores (CPF, endereço, objetivo e telefone são sensíveis).
        auditoria.registrarEvento("ALUNO_ALTERADO", "ALUNO", gravado.getId(), "Editou o cadastro do aluno.",
                depois.keySet().stream().filter(c -> !java.util.Objects.equals(antes.get(c), depois.get(c))).toList());
        acessoAutomatico.liberarPeloEmail(gravado); // D4: aluno ativo ainda sem acesso e com e-mail livre ganha o acesso; quem já tem conta não muda
        return detalheDe(gravado);
    }

    /** Os campos da ficha pelo nome de exibição, na ordem da tela, só para comparar antes e depois (os valores nunca saem daqui). */
    private java.util.Map<String, Object> fotografia(Aluno a) {
        Usuario usuario = a.getUsuarioId() == null ? null : usuarios.findById(a.getUsuarioId()).orElse(null);
        var m = new java.util.LinkedHashMap<String, Object>();
        m.put("Nome", a.getNome());
        m.put("E-mail", a.getEmail());
        m.put("Telefone", usuario != null ? usuario.getTelefone() : a.getTelefoneSemAcesso());
        m.put("CPF", a.getCpf());
        m.put("Data de nascimento", a.getDataNascimento());
        m.put("Sexo", a.getSexo());
        m.put("Endereço", a.endereco());
        m.put("Objetivo", a.getObjetivo());
        m.put("Observações", a.getObservacoes());
        m.put("Meta do peso", a.getMetaDoPeso());
        m.put("Meta de peso em kg", a.getMetaDoPesoKg());
        m.put("Responsável", a.getResponsavelId());
        m.put("Prazo da atualização", a.getDiasAtualizacao());
        m.put("Instagram", a.getInstagram());
        m.put("TikTok", a.getTiktok());
        m.put("YouTube", a.getYoutube());
        m.put("Facebook", a.getFacebook());
        m.put("LinkedIn", a.getLinkedin());
        m.put("Telegram", a.getTelegram());
        m.put("Profissão", a.getProfissao());
        return m;
    }

    /** "Não usar IA com os dados de saúde deste aluno": repetir o mesmo valor não muda nada nem audita de novo. */
    @Transactional
    public AlunoDetalhe naoUsarIaNaSaude(UUID id, boolean naoUsar) {
        Aluno aluno = buscar(id);
        exigirNaoAnonimizado(aluno);
        if (aluno.isSemIaNaSaude() != naoUsar) {
            aluno.naoUsarIaNaSaude(naoUsar);
            auditoria.registrarEvento("ALUNO_IA_NA_SAUDE_ALTERADA", "ALUNO", id,
                    naoUsar ? "Marcou para não usar IA com os dados de saúde do aluno." : "Voltou a permitir IA com os dados de saúde do aluno.");
        }
        return detalheDe(alunos.saveAndFlush(aluno));
    }

    /**
     * Ativar/inativar (decisão do treinador; "sem registro" nunca inativa ninguém). Inativar derruba as sessões do
     * aluno na hora (versão das credenciais nova, refresh apagados) e bloqueia o login até reativar.
     */
    @Transactional
    public AlunoDetalhe alterarSituacao(UUID id, boolean ativo) {
        travarConsultoria(); // antes de travar o aluno: a ordem da agenda (D18) e a da vaga do plano
        Aluno aluno = alunos.buscarParaAlterar(id).orElseThrow(AlunoService::naoEncontrado);
        if (ativo) {
            exigirNaoAnonimizado(aluno);
            if (!aluno.isAtivo()) { // reativar ocupa uma vaga; PATCH em quem já está ativo não
                plano.exigirVagaDeAluno();
                limiteDoTreinador.exigirVaga(aluno.getResponsavelId(), 1, aluno.getId()); // e uma vaga do responsável (D7)
            }
        }
        if (!ativo && aluno.isAtivo() && temContratoFechadoVigente(aluno)) { // inativo segue idempotente; antes de qualquer efeito
            throw new ConflictException(MENSAGEM_CONTRATO_FECHADO_VIGENTE, CODIGO_CONTRATO_FECHADO_VIGENTE);
        }
        boolean mudou = aluno.isAtivo() != ativo;
        aplicarSituacao(aluno, ativo);
        if (mudou) { // repetir a mesma situação não é evento: o relatório do aluno lê estes como entrada e saída
            auditarSituacao(aluno);
        }
        return detalheDe(alunos.saveAndFlush(aluno));
    }

    /** Os dois resumos de {@code ALUNO_SITUACAO}: o relatório do aluno lê o sentido por eles. Até 24/12/2026 o evento não dizia. */
    public static final String RESUMO_INATIVOU = "Inativou o aluno.";
    public static final String RESUMO_REATIVOU = "Reativou o aluno.";

    /** Depois de {@link #aplicarSituacao}, só para quem mudou de situação. */
    void auditarSituacao(Aluno aluno) {
        auditoria.registrarEvento("ALUNO_SITUACAO", "ALUNO", aluno.getId(), aluno.isAtivo() ? RESUMO_REATIVOU : RESUMO_INATIVOU);
    }

    static final String CODIGO_CONTRATO_FECHADO_VIGENTE = "CONTRATO_FECHADO_VIGENTE";
    public static final String MENSAGEM_CONTRATO_FECHADO_VIGENTE = "Encerre o contrato antes de inativar (com ou sem multa).";

    /**
     * Contrato fechado vigente impede o treinador de inativar (rota, lote e importação, que recusa a linha); o aluno já deve
     * estar travado. Fora de {@link #aplicarSituacao}: cada caminho confere antes de qualquer efeito.
     */
    public boolean temContratoFechadoVigente(Aluno aluno) {
        return pagamentos.temContratoFechadoVigente(aluno.getId());
    }

    /**
     * Trava a linha da consultoria. Quem muda a situação do aluno chama isto ANTES de travar o aluno
     * ({@code buscarParaAlterar}): a agenda trava a consultoria e depois insere participantes (FK para o aluno), e o
     * cancelamento dos compromissos futuros (D18) escreve na agenda; consultoria e depois aluno é a única ordem sem
     * travar em círculo. Reativar também entra aqui, onde a vaga do plano já trava a consultoria depois do aluno.
     */
    void travarConsultoria() {
        if (consultorias.travar(br.com.treinos.api.tenant.TenantContext.get()).isEmpty()) {
            throw new NaoEncontradoException("Consultoria não encontrada.");
        }
    }

    /**
     * Muda a situação do aluno e do acesso dele; inativar encerra as sessões e cancela os compromissos futuros (D18, na
     * mesma transação; reativar não devolve nada). A consultoria já deve estar travada por quem chama ({@link #travarConsultoria}).
     * Usado também pelo lote.
     */
    void aplicarSituacao(Aluno aluno, boolean ativo) {
        // O login decide pelo motivo do banco (consulta escalar, fora do contexto), nunca pela ficha em memória, que pode ser
        // de antes de um "Desativar acesso". Lido antes de mudar a ficha para não forçar o flush no meio; quem chama trava o aluno.
        boolean desativadoPelaEquipe = alunos.motivoDoAcessoDesativado(aluno.getId()) == MotivoDoAcessoDesativado.MANUAL;
        aluno.alterarSituacao(ativo, Instant.now());
        if (ativo) {
            retirada.revogar(aluno.getId()); // voltou: o link antigo não pode valer numa inativação seguinte
        }
        if (!ativo) {
            agenda.cancelarFuturosDoAluno(aluno.getId()); // antes das sessões: o que vem depois delas não se desfaz
            // Libera a vaga no pod da comunidade; reativar não devolve (a equipe atribui de novo).
            alunos.tirarDoPod(aluno.getConsultoriaId(), aluno.getId());
        }
        if (aluno.getUsuarioId() != null) {
            // Acesso desativado pela equipe (MANUAL) não volta com a situação do aluno: só "Reativar acesso" libera o usuário.
            // A pausa por atraso (ATRASO) não mexe no login e também sobrevive a inativar e reativar: só quitar ou "Reativar acesso" a tira.
            usuarios.buscarParaAlterar(aluno.getUsuarioId()).ifPresent(u -> {
                // Só na passagem de quem entrava para quem não entra: repetir, ou já desativado, não manda outro link.
                if (!ativo && u.isAtivo()) {
                    retirada.aoDesativar(aluno.getId(), u.getEmail());
                }
                u.alterarAtivo(ativo && !desativadoPelaEquipe);
            });
            if (!ativo) {
                push.apagarDoUsuario(aluno.getConsultoriaId(), aluno.getUsuarioId());
                usuarios.findById(aluno.getUsuarioId()).ifPresent(acessoRetirado::encerrarSessoes);
            }
        }
        if (!ativo) {
            pagamentos.encerrarPorInativacao(aluno.getId()); // quem saiu sai da receita recorrente; o vencido e a saída ficam em aberto
        }
    }

    /**
     * A situação pela Importação: as mesmas consequências da rota ({@link #alterarSituacao}) e o mesmo evento
     * {@code ALUNO_SITUACAO}. A vaga do plano NÃO é conferida aqui: o gravador já a reservou antes (conferir de novo
     * contaria duas vezes). Só para aluno que já existe e cuja situação de fato muda.
     */
    public void aplicarSituacaoDaImportacao(Aluno aluno, boolean ativo) {
        if (ativo) {
            exigirNaoAnonimizado(aluno);
        }
        aplicarSituacao(aluno, ativo);
        auditarSituacao(aluno);
    }

    /** Nulo apaga. Valor fora do enum é 422 no campo, sem repetir o valor. */
    public void definirSexo(Aluno aluno, String informado) {
        exigirNaoAnonimizado(aluno);
        aplicarSexo(aluno, informado);
    }

    @Transactional // buscarParaAlterar trava a linha e exige transação
    public void definirSexo(UUID id, String informado) {
        definirSexo(alunos.buscarParaAlterar(id).orElseThrow(AlunoService::naoEncontrado), informado);
    }

    /** Mensagem fixa do sexo fora do enum (campo {@code sexo}); nunca repete o valor enviado. */
    static final String SEXO_INVALIDO = "Escolha Masculino, Feminino ou Outro.";

    /** O 409 do lock otimista do cadastro; o mesmo na ficha do treinador e em "Meus dados" do aluno. */
    static ConflictException conflitoDeEdicao() {
        return new ConflictException("Outra pessoa ou aba alterou este aluno. Recarregue para ver a versão atual.",
                "CONFLITO_EDICAO");
    }

    void aplicarSexo(Aluno aluno, String informado) {
        if (informado != null && !informado.isBlank() && Sexo.ler(informado) == null) {
            throw new ValidacaoException("Confira os campos.", "ALUNO_INVALIDO",
                    List.of(new ApiError.FieldError("sexo", SEXO_INVALIDO)));
        }
        Sexo anterior = aluno.getSexo();
        aluno.alterarSexo(Sexo.ler(informado));
        ciclo.desligarSeTrocouDeSexo(aluno, anterior);
    }

    public static void exigirNaoAnonimizado(Aluno aluno) {
        if (aluno.isAnonimizado())
            throw new ConflictException("Este aluno foi anonimizado e não pode mais ser alterado.", "ALUNO_ANONIMIZADO");
    }

    /** Aviso ao novo responsável, um por operação (não por aluno). Usado também pelo lote. */
    void avisarNovoResponsavel(UUID responsavel, List<UUID> alunoIds) {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        UUID quem = auth != null && auth.getPrincipal() instanceof br.com.treinos.api.security.UsuarioAutenticado eu ? eu.usuarioId() : null;
        push.avisarNovoResponsavel(br.com.treinos.api.tenant.TenantContext.get(), responsavel, quem,
                br.com.treinos.api.push.TipoDePush.ALUNO_RECEBIDO, alunoIds);
    }

    /** Depois de trocar o responsável de quem já existia: o repasse dos meses fechados continua com o {@code anterior}. */
    public void guardarResponsavelAnterior(Aluno aluno, UUID anterior) {
        if (!java.util.Objects.equals(anterior, aluno.getResponsavelId())) {
            historicoDoRepasse.responsavelAte(aluno.getId(), anterior);
        }
    }

    /** Responsável tem de ser treinador ativo da mesma consultoria; sem id, não muda nada. Usado também pelo lote. */
    void definirResponsavel(Aluno aluno,UUID id) {
        if(id==null) return;
        aluno.alterarResponsavel(responsavelValido(id).getId());
    }

    /** O responsável de um aluno: treinador ativo da consultoria da sessão (404 se não for). Usado também pelo lote. */
    Usuario responsavelValido(UUID id) {
        return usuarios.findById(id).filter(v -> v.getConsultoriaId().equals(br.com.treinos.api.tenant.TenantContext.get())
                && v.isAtivo() && v.getPapel()==br.com.treinos.api.auth.Papel.TREINADOR && !v.isTecnico())
                .orElseThrow(() -> new NaoEncontradoException("Responsável não encontrado."));
    }

    /** Objetivo e observações sem a permissão são recusados (403). CPF e endereço, ao contrário, são ignorados (ver {@link AlunoRequest}). */
    private static void exigirEscritaSensivel(AlunoRequest r) {
        if (r.objetivo() != null || r.observacoes() != null)
            br.com.treinos.api.equipe.AcessoAtual.exigir("ALUNO_SENSIVEL_ALTERAR");
    }

    /**
     * Telefone, CPF e endereço do corpo já conferidos e normalizados ({@code Formatos}). Falha de formato vira 422
     * {@code ALUNO_INVALIDO} com o campo em {@code fieldErrors} ({@code telefone}, {@code cpf}, {@code endereco.cep},
     * {@code endereco.uf}, {@code endereco.logradouro}...) e uma mensagem fixa do {@code Formatos} ou da {@code RegrasDoEndereco}, nunca o valor enviado. CPF e endereço só são lidos
     * (e conferidos) com {@code ALUNO_SENSIVEL_ALTERAR}.
     */
    record Dados(String telefone, String cpf, Endereco endereco, LocalDate dataNascimento, String instagram, String tiktok,
                 String youtube, String facebook, String linkedin, String telegram, java.math.BigDecimal metaDoPesoKg) {
        static Dados de(AlunoRequest r, boolean sensivel) {
            var erros = new ArrayList<ApiError.FieldError>();
            LocalDate nascimento = dataNascimento(erros, r.dataNascimento());
            String telefone = formato(erros, "telefone", Formatos::telefone, r.telefone());
            String cpf = sensivel ? formato(erros, "cpf", Formatos::cpf, r.cpf()) : null;
            Endereco endereco = sensivel ? endereco(erros, r.endereco()) : null;
            String instagram = rede(erros, "instagram", RedesSociais.Rede.INSTAGRAM, r.instagram());
            String tiktok = rede(erros, "tiktok", RedesSociais.Rede.TIKTOK, r.tiktok());
            String youtube = link(erros, "youtube", RedesSociais.Rede.YOUTUBE, r.youtube());
            String facebook = link(erros, "facebook", RedesSociais.Rede.FACEBOOK, r.facebook());
            String linkedin = link(erros, "linkedin", RedesSociais.Rede.LINKEDIN, r.linkedin());
            String telegram = link(erros, "telegram", RedesSociais.Rede.TELEGRAM, r.telegram());
            java.math.BigDecimal metaKg = sensivel ? metaDoPesoKg(erros, r.metaDoPesoKg()) : null;
            if (!erros.isEmpty()) {
                throw new ValidacaoException("Confira os dados do aluno.", "ALUNO_INVALIDO", erros);
            }
            return new Dados(telefone, cpf, endereco, nascimento, instagram, tiktok, youtube, facebook, linkedin, telegram, metaKg);
        }

        /** Em branco ou nulo = sem meta. Escala 2, como a coluna; a mesma faixa do peso registrado. O erro não repete o valor. */
        private static java.math.BigDecimal metaDoPesoKg(List<ApiError.FieldError> erros, String texto) {
            if (texto == null || texto.isBlank()) return null;
            if (texto.strip().matches("\\d{1,3}(\\.\\d{1,2})?")) {
                var kg = new java.math.BigDecimal(texto.strip()).setScale(2);
                if (kg.signum() > 0 && kg.compareTo(java.math.BigDecimal.valueOf(500)) < 0) return kg;
            }
            erros.add(new ApiError.FieldError("metaDoPesoKg", "Informe um peso maior que 0 e menor que 500 kg, com até duas casas."));
            return null;
        }

        /** Em branco ou nulo = sem data. Texto fora de {@code AAAA-MM-DD} ou fora da faixa de registro vira erro no campo, sem o valor. */
        static LocalDate dataNascimento(List<ApiError.FieldError> erros, String texto) {
            if (texto == null || texto.isBlank()) {
                return null;
            }
            LocalDate hoje = FaixaDeData.hoje();
            LocalDate data;
            try {
                data = LocalDate.parse(texto.strip());
            } catch (java.time.format.DateTimeParseException e) {
                erros.add(new ApiError.FieldError("dataNascimento", FaixaDeData.REGISTRO.mensagem("Data de nascimento", hoje)));
                return null;
            }
            var fora = FaixaDeData.problemas(hoje, FaixaDeData.REGISTRO.campo("dataNascimento", "Data de nascimento", data));
            erros.addAll(fora);
            return fora.isEmpty() ? data : null;
        }

        /** A regra única do endereço ({@link RegrasDoEndereco}); cada erro vira um campo {@code endereco.*}. */
        static Endereco endereco(List<ApiError.FieldError> erros, Endereco e) {
            RegrasDoEndereco.Resultado r = RegrasDoEndereco.normalizar(e);
            r.erros().forEach(x -> erros.add(new ApiError.FieldError("endereco." + x.campo(), x.mensagem())));
            return r.endereco();
        }

        /** Instagram e TikTok: só o usuário normalizado (nulo para vazio); erro no campo com a mensagem fixa da rede, sem o valor. */
        static String rede(List<ApiError.FieldError> erros, String campo, RedesSociais.Rede rede, String valor) {
            try {
                return RedesSociais.usuario(rede, valor);
            } catch (RedesSociais.RedeInvalidaException recusada) {
                erros.add(new ApiError.FieldError(campo, recusada.getMessage()));
                return null;
            }
        }

        /** YouTube, Facebook, LinkedIn e Telegram: o link https normalizado (nulo para vazio); erro no campo com a mensagem fixa da rede, sem o valor. */
        static String link(List<ApiError.FieldError> erros, String campo, RedesSociais.Rede rede, String valor) {
            try {
                return RedesSociais.link(rede, valor);
            } catch (RedesSociais.RedeInvalidaException recusada) {
                erros.add(new ApiError.FieldError(campo, recusada.getMessage()));
                return null;
            }
        }

        static String formato(List<ApiError.FieldError> erros, String campo, UnaryOperator<String> formatar, String valor) {
            try {
                return formatar.apply(valor);
            } catch (BadRequestException recusado) {
                erros.add(new ApiError.FieldError(campo, recusado.getMessage()));
                return null;
            }
        }

        @Override
        public String toString() {
            return "Dados[...]";
        }
    }

    /** Antes de gravar: o CPF não pode ser de outro aluno da consultoria ({@code @TenantId} filtra). Nunca repete o valor. */
    void exigirCpfLivre(String cpf, UUID alunoId) {
        if (cpf == null) return;
        if (alunoId == null ? alunos.existsByCpf(cpf) : alunos.existsByCpfAndIdNot(cpf, alunoId)) throw cpfEmUso();
    }

    /** O mesmo 409 vale para a checagem prévia e para a corrida que só o índice {@code ux_aluno_cpf} pega. */
    public static ConflictException cpfEmUso() {
        return new ConflictException("Este CPF já está no cadastro de outro aluno.", "ALUNO_CPF_EM_USO");
    }

    /** Violação do índice único do CPF. Só olha o nome da restrição: a mensagem do banco pode trazer o valor. */
    public static boolean violouCpf(DataIntegrityViolationException e) {
        return violou(e, "ux_aluno_cpf");
    }

    /** Só o índice único de e-mail por consultoria (V146) é "e-mail em uso"; qualquer outra violação sobe como erro. */
    static boolean violouEmailDeUsuario(DataIntegrityViolationException e) {
        return violou(e, "ux_usuario_email_consultoria");
    }

    private static boolean violou(DataIntegrityViolationException e, String restricao) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof org.hibernate.exception.ConstraintViolationException c && restricao.equals(c.getConstraintName())) {
                return true;
            }
        }
        return false;
    }

    /** Grava e traduz a corrida do CPF (a checagem prévia não pega duas gravações ao mesmo tempo) sem repetir o valor. */
    Aluno gravar(Aluno aluno) {
        try {
            return alunos.saveAndFlush(aluno);
        } catch (DataIntegrityViolationException e) {
            if (violouCpf(e)) throw cpfEmUso();
            throw e;
        }
    }

    /**
     * O telefone mora no usuário do aluno. Nulo no corpo = não mexe; em branco = apaga; preenchido = grava (já
     * normalizado). Quem ainda não tem acesso guarda o telefone no próprio cadastro (V048), que passa ao usuário quando o
     * acesso for criado.
     */
    void trocarTelefone(Aluno aluno, String bruto, String normalizado) {
        if (bruto == null) return;
        if (aluno.getUsuarioId() == null) {
            aluno.guardarTelefoneSemAcesso(normalizado);
            return;
        }
        usuarios.buscarParaAlterar(aluno.getUsuarioId()).ifPresent(u -> u.alterarTelefone(normalizado));
    }

    /** 404 quando o aluno não existe nesta consultoria. */
    @Transactional(readOnly = true)
    public void exigir(UUID id) {
        buscar(id);
    }

    private Aluno buscar(UUID id) {
        return alunos.findById(id).orElseThrow(AlunoService::naoEncontrado);
    }

    private static String email(String email) {
        return email == null || email.isBlank() ? null : email.trim();
    }

    private static NaoEncontradoException naoEncontrado() {
        return new NaoEncontradoException("Aluno não encontrado.");
    }
}
