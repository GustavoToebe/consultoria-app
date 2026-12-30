package br.com.treinos.api.cuidados;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.auditoria.Auditar;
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
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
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

    private final CuidadoSaudeRepository cuidados;
    private final CuidadoEventoRepository eventos;
    private final AlunoRepository alunos;
    private final AlimentoRepository alimentos;
    private final CatalogoAlimentoRepository catalogo;
    private final UsuarioRepository usuarios;
    private final Auditoria auditoria;

    public CuidadoService(CuidadoSaudeRepository cuidados, CuidadoEventoRepository eventos, AlunoRepository alunos,
                          AlimentoRepository alimentos, CatalogoAlimentoRepository catalogo, UsuarioRepository usuarios,
                          Auditoria auditoria) {
        this.cuidados = cuidados;
        this.eventos = eventos;
        this.alunos = alunos;
        this.alimentos = alimentos;
        this.catalogo = catalogo;
        this.usuarios = usuarios;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public List<CuidadoResponse> listar(UUID alunoId) {
        exigirAluno(alunoId);
        List<CuidadoSaude> doAluno = cuidados.doAluno(alunoId);
        Map<UUID, String> nomes = nomes(doAluno.stream().map(CuidadoSaude::getInformadoPor).collect(Collectors.toSet()));
        return doAluno.stream().map(c -> CuidadoResponse.de(c, nomes.get(c.getInformadoPor()))).toList();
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

    @Transactional
    @Auditar(acao = "CUIDADO_REGISTRADO", entidade = "CUIDADO", resumo = "Registrou um cuidado de saúde.")
    public CuidadoResponse criar(UUID alunoId, CuidadoRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        CuidadoSaude c = cuidados.saveAndFlush(new CuidadoSaude(alunoId, dados(r), usuarioId, Instant.now()));
        eventos.save(new CuidadoEvento(c.getId(), CuidadoEvento.Tipo.INFORMADO, usuarioId));
        return resposta(c);
    }

    @Transactional
    public CuidadoResponse alterar(UUID alunoId, UUID id, CuidadoRequest r, UUID usuarioId) {
        exigirAlunoParaGravar(alunoId);
        CuidadoSaude c = buscar(alunoId, id);
        exigirVersao(c, r.versao());
        DadosDoCuidado novos = dados(r);
        if (novos.equals(c.getDados())) {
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
                        Collectors.mapping(e -> new EventoExportado(e.getTipo(), e.getCriadoEm()), Collectors.toList())));
        return doAluno.stream().map(c -> {
            DadosDoCuidado d = c.getDados();
            return new CuidadoExportado(c.getId(), d.tipo(), d.codigo(), d.grupoDoAlimento(), d.oQue(), d.regiao(), d.regiaoTexto(),
                    d.lado(), d.gravidadeInformada(), d.intensidade(), d.inicio(), d.fim(), d.situacao(), d.emRecuperacao(), d.nivel(),
                    d.orientacao(), c.getOrigem(), c.getInformadoEm(), c.getConfirmadoEm(),
                    porCuidado.getOrDefault(c.getId(), List.of()));
        }).toList();
    }

    /** Só os cuidados com anotação interna (decisão 7). O título segue {@code tituloDoCuidado} do app. */
    @Transactional(readOnly = true)
    public List<AnotacaoInterna> anotacoesInternas(UUID alunoId) {
        exigirAluno(alunoId);
        return cuidados.doAluno(alunoId).stream()
                // A cópia das lesões (V612) pode ter trazido observação em branco: não é anotação.
                .filter(c -> c.getDados().anotacaoInterna() != null && !c.getDados().anotacaoInterna().isBlank())
                .map(c -> {
                    DadosDoCuidado d = c.getDados();
                    String titulo = d.oQue() != null ? d.oQue() : d.codigo() != null ? d.codigo().rotulo()
                            : d.grupoDoAlimento() != null ? d.grupoDoAlimento() : d.tipo().rotulo();
                    return new AnotacaoInterna(c.getId(), d.tipo(), titulo, d.situacao(), d.anotacaoInterna());
                }).toList();
    }

    /** Anonimização e "Excluir minha conta": some tudo do aluno (os eventos saem pelo cascade do banco). */
    @Transactional
    public void apagarDoAluno(UUID alunoId) {
        cuidados.deleteAll(cuidados.doAluno(alunoId));
    }

    private CuidadoResponse gravar(CuidadoSaude c, DadosDoCuidado novos, boolean resolveu, UUID usuarioId) {
        c.alterar(novos);
        cuidados.saveAndFlush(c);
        eventos.save(new CuidadoEvento(c.getId(), resolveu ? CuidadoEvento.Tipo.RESOLVIDO : CuidadoEvento.Tipo.EDITADO, usuarioId));
        auditoria.registrarEvento(resolveu ? "CUIDADO_RESOLVIDO" : "CUIDADO_ALTERADO", "CUIDADO", c.getId(),
                resolveu ? "Marcou um cuidado de saúde como resolvido." : "Alterou um cuidado de saúde.");
        return resposta(c);
    }

    /** O pedido limpo: o que não é do tipo sai, o que falta é recusado. A mensagem nunca repete o que foi digitado. */
    private DadosDoCuidado dados(CuidadoRequest r) {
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
        if (oQue == null && alvos == 0 && !noCorpo && tipo != Tipo.GESTACAO_E_POS_PARTO) {
            throw invalido("oQue", "Escreva o que é.");
        }
        // O nome do alimento fica no cuidado: se o item sair da biblioteca, o registro continua legível.
        if (alimentoId != null) {
            String nome = alimentos.findById(alimentoId).map(Alimento::getNome)
                    .orElseThrow(() -> new NaoEncontradoException("Alimento não encontrado."));
            oQue = oQue == null ? nome : oQue;
        }
        if (catalogoId != null) {
            String nome = catalogo.findById(catalogoId).map(CatalogoAlimento::getNome)
                    .orElseThrow(() -> new NaoEncontradoException("Alimento não encontrado."));
            oQue = oQue == null ? nome : oQue;
        }
        DadosDoCuidado dados = new DadosDoCuidado(tipo, codigo, alimentoId, catalogoId, grupo, oQue, regiao, regiaoTexto, lado,
                Buscas.opcional(r.gravidadeInformada()), tipo == Tipo.DOR ? r.intensidade() : null, r.inicio(), r.fim(), situacao,
                tipo == Tipo.LESAO && situacao == Situacao.CONFIRMADO && Boolean.TRUE.equals(r.emRecuperacao()), r.nivel(), Buscas.opcional(r.orientacao()),
                Buscas.opcional(r.anotacaoInterna()));
        exigirDatas(dados);
        return dados;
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
        return CuidadoResponse.de(c, nomes(Set.of(c.getInformadoPor())).get(c.getInformadoPor()));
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
