package br.com.treinos.api.conversas;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.plataforma.comum.web.ForbiddenException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conversas.ConversasDtos.ContadoresResponse;
import br.com.treinos.api.conversas.ConversasDtos.ConversaResumo;
import br.com.treinos.api.conversas.ConversasDtos.EnviarRequest;
import br.com.treinos.api.conversas.ConversasDtos.Filtro;
import br.com.treinos.api.conversas.ConversasDtos.ListaResponse;
import br.com.treinos.api.conversas.ConversasDtos.MensagemResponse;
import br.com.treinos.api.conversas.ConversasDtos.MensagensResponse;
import br.com.treinos.api.conversas.ConversasDtos.Origem;
import br.com.treinos.api.conversas.ConversasDtos.PorCadastroResponse;
import br.com.treinos.api.conversas.ConversasDtos.Previa;
import br.com.treinos.api.conversas.ConversasDtos.Situacao;
import br.com.treinos.api.conversas.ConversasDtos.SituacaoDaMensagem;
import br.com.treinos.api.conversas.ConversasDtos.SituacaoResponse;
import br.com.treinos.api.conversas.ConversasDtos.Sugestao;
import br.com.treinos.api.conversas.ConversasDtos.Tipo;
import br.com.treinos.api.conversas.ConversasDtos.UsoDoMes;
import br.com.treinos.api.conversas.ConversasDtos.Vinculo;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.InscricaoDtos.CriarInscricaoManualRequest;
import br.com.treinos.api.inscricoes.InscricaoService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lista, conversa e resposta. O que a pessoa não pode ver responde o mesmo 404 ({@link ConversaRepository#VISIVEL}). Toda escrita
 * trava a consultoria antes (a mesma ordem da anonimização e do job). Texto, telefone e nome nunca em log, auditoria ou erro.
 */
@Service
public class ConversasService {

    static final int CONVERSAS_POR_PAGINA = 30;
    static final int MENSAGENS_POR_PAGINA = 50;
    static final int MUDANCAS_POR_CONSULTA = 200;
    /** Estimativa do que a Meta não cobra por número no mês. */
    static final int GRATIS_POR_MES = 1000;
    /** Sobra do cursor {@code depois} para transação que termina fora de ordem; o app junta pelo id. */
    private static final Duration FOLGA = Duration.ofSeconds(10);
    private static final Instant SEM_CURSOR = Instant.parse("9999-01-01T00:00:00Z");
    private static final UUID ULTIMO_ID = new UUID(-1, -1);
    private static final Pattern CURSOR = Pattern.compile("^([0-9]{1,18})_([0-9a-f-]{36})$");
    /** As variáveis das respostas prontas ({@code VARIAVEIS_DA_MENSAGEM}, no app). */
    static final Pattern VARIAVEL_SEM_VALOR = Pattern.compile("\\{(primeiro_nome|consultoria|plano|valor|link_pagamento)\\}");

    private record Quem(UUID id, boolean travado, boolean interessados) {
    }

    private record Cursor(Instant quando, UUID id) {
    }

    private final ConversaRepository conversas;
    private final MensagemRepository mensagens;
    private final ConexaoDeConversasRepository conexoes;
    private final ConsultoriaRepository consultorias;
    private final UsuarioRepository usuarios;
    private final CifraDasConversas cifra;
    private final FilaDasConversas fila;
    private final VinculoDasConversas vinculo;
    private final Auditoria auditoria;
    private final ContaLocalRepositorio contas;
    private final AnexosDasMensagens anexos;
    private final ConversaEscondidaRepository escondidas;
    private final AlunoRepository alunos;
    private final InscricaoService inscricoes;
    private final PrivacidadeDasConversas privacidade;

    ConversasService(ConversaRepository conversas, MensagemRepository mensagens, ConexaoDeConversasRepository conexoes,
                     ConsultoriaRepository consultorias, UsuarioRepository usuarios, CifraDasConversas cifra, FilaDasConversas fila,
                     VinculoDasConversas vinculo, Auditoria auditoria, ContaLocalRepositorio contas, AnexosDasMensagens anexos,
                     ConversaEscondidaRepository escondidas, AlunoRepository alunos, InscricaoService inscricoes,
                     PrivacidadeDasConversas privacidade) {
        this.privacidade = privacidade;
        this.escondidas = escondidas;
        this.alunos = alunos;
        this.inscricoes = inscricoes;
        this.anexos = anexos;
        this.contas = contas;
        this.vinculo = vinculo;
        this.auditoria = auditoria;
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.conexoes = conexoes;
        this.consultorias = consultorias;
        this.usuarios = usuarios;
        this.cifra = cifra;
        this.fila = fila;
    }

    @Transactional(readOnly = true)
    public ListaResponse listar(UUID eu, Filtro filtro, String cursor) {
        Quem q = quem(eu);
        Cursor c = cursor(cursor);
        Limit limite = Limit.of(CONVERSAS_POR_PAGINA + 1);
        List<Conversa> achadas = filtro == Filtro.ESCONDIDAS ? conversas.escondidas(q.id(), c.quando(), c.id(), limite)
                : conversas.listar(q.id(), q.travado(), q.interessados(), filtro.name(), c.quando(), c.id(), limite);
        boolean mais = achadas.size() > CONVERSAS_POR_PAGINA;
        List<Conversa> pagina = mais ? achadas.subList(0, CONVERSAS_POR_PAGINA) : achadas;
        String proximo = mais ? cursorDe(pagina.getLast().getUltimaMensagemEm(), pagina.getLast().getId()) : null;
        return new ListaResponse(resumos(pagina), proximo);
    }

    @Transactional(readOnly = true)
    public ListaResponse buscar(UUID eu, String termo) {
        String nome = termo.strip().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_");
        if (nome.isEmpty()) {
            return new ListaResponse(List.of(), null);
        }
        String digitos = termo.replaceAll("\\D", "");
        Quem q = quem(eu);
        return new ListaResponse(resumos(conversas.buscar(q.id(), q.travado(), q.interessados(), "%" + nome + "%",
                digitos.length() < 3 ? "-" : "%" + digitos + "%", Limit.of(CONVERSAS_POR_PAGINA))), null);
    }

    @Transactional(readOnly = true)
    public ContadoresResponse contadores(UUID eu) {
        Quem q = quem(eu);
        return new ContadoresResponse(conversas.naoLidas(q.id(), q.travado(), q.interessados()));
    }

    @Transactional(readOnly = true)
    public SituacaoResponse situacao() {
        ConexaoDeConversas conexao = conexoes.findFirstBy().orElse(null);
        Instant inicioDoMes = LocalDate.now(Fuso.BRASILIA).withDayOfMonth(1).atStartOfDay(Fuso.BRASILIA).toInstant();
        long enviadas = conexao == null ? 0 : mensagens.enviadas(conexao.getPhoneNumberId(), Origem.APP,
                Set.of(SituacaoDaMensagem.ENVIADA, SituacaoDaMensagem.ENTREGUE, SituacaoDaMensagem.LIDA), inicioDoMes);
        Situacao situacao = contas.suspensa(TenantContext.get()) ? Situacao.SUSPENSA
                : conexao == null ? Situacao.NAO_CONECTADA : conexao.getSituacao();
        return new SituacaoResponse(situacao,
                new UsoDoMes(enviadas, GRATIS_POR_MES, true));
    }

    @Transactional(readOnly = true)
    public ConversaResumo obter(UUID eu, UUID id) {
        Quem q = quem(eu);
        return detalhe(q, visivel(q, id));
    }

    /**
     * Liga a um aluno ou interessado da consultoria (só conversa sem cadastro, que só o dono vê) ou, sem nenhum, desfaz. Desfazer
     * é só do dono: a conversa volta a ser dele.
     */
    @Transactional
    public ConversaResumo vincular(UUID eu, UUID id, UUID alunoId, UUID inscricaoId) {
        Conversa conversa = paraAlterar(eu, id);
        Quem q = quem(eu);
        boolean ligada = conversa.getAlunoId() != null || conversa.getInscricaoId() != null;
        if (alunoId == null && inscricaoId == null) {
            if (ligada) {
                if (!conversa.getDonoId().equals(eu)) {
                    throw new ForbiddenException("Só quem conectou o WhatsApp pode desfazer o vínculo.", "PERMISSAO_NEGADA");
                }
                conversa.desvincular();
                auditoria.registrarEvento("WHATSAPP_CONVERSA_DESVINCULADA", "WHATSAPP_CONVERSA", conversa.getId(),
                        "Desfez o vínculo de uma conversa do WhatsApp.");
            }
            return detalhe(q, visivel(q, id));
        }
        if (alunoId != null && inscricaoId != null) {
            throw invalido("alunoId", "Escolha um cadastro só.");
        }
        if (inscricaoId != null && !q.interessados()) {
            throw new ForbiddenException("Seu perfil não vê interessados.", "PERMISSAO_NEGADA");
        }
        if (ligada) {
            throw new NaoEncontradoException("Essa conversa já está ligada. Desfaça o vínculo antes.");
        }
        if (inscricaoId != null) {
            Object[] inscricao = contatoDaInscricao(inscricaoId);
            UUID aluno = (UUID) inscricao[1];
            if (aluno != null) {
                exigirAluno(aluno);
            }
            vinculo.ligar(conversa, new VinculoDasConversas.InscricaoDoTelefone(inscricaoId, aluno));
        } else {
            exigirAluno(alunoId);
            conversa.vincularAluno(alunoId);
        }
        auditarVinculo(conversa);
        // A trava dos próprios alunos vale também para o resultado: se deixou de ver, nada é gravado.
        return detalhe(q, visivel(q, id));
    }

    /** O contato pessoal sai das Mensagens de todos; só o sem cadastro, que é só do dono. */
    @Transactional
    public void esconder(UUID eu, UUID id) {
        Conversa conversa = paraAlterar(eu, id);
        if (conversa.getAlunoId() != null || conversa.getInscricaoId() != null) {
            throw new ConflictException("Só dá para esconder conversa sem cadastro. Desfaça o vínculo antes.",
                    "WHATSAPP_CONVERSA_COM_CADASTRO");
        }
        escondidas.save(new ConversaEscondida(conversa.getId()));
        auditoria.registrarEvento("WHATSAPP_CONVERSA_ESCONDIDA", "WHATSAPP_CONVERSA", conversa.getId(),
                "Escondeu uma conversa do WhatsApp.");
    }

    @Transactional
    public void trazerDeVolta(UUID eu, UUID id) {
        consultorias.travar(TenantContext.get());
        Conversa conversa = conversas.escondida(id, eu).orElseThrow(() -> new NaoEncontradoException("Conversa não encontrada."));
        escondidas.deleteById(conversa.getId());
        auditoria.registrarEvento("WHATSAPP_CONVERSA_REEXIBIDA", "WHATSAPP_CONVERSA", conversa.getId(),
                "Trouxe de volta uma conversa escondida do WhatsApp.");
    }

    /**
     * Apaga mensagens e arquivos de quem não é aluno (o banco leva as mensagens; o {@link MidiaDaFila}, os objetos). Só quem
     * conectou o número, como desfazer o vínculo.
     */
    @Transactional
    public void apagar(UUID eu, UUID id) {
        Conversa conversa = paraAlterar(eu, id);
        // O dono primeiro: o 409 diria a um colega que o número é de um aluno que ele talvez não alcance.
        if (!conversa.getDonoId().equals(eu)) {
            throw new ForbiddenException("Só quem conectou o WhatsApp pode apagar a conversa.", "PERMISSAO_NEGADA");
        }
        if (vinculo.deAluno(conversa)) {
            throw new ConflictException("Este número é de um aluno: a conversa fica até o cadastro dele ser excluído.",
                    "WHATSAPP_CONVERSA_DE_ALUNO");
        }
        privacidade.tirarDaCaixa(conversa);
        conversas.delete(conversa);
        auditoria.registrarEvento("WHATSAPP_CONVERSA_APAGADA", "WHATSAPP_CONVERSA", conversa.getId(),
                "Apagou uma conversa do WhatsApp.");
    }

    /**
     * Cria o interessado com o telefone da conversa (nunca do corpo) e liga, na mesma transação. O id da conversa é o do pedido:
     * repetir devolve a mesma inscrição.
     */
    @Transactional
    public ConversaResumo criarInteressado(UUID eu, UUID id, String nome) {
        Conversa conversa = paraAlterar(eu, id);
        Quem q = quem(eu);
        if (conversa.getInscricaoId() != null) {
            return detalhe(q, conversa);
        }
        if (conversa.getAlunoId() != null) {
            throw new ConflictException("Essa conversa já é de um aluno.", "WHATSAPP_CONVERSA_COM_CADASTRO");
        }
        // A Meta costuma mandar o número brasileiro sem o nono dígito: o cadastro quer a forma completa.
        String telefone = VinculoDasConversas.formas(conversa.getContatoTelefone() == null ? null : "+" + conversa.getContatoTelefone())
                .stream().max(Comparator.comparingInt(String::length)).orElseThrow(ConversasException::semTelefone);
        var criada = inscricoes.criarManual(new CriarInscricaoManualRequest(UUID.randomUUID(), nome, "+" + telefone, null, null,
                null, null, null, null, null), eu).inscricao();
        vinculo.ligar(conversa, new VinculoDasConversas.InscricaoDoTelefone(criada.id(), criada.alunoId()));
        auditarVinculo(conversa);
        return detalhe(q, visivel(q, id));
    }

    /** Para o "Abrir WhatsApp" da ficha e de Interessados: o id vai no corpo, nunca no endereço. */
    @Transactional(readOnly = true)
    public PorCadastroResponse porCadastro(UUID eu, UUID alunoId, UUID inscricaoId) {
        if ((alunoId == null) == (inscricaoId == null)) {
            throw invalido("alunoId", "Escolha um cadastro só.");
        }
        Quem q = quem(eu);
        Set<String> telefones = new HashSet<>();
        UUID aluno = alunoId;
        if (inscricaoId != null) {
            if (!q.interessados()) {
                throw new ForbiddenException("Seu perfil não vê interessados.", "PERMISSAO_NEGADA");
            }
            Object[] inscricao = contatoDaInscricao(inscricaoId);
            telefones.addAll(VinculoDasConversas.formas((String) inscricao[0]));
            aluno = (UUID) inscricao[1];
        }
        if (aluno != null) {
            exigirAluno(aluno);
            telefones.addAll(vinculo.telefonesDoAluno(aluno));
        }
        telefones.add("-"); // a consulta não aceita lista vazia
        UUID nenhum = new UUID(0, 0);
        List<Conversa> achadas = conversas.doCadastro(q.id(), q.travado(), q.interessados(), aluno == null ? nenhum : aluno,
                inscricaoId == null ? nenhum : inscricaoId, telefones, Limit.of(1));
        return new PorCadastroResponse(achadas.isEmpty() ? null : achadas.getFirst().getId());
    }

    private Object[] contatoDaInscricao(UUID id) {
        return conversas.contatoDaInscricao(id).stream().findFirst()
                .orElseThrow(() -> new NaoEncontradoException("Interessado não encontrado."));
    }

    /** Da consultoria, dentro da trava dos próprios alunos (senão 404) e não anonimizado. */
    private void exigirAluno(UUID alunoId) {
        Aluno aluno = alunos.findById(alunoId).filter(a -> AlunosDoEscopo.alcanca(a))
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        if (aluno.isAnonimizado()) {
            throw new ConflictException("Este aluno foi anonimizado.", "ALUNO_ANONIMIZADO");
        }
    }

    private void auditarVinculo(Conversa c) {
        auditoria.registrarEvento("WHATSAPP_CONVERSA_VINCULADA", "WHATSAPP_CONVERSA", c.getId(),
                "Ligou uma conversa do WhatsApp a um cadastro.");
    }

    /** Sem {@code depois}, uma página para trás a partir de {@code antes}; com ele, o que chegou ou mudou desde então. */
    @Transactional(readOnly = true)
    public MensagensResponse mensagens(UUID eu, UUID id, String antes, Instant depois) {
        Conversa conversa = visivel(quem(eu), id);
        Instant sincronizado = Instant.now().minus(FOLGA).truncatedTo(ChronoUnit.MICROS);
        if (depois != null) {
            List<Mensagem> mudadas = mensagens.mudadas(conversa.getId(), depois, Limit.of(MUDANCAS_POR_CONSULTA + 1));
            if (mudadas.size() > MUDANCAS_POR_CONSULTA) {
                mudadas = mudadas.subList(0, MUDANCAS_POR_CONSULTA);
                sincronizado = mudadas.getLast().getAtualizadoEm();
            }
            return new MensagensResponse(respostas(conversa, mudadas), null, sincronizado);
        }
        Cursor c = cursor(antes);
        List<Mensagem> achadas = mensagens.antes(conversa.getId(), c.quando(), c.id(), Limit.of(MENSAGENS_POR_PAGINA + 1));
        String mais = null;
        if (achadas.size() > MENSAGENS_POR_PAGINA) {
            achadas = achadas.subList(0, MENSAGENS_POR_PAGINA);
            mais = cursorDe(achadas.getLast().getEnviadaEm(), achadas.getLast().getId());
        }
        return new MensagensResponse(respostas(conversa, achadas.reversed()), mais, sincronizado);
    }

    @Transactional
    public void marcarLida(UUID eu, UUID id, boolean lida) {
        paraAlterar(eu, id).marcarLida(lida);
    }

    @Transactional
    public void arquivar(UUID eu, UUID id, boolean arquivar) {
        paraAlterar(eu, id).arquivar(arquivar);
    }

    /** Idempotente pelo id criado no aparelho: repetir devolve a mensagem que já existe. */
    @Transactional
    public MensagemResponse enviar(UUID eu, UUID id, EnviarRequest r) {
        Conversa conversa = paraAlterar(eu, id);
        Mensagem existente = mensagens.findByIdAparelho(r.idDoAparelho()).orElse(null);
        if (existente != null) {
            if (!existente.getConversaId().equals(conversa.getId())) {
                throw ConversasException.envioRepetido();
            }
            return respostas(conversa, List.of(existente)).getFirst();
        }
        String texto = r.texto().replace("\u0000", "").strip();
        if (texto.isEmpty()) {
            throw invalido("texto", "Escreva a mensagem.");
        }
        // Resposta pronta com dado que faltou: a variável nunca sai para a pessoa.
        if (VARIAVEL_SEM_VALOR.matcher(texto).find()) {
            throw invalido("texto", "Complete o que está entre chaves antes de enviar.");
        }
        exigirPodeResponder(conversa);
        String respondeA = null;
        if (r.respondeA() != null) {
            respondeA = mensagens.findByIdAndConversaId(r.respondeA(), conversa.getId()).map(Mensagem::getIdMeta)
                    .orElseThrow(() -> invalido("respondeA", "Não dá para responder a essa mensagem."));
        }
        Mensagem nova = mensagens.saveAndFlush(Mensagem.doApp(conversa.getId(), eu, r.idDoAparelho(), Tipo.TEXTO,
                cifra.cifrar(TenantContext.get(), texto), respondeA));
        conversa.enviou(nova.getEnviadaEm());
        fila.enfileirarEnvio(TenantContext.get(), nova.getId());
        return respostas(conversa, List.of(nova)).getFirst();
    }

    /** "Tentar de novo": a pessoa decide, inclusive no {@code CONFERIR}. Nas outras situações, não faz nada. */
    @Transactional
    public MensagemResponse reenviar(UUID eu, UUID id, UUID mensagemId) {
        Conversa conversa = paraAlterar(eu, id);
        Mensagem m = mensagens.findByIdAndConversaId(mensagemId, conversa.getId()).filter(x -> x.getOrigem() == Origem.APP)
                .orElseThrow(() -> new NaoEncontradoException("Mensagem não encontrada."));
        if (m.getSituacao() == SituacaoDaMensagem.NAO_ENVIADA || m.getSituacao() == SituacaoDaMensagem.CONFERIR) {
            exigirConexao(conversa);
            if (m.getTipo() != Tipo.MODELO) {
                exigirJanela(conversa);
            }
            m.reenviar();
            mensagens.saveAndFlush(m);
            fila.enfileirarEnvio(TenantContext.get(), m.getId());
        }
        return respostas(conversa, List.of(m)).getFirst();
    }

    private void exigirPodeResponder(Conversa c) {
        exigirConexao(c);
        exigirJanela(c);
    }

    private static void exigirJanela(Conversa c) {
        if (!c.janelaAberta()) {
            throw ConversasException.foraDaJanela();
        }
    }

    /** Sem a janela de 24 horas: é o que um modelo aprovado exige. */
    void exigirConexao(Conversa c) {
        if (contas.suspensa(c.getConsultoriaId())) {
            throw ConversasException.suspensa();
        }
        boolean conectado = conexoes.findFirstBy().filter(ConexaoDeConversas::temToken)
                .filter(x -> x.getPhoneNumberId().equals(c.getPhoneNumberId())).isPresent();
        if (!conectado) {
            throw ConversasException.desconectado();
        }
        if (c.getContatoTelefone() == null) {
            throw ConversasException.semTelefone();
        }
    }

    /** Trava a consultoria antes de achar a conversa: toda escrita começa aqui. */
    Conversa paraAlterar(UUID eu, UUID id) {
        consultorias.travar(TenantContext.get());
        return visivel(quem(eu), id);
    }

    /** O 404 de quem não vê: toda rota de uma conversa passa por aqui ou por {@link #paraAlterar}. */
    Conversa visivel(UUID eu, UUID id) {
        return visivel(quem(eu), id);
    }

    private Conversa visivel(Quem q, UUID id) {
        return conversas.visivel(id, q.id(), q.travado(), q.interessados())
                .orElseThrow(() -> new NaoEncontradoException("Conversa não encontrada."));
    }

    private static Quem quem(UUID eu) {
        return new Quem(eu, AlunosDoEscopo.ativo(), AcessoAtual.pode("INSCRICAO_LER"));
    }

    private ConversaResumo detalhe(Quem q, Conversa c) {
        ConversaResumo r = resumos(List.of(c)).getFirst();
        List<VinculoDasConversas.InscricaoDoTelefone> achadas = sugeridas(q, c);
        if (achadas.isEmpty()) {
            return r;
        }
        Map<UUID, String> nomes = nomes(conversas.nomesDosInteressados(achadas.stream().map(i -> i.id()).toList()));
        return new ConversaResumo(r.id(), r.nome(), r.telefone(), r.vinculo(), r.alunoId(), r.inscricaoId(), r.previa(),
                r.ultimaMensagemEm(), r.naoLidas(), r.arquivada(), r.respostaLivreAte(),
                achadas.stream().map(i -> new Sugestao(i.id(), nomes.get(i.id()), i.alunoId() != null)).toList());
    }

    /** Só em conversa sem cadastro, para quem vê inscrições; com a trava, o aluno de outro responsável não é sugerido. */
    private List<VinculoDasConversas.InscricaoDoTelefone> sugeridas(Quem q, Conversa c) {
        if (c.getAlunoId() != null || c.getInscricaoId() != null || !q.interessados()) {
            return List.of();
        }
        return vinculo.sugeridas(c.getContatoTelefone()).stream()
                .filter(i -> !q.travado() || i.alunoId() == null || conversas.responsavelDoAluno(i.alunoId()).contains(q.id()))
                .toList();
    }

    private List<ConversaResumo> resumos(List<Conversa> lista) {
        if (lista.isEmpty()) {
            return List.of();
        }
        Map<UUID, String> alunos = nomes(conversas.nomesDosAlunos(lista.stream().map(Conversa::getAlunoId)
                .filter(Objects::nonNull).toList()));
        Map<UUID, String> interessados = nomes(conversas.nomesDosInteressados(lista.stream().map(Conversa::getInscricaoId)
                .filter(Objects::nonNull).toList()));
        Map<UUID, Mensagem> ultimas = new HashMap<>();
        mensagens.ultimas(lista.stream().map(Conversa::getId).toList()).forEach(m -> ultimas.put(m.getConversaId(), m));
        List<ConversaResumo> resumos = new ArrayList<>();
        for (Conversa c : lista) {
            Mensagem m = ultimas.get(c.getId());
            Previa previa = m == null ? null : new Previa(m.getTipo(), cifra.decifrar(c.getConsultoriaId(), m.getTextoCifrado()),
                    m.getOrigem() != Origem.CONTATO, m.getApagadaEm() != null);
            Vinculo vinculo = c.getAlunoId() != null ? Vinculo.ALUNO
                    : c.getInscricaoId() != null ? Vinculo.INTERESSADO : Vinculo.SEM_CADASTRO;
            String nome = c.getAlunoId() != null ? alunos.get(c.getAlunoId())
                    : c.getInscricaoId() != null ? interessados.get(c.getInscricaoId()) : c.getContatoNome();
            resumos.add(new ConversaResumo(c.getId(), nome, c.getContatoTelefone(), vinculo, c.getAlunoId(), c.getInscricaoId(),
                    previa, c.getUltimaMensagemEm(), c.getNaoLidas(), c.isArquivada(), c.respostaLivreAte(), List.of()));
        }
        return resumos;
    }

    List<MensagemResponse> respostas(Conversa c, List<Mensagem> lista) {
        Map<String, UUID> citadas = new HashMap<>();
        List<String> idsMeta = lista.stream().map(Mensagem::getRespondeAIdMeta).filter(Objects::nonNull).toList();
        if (!idsMeta.isEmpty()) {
            mensagens.findByIdMetaIn(idsMeta).stream().filter(m -> m.getConversaId().equals(c.getId()))
                    .forEach(m -> citadas.put(m.getIdMeta(), m.getId()));
        }
        Map<UUID, String> autores = new HashMap<>();
        usuarios.findAllById(lista.stream().map(Mensagem::getAutorId).filter(Objects::nonNull).distinct().toList())
                .forEach((Usuario u) -> autores.put(u.getId(), u.getNome()));
        Map<UUID, AnexosDasMensagens.Midia> midias = anexos.de(lista);
        return lista.stream().map(m -> new MensagemResponse(m.getId(), m.getIdAparelho(), m.getOrigem(), m.getTipo(), m.getSituacao(),
                m.getMotivo(), cifra.decifrar(c.getConsultoriaId(), m.getTextoCifrado()), m.getAutorId(), autores.get(m.getAutorId()),
                citadas.get(m.getRespondeAIdMeta()), m.isImportada(), m.getEnviadaEm(), m.getEditadaEm(), m.getApagadaEm(),
                midias.get(m.getId()))).toList();
    }

    private static Map<UUID, String> nomes(List<Object[]> linhas) {
        Map<UUID, String> mapa = new HashMap<>();
        linhas.forEach(l -> mapa.put((UUID) l[0], (String) l[1]));
        return mapa;
    }

    private static String cursorDe(Instant quando, UUID id) {
        return ChronoUnit.MICROS.between(Instant.EPOCH, quando) + "_" + id;
    }

    private static Cursor cursor(String texto) {
        if (texto == null || texto.isBlank()) {
            return new Cursor(SEM_CURSOR, ULTIMO_ID);
        }
        Matcher m = CURSOR.matcher(texto);
        if (m.matches()) {
            try {
                return new Cursor(Instant.EPOCH.plus(Long.parseLong(m.group(1)), ChronoUnit.MICROS), UUID.fromString(m.group(2)));
            } catch (IllegalArgumentException | ArithmeticException e) {
                // cai no 422
            }
        }
        throw invalido("cursor", "Recarregue a lista.");
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira os dados do WhatsApp.", "WHATSAPP_INVALIDO",
                List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
