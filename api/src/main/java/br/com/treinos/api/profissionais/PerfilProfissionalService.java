package br.com.treinos.api.profissionais;

import br.com.plataforma.comum.web.ApiError.FieldError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agenda.ReservaLinkRepository;
import br.com.treinos.api.profissionais.ProfissionaisDtos.AtendimentoDoPerfil;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.MarcaPublica;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.fotos.FotoException;
import br.com.treinos.api.inscricoes.CodigoDeInscricao;
import br.com.treinos.api.inscricoes.InscricaoDtos.PlanoDaPagina;
import br.com.treinos.api.inscricoes.InscricaoService;
import br.com.treinos.api.profissionais.ProfissionaisDtos.ItemDaOferta;
import br.com.treinos.api.profissionais.ProfissionaisDtos.MembroDaPagina;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PerfilPublico;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PerfilRequest;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PerfilResponse;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PlanoDoPerfil;
import br.com.treinos.api.profissionais.ProfissionaisDtos.Verificacao;
import br.com.treinos.api.profissionais.ProfissionaisDtos.VerificacaoRequest;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.vitrine.FotosDaVitrineService;
import br.com.treinos.api.vitrine.VitrineDtos.MarcaDaLoja;
import br.com.treinos.api.vitrine.VitrineDtos.PaginaResponse;
import br.com.treinos.api.vitrine.VitrinePaginaService;
import br.com.treinos.api.vitrine.VitrineProperties;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.Formatos;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Perfil profissional da consultoria da sessão (perfil de outra = 404). Publicar é ato à parte de salvar, para retirar nunca depender
 * do formulário estar válido. A verificação do registro é só do suporte da plataforma (a rota confere). Nada daqui vai a log e a
 * auditoria leva resumo fixo.
 */
@Service
public class PerfilProfissionalService {

    static final long PRECO_MAXIMO = 100_000_000L;
    static final int FOTOS_POR_DIA = 100;
    static final int LINHAS_DA_OFERTA = 5;
    static final int LETRAS_DA_OFERTA = 80;
    /** Lista fechada; o app mapeia cada código para um ícone que já tem. Espelho em {@code dominio/paginaDoProfissional.ts}. */
    static final Set<String> ICONES_DA_OFERTA = Set.of("TREINO", "DIETA", "ACOMPANHAMENTO", "CONVERSA", "VIDEO", "AGENDA",
            "EVOLUCAO", "APLICATIVO", "OUTRO");

    private final PerfilProfissionalRepository perfis;
    private final PerfilProfissionalFotoRepository fotos;
    private final PerfilProfissionalCapaRepository capas;
    private final JsonMapper json;
    private final UsuarioRepository usuarios;
    private final ConsultoriaRepository consultorias;
    private final MarcaService marcas;
    private final InscricaoService inscricoes;
    private final VitrinePaginaService loja;
    private final VitrineProperties vitrine;
    private final LimiteTentativas limite;
    private final Auditoria auditoria;
    private final PermissoesDoUsuario permissoes;

    private final ReservaLinkRepository reservas;
    private final EnderecoDoPerfilRepositorio enderecos;

    public PerfilProfissionalService(PerfilProfissionalRepository perfis, PerfilProfissionalFotoRepository fotos,
                                     UsuarioRepository usuarios, ConsultoriaRepository consultorias, MarcaService marcas,
                                     InscricaoService inscricoes, VitrinePaginaService loja, VitrineProperties vitrine,
                                     LimiteTentativas limite, Auditoria auditoria, PermissoesDoUsuario permissoes,
                                     ReservaLinkRepository reservas, PerfilProfissionalCapaRepository capas, JsonMapper json,
                                     EnderecoDoPerfilRepositorio enderecos) {
        this.enderecos = enderecos;
        this.capas = capas;
        this.json = json;
        this.reservas = reservas;
        this.permissoes = permissoes;
        this.perfis = perfis;
        this.fotos = fotos;
        this.usuarios = usuarios;
        this.consultorias = consultorias;
        this.marcas = marcas;
        this.inscricoes = inscricoes;
        this.loja = loja;
        this.vitrine = vitrine;
        this.limite = limite;
        this.auditoria = auditoria;
    }

    /** O do membro da sessão; nunca salvo, volta vazio com o nome do cadastro como sugestão. */
    @Transactional(readOnly = true)
    public PerfilResponse meu(UUID usuarioId) {
        return perfis.findByUsuarioId(usuarioId).map(this::resposta).orElseGet(() -> new PerfilResponse(null, null, false,
                usuarios.findById(usuarioId).map(Usuario::getNome).orElse(""), null, null, null, false, false, null, null, null, false,
                null, null, null, null, false, null, null, List.of(), null, false, null,
                enderecos.atual(TenantContext.get(), usuarioId)));
    }

    @Transactional
    public PerfilResponse salvar(UUID usuarioId, PerfilRequest r) {
        PerfilProfissional.Dados dados = validar(r, r.oferta() == null ? null : json.writeValueAsString(linhasDaOferta(r.oferta())));
        travar(); // duas primeiras gravações não criam dois perfis
        Optional<PerfilProfissional> existente = perfis.findByUsuarioId(usuarioId);
        if (existente.isEmpty() ? r.versao() != null : !existente.get().getVersao().equals(r.versao())) {
            throw conflito();
        }
        // Ligar os planos publica dado comercial da consultoria: pede a permissão de quem o vê.
        if (dados.mostrarPlanos() && !existente.map(PerfilProfissional::isMostrarPlanos).orElse(false)) {
            AcessoAtual.exigir("FINANCEIRO_LER");
        }
        // Só a troca é conferida: plano arquivado depois de destacado não pode travar o resto do formulário.
        if (dados.planoDestacadoId() != null
                && !dados.planoDestacadoId().equals(existente.map(PerfilProfissional::getPlanoDestacadoId).orElse(null))) {
            AcessoAtual.exigir("FINANCEIRO_LER");
            if (inscricoes.planosAMostrar().stream().noneMatch(x -> x.id().equals(dados.planoDestacadoId()))) {
                throw invalido("planoDestacadoId", "Escolha um plano da lista.");
            }
        }
        PerfilProfissional p = existente.orElseGet(() -> new PerfilProfissional(usuarioId, CodigoDeInscricao.novo()));
        p.alterar(dados);
        if (p.isPublicado()) {
            exigirPublicavel(p);
        }
        perfis.saveAndFlush(p);
        auditoria.registrarEvento("PERFIL_PROFISSIONAL_SALVO", "PERFIL_PROFISSIONAL", p.getId(), "Salvou o próprio perfil profissional.");
        return resposta(p);
    }

    /**
     * Escolhe o link com nome ({@code /t/nome}). Os nomes anteriores continuam da pessoa e levam ao novo. O perfil precisa já ter
     * sido salvo; repetir o atual não grava nem audita.
     */
    @Transactional
    public PerfilResponse escolherEndereco(UUID usuarioId, String bruto) {
        String nome = EnderecoDoPerfil.normalizar(bruto);
        String erro = EnderecoDoPerfil.erro(nome);
        if (erro != null) {
            throw invalido("endereco", erro);
        }
        travar(); // o limite por pessoa é contado sem corrida
        PerfilProfissional p = perfis.findByUsuarioId(usuarioId)
                .orElseThrow(() -> invalido("endereco", "Salve o perfil antes de escolher o endereço."));
        UUID consultoria = TenantContext.get();
        if (!nome.equals(enderecos.atual(consultoria, usuarioId))) {
            String chave = EnderecoDoPerfil.chave(nome);
            List<String> meus = enderecos.chaves(consultoria, usuarioId);
            if (!meus.contains(chave) && meus.size() >= EnderecoDoPerfil.POR_PESSOA) {
                throw invalido("endereco", "Você já usou " + EnderecoDoPerfil.POR_PESSOA + " endereços. Volte para um deles.");
            }
            if (!enderecos.escolher(chave, nome, consultoria, usuarioId)) {
                throw invalido("endereco", EnderecoDoPerfil.INDISPONIVEL);
            }
            auditoria.registrarEvento("PERFIL_PROFISSIONAL_ENDERECO_ALTERADO", "PERFIL_PROFISSIONAL", p.getId(),
                    "Trocou o endereço do próprio perfil profissional.");
        }
        return resposta(p);
    }

    /** Publicar exige o mínimo para aparecer na busca; retirar vale sempre, na hora. Repetir não grava nem audita. */
    @Transactional
    public PerfilResponse publicar(UUID usuarioId, boolean publicar) {
        travar();
        PerfilProfissional p = perfis.findByUsuarioId(usuarioId).orElseThrow(() -> invalido("publicado", "Salve o perfil antes de publicar."));
        mudarPublicacao(p, publicar);
        return resposta(p);
    }

    /** A consultoria tira do ar o perfil de um membro (a marca dela aparece na página). */
    @Transactional
    public PerfilResponse retirar(UUID perfilId) {
        travar();
        PerfilProfissional p = buscar(perfilId);
        mudarPublicacao(p, false);
        return resposta(p).semWhatsapp();
    }

    /** O próprio membro apaga o perfil (a foto sai pela FK em cascata). Repetir não grava nem audita. */
    @Transactional
    public void excluir(UUID usuarioId) {
        travar();
        perfis.findByUsuarioId(usuarioId).ifPresent(p -> {
            perfis.delete(p);
            auditoria.registrarEvento("PERFIL_PROFISSIONAL_EXCLUIDO", "PERFIL_PROFISSIONAL", p.getId(), "Excluiu o próprio perfil profissional.");
        });
    }

    /** Chamado pela equipe quando alguém é desativado ou perde permissão: o perfil dele sai do ar e não volta sozinho. */
    @Transactional
    public void despublicarSemAcesso() {
        perfis.findByPublicadoTrue().stream()
                .filter(p -> usuarios.findById(p.getUsuarioId()).filter(Usuario::isAtivo)
                        .filter(u -> permissoes.codigos(u).contains("VITRINE_ALTERAR")).isEmpty())
                .forEach(p -> mudarPublicacao(p, false));
    }

    private void mudarPublicacao(PerfilProfissional p, boolean publicar) {
        if (p.isPublicado() == publicar) {
            return;
        }
        if (publicar) {
            exigirPublicavel(p);
        }
        p.publicar(publicar);
        perfis.saveAndFlush(p);
        auditoria.registrarEvento(publicar ? "PERFIL_PROFISSIONAL_PUBLICADO" : "PERFIL_PROFISSIONAL_RETIRADO", "PERFIL_PROFISSIONAL",
                p.getId(), publicar ? "Publicou um perfil profissional." : "Retirou um perfil profissional do ar.");
    }

    @Transactional(readOnly = true)
    public List<PerfilResponse> listar() {
        List<PerfilProfissional> todos = perfis.findAllByOrderByNomePublicoAscIdAsc();
        Map<UUID, Instant> comFoto = fotos.quaisTemFoto(todos.stream().map(PerfilProfissional::getId).toList()).stream()
                .collect(Collectors.toMap(PerfilProfissionalFotoRepository.ComFoto::perfilId, PerfilProfissionalFotoRepository.ComFoto::atualizadaEm));
        Map<UUID, Instant> comCapa = capas.quaisTemCapa(todos.stream().map(PerfilProfissional::getId).toList()).stream()
                .collect(Collectors.toMap(PerfilProfissionalCapaRepository.ComCapa::perfilId, PerfilProfissionalCapaRepository.ComCapa::atualizadaEm));
        Map<UUID, String> nomes = enderecos.atuais(TenantContext.get());
        return todos.stream().map(p -> resposta(p, comFoto.get(p.getId()), comCapa.get(p.getId()), nomes.get(p.getUsuarioId()))
                .semWhatsapp()).toList();
    }

    @Transactional
    public PerfilResponse verificar(UUID perfilId, VerificacaoRequest r, UUID suporteId) {
        String fonte = Buscas.opcional(r.fonte());
        LocalDate hoje = FaixaDeData.hoje();
        List<FieldError> erros = new ArrayList<>();
        if (fonte == null || fonte.length() > 200) {
            erros.add(new FieldError("fonte", "Informe onde o registro foi conferido, com até 200 caracteres."));
        }
        if (r.validaAte() == null || r.validaAte().isBefore(hoje) || r.validaAte().isAfter(hoje.plusYears(2))) {
            erros.add(new FieldError("validaAte", "Informe uma validade de hoje até dois anos."));
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os dados da verificação.", "PERFIL_PROFISSIONAL_INVALIDO", erros);
        }
        travar();
        PerfilProfissional p = buscar(perfilId);
        if (!p.getVersao().equals(r.versao()) || p.getRegistroProfissional() == null
                || !p.getRegistroProfissional().equals(Buscas.opcional(r.registroProfissional()))) {
            throw conflito();
        }
        p.verificar(hoje, r.validaAte(), fonte, suporteId);
        perfis.saveAndFlush(p);
        auditoria.registrarEvento("PERFIL_PROFISSIONAL_VERIFICADO", "PERFIL_PROFISSIONAL", p.getId(), "Registrou a conferência de um registro profissional.");
        return resposta(p).semWhatsapp();
    }

    @Transactional
    public PerfilResponse removerVerificacao(UUID perfilId) {
        travar();
        PerfilProfissional p = buscar(perfilId);
        if (p.getVerificadoEm() != null) {
            p.removerVerificacao();
            perfis.saveAndFlush(p);
            auditoria.registrarEvento("PERFIL_PROFISSIONAL_VERIFICACAO_REMOVIDA", "PERFIL_PROFISSIONAL", p.getId(),
                    "Removeu a conferência de um registro profissional.");
        }
        return resposta(p).semWhatsapp();
    }

    /** O que o treinador pode destacar: os planos que a página mostra (os mesmos da inscrição). */
    @Transactional(readOnly = true)
    public List<PlanoDaPagina> planosParaDestacar() {
        return inscricoes.planosAMostrar();
    }

    /** Mesmo formato e teto da foto da vitrine (só JPEG sem metadados); o perfil precisa já ter sido salvo. */
    @Transactional
    public PerfilResponse gravarFoto(UUID usuarioId, byte[] recebido) {
        travar();
        PerfilProfissional p = perfis.findByUsuarioId(usuarioId).orElseThrow(() -> invalido("foto", "Salve o perfil antes de enviar a foto."));
        byte[] jpeg = imagemAceita(recebido);
        PerfilProfissionalFoto foto = fotos.findById(p.getId()).orElseGet(() -> new PerfilProfissionalFoto(p.getId()));
        foto.trocar(jpeg, Instant.now());
        fotos.saveAndFlush(foto);
        auditoria.registrarEvento("PERFIL_PROFISSIONAL_FOTO_ALTERADA", "PERFIL_PROFISSIONAL", p.getId(), "Trocou a foto do perfil profissional.");
        return resposta(p, foto.getAtualizadaEm());
    }

    /** A capa segue os limites e o teto diário da foto. */
    @Transactional
    public PerfilResponse gravarCapa(UUID usuarioId, byte[] recebido) {
        travar();
        PerfilProfissional p = perfis.findByUsuarioId(usuarioId).orElseThrow(() -> invalido("capa", "Salve o perfil antes de enviar a capa."));
        byte[] jpeg = imagemAceita(recebido);
        PerfilProfissionalCapa capa = capas.findById(p.getId()).orElseGet(() -> new PerfilProfissionalCapa(p.getId()));
        capa.trocar(jpeg, Instant.now());
        capas.saveAndFlush(capa);
        auditoria.registrarEvento("PERFIL_PROFISSIONAL_CAPA_ALTERADA", "PERFIL_PROFISSIONAL", p.getId(), "Trocou a capa do perfil profissional.");
        return resposta(p);
    }

    @Transactional
    public void removerCapa(UUID usuarioId) {
        travar();
        perfis.findByUsuarioId(usuarioId).ifPresent(p -> capas.findById(p.getId()).ifPresent(capa -> {
            capas.delete(capa);
            auditoria.registrarEvento("PERFIL_PROFISSIONAL_CAPA_REMOVIDA", "PERFIL_PROFISSIONAL", p.getId(), "Removeu a capa do perfil profissional.");
        }));
    }

    @Transactional(readOnly = true)
    public byte[] minhaCapa(UUID usuarioId) {
        return perfis.findByUsuarioId(usuarioId).flatMap(p -> capas.findById(p.getId())).map(PerfilProfissionalCapa::getJpeg)
                .orElseThrow(PerfilProfissionalService::semFoto);
    }

    /** Como {@link #foto(UUID)}: só depois de a busca pública confirmar que o perfil está visível. */
    @Transactional(readOnly = true)
    public byte[] capa(UUID perfilId) {
        return capas.findById(perfilId).map(PerfilProfissionalCapa::getJpeg).orElseThrow(PerfilProfissionalService::semFoto);
    }

    private byte[] imagemAceita(byte[] recebido) {
        byte[] jpeg = FotosDaVitrineService.limpar(recebido);
        if (!limite.fotoDaVitrineCabe(Objects.requireNonNull(TenantContext.get()), FOTOS_POR_DIA)) {
            throw FotoException.limiteDoDia();
        }
        return jpeg;
    }

    @Transactional
    public void removerFoto(UUID usuarioId) {
        travar();
        perfis.findByUsuarioId(usuarioId).ifPresent(p -> fotos.findById(p.getId()).ifPresent(foto -> {
            fotos.delete(foto);
            auditoria.registrarEvento("PERFIL_PROFISSIONAL_FOTO_REMOVIDA", "PERFIL_PROFISSIONAL", p.getId(), "Removeu a foto do perfil profissional.");
        }));
    }

    @Transactional(readOnly = true)
    public byte[] minhaFoto(UUID usuarioId) {
        return perfis.findByUsuarioId(usuarioId).flatMap(p -> fotos.findById(p.getId())).map(PerfilProfissionalFoto::getJpeg)
                .orElseThrow(PerfilProfissionalService::semFoto);
    }

    /** Chamado só depois de a busca pública confirmar que o perfil está visível. */
    @Transactional(readOnly = true)
    public byte[] foto(UUID perfilId) {
        return fotos.findById(perfilId).map(PerfilProfissionalFoto::getJpeg).orElseThrow(PerfilProfissionalService::semFoto);
    }

    /** O que o visitante veria agora, mesmo antes de publicar. */
    @Transactional(readOnly = true)
    public PerfilPublico previa(UUID usuarioId) {
        return perfis.findByUsuarioId(usuarioId).map(this::publico).orElseThrow(PerfilProfissionalService::naoEncontrado);
    }

    @Transactional(readOnly = true)
    public PerfilPublico publicoDe(UUID perfilId) {
        return publico(buscar(perfilId));
    }

    /** Quem recebe o "Quero conversar": o dono, o nome que a pessoa viu, o número e o texto que ela autoriza. */
    record Contato(UUID usuarioId, String nome, String whatsapp, String consentimento) {
    }

    @Transactional(readOnly = true)
    public Contato contato(UUID perfilId) {
        PerfilProfissional p = buscar(perfilId);
        return new Contato(p.getUsuarioId(), p.getNomePublico(), p.getWhatsapp(), consentimento(marcaDaSessao().nome()));
    }

    public static String consentimento(String consultoria) {
        return "Autorizo enviar meu nome e WhatsApp à consultoria " + consultoria + " para ela entrar em contato comigo.";
    }

    private PerfilPublico publico(PerfilProfissional p) {
        LocalDate hoje = FaixaDeData.hoje();
        MarcaPublica m = marcaDaSessao();
        Instant foto = fotoDe(p);
        List<PlanoDoPerfil> planos = !p.isMostrarPlanos() ? List.of() : inscricoes.planosAMostrar().stream()
                .map(x -> new PlanoDoPerfil(x.nome(), x.periodicidade().name(), x.valorCentavos(),
                        x.id().equals(p.getPlanoDestacadoId()))).toList();
        Instant capa = capaDe(p);
        String codigoDaLoja = null;
        if (vitrine.lojaEfetiva()) {
            PaginaResponse pagina = loja.ler();
            codigoDaLoja = pagina.paginaLigada() ? pagina.codigo() : null;
        }
        return new PerfilPublico(p.getCodigoPublico(), p.getNomePublico(), p.getApresentacao(), p.getFormacao(), p.getEspecialidades(),
                p.isAtendeOnline(), p.isAtendePresencial(), p.getCidade(), p.getUf(), p.getPrecoMensalCentavos(), p.getAvaliacaoInicial(),
                p.getRegistroProfissional(), p.registroVerificado(hoje) ? p.getVerificadoEm() : null, foto != null, foto,
                p.getWhatsapp() != null, planos,
                new MarcaDaLoja(m.nome(), m.corPrimaria(), m.fonteTitulo(), m.temaPadrao(), m.logoUrl()), codigoDaLoja,
                consentimento(m.nome()), atendimentos(p.getUsuarioId()), oferta(p), capa != null, capa,
                enderecos.atual(TenantContext.get(), p.getUsuarioId()));
    }

    /** A equipe na página pública da consultoria da sessão: a mesma regra da busca, perfil publicado de membro ativo, por nome. */
    @Transactional(readOnly = true)
    public List<MembroDaPagina> equipeDaPagina() {
        LocalDate hoje = FaixaDeData.hoje();
        return perfis.findByPublicadoTrue().stream()
                .filter(p -> usuarios.findById(p.getUsuarioId()).filter(Usuario::isAtivo).isPresent())
                .sorted(Comparator.comparing((PerfilProfissional p) -> Buscas.semAcento(p.getNomePublico()))
                        .thenComparing(PerfilProfissional::getId))
                .map(p -> {
                    Instant foto = fotoDe(p);
                    return new MembroDaPagina(p.getCodigoPublico(), p.getNomePublico(), p.getEspecialidades(),
                            p.registroVerificado(hoje) ? p.getVerificadoEm() : null, foto != null, foto, atendimentos(p.getUsuarioId()));
                }).toList();
    }

    /** Os links de reserva ativos, só de quem ainda pode mexer na agenda (senão o link responde 404). */
    private List<AtendimentoDoPerfil> atendimentos(UUID usuarioId) {
        if (usuarios.findById(usuarioId).filter(u -> u.isAtivo() && permissoes.codigos(u).contains("AGENDA_ALTERAR")).isEmpty()) {
            return List.of();
        }
        return reservas.findByMembroIdOrderByCriadoEmAscIdAsc(usuarioId).stream().filter(l -> !l.isRevogado())
                .map(l -> new AtendimentoDoPerfil(l.getCodigo(), l.getNome(), l.getDuracaoMinutos())).toList();
    }

    private MarcaPublica marcaDaSessao() {
        return marcas.marca(TenantContext.get());
    }

    private Instant fotoDe(PerfilProfissional p) {
        return fotos.quaisTemFoto(List.of(p.getId())).stream().map(PerfilProfissionalFotoRepository.ComFoto::atualizadaEm)
                .findFirst().orElse(null);
    }

    private Instant capaDe(PerfilProfissional p) {
        return capas.atualizadaEm(p.getId()).orElse(null);
    }

    private List<ItemDaOferta> oferta(PerfilProfissional p) {
        return p.getOferta() == null ? List.of() : List.of(json.readValue(p.getOferta(), ItemDaOferta[].class));
    }

    private PerfilResponse resposta(PerfilProfissional p) {
        return resposta(p, fotoDe(p));
    }

    private PerfilResponse resposta(PerfilProfissional p, Instant foto) {
        return resposta(p, foto, capaDe(p), enderecos.atual(TenantContext.get(), p.getUsuarioId()));
    }

    private PerfilResponse resposta(PerfilProfissional p, Instant foto, Instant capa, String endereco) {
        Verificacao v = p.getVerificadoEm() == null ? null : new Verificacao(p.getVerificadoEm(), p.getVerificadoAte(),
                p.getVerificadoFonte(), p.registroVerificado(FaixaDeData.hoje()));
        return new PerfilResponse(p.getId(), p.getCodigoPublico(), p.isPublicado(), p.getNomePublico(), p.getApresentacao(), p.getFormacao(),
                p.getEspecialidades(), p.isAtendeOnline(), p.isAtendePresencial(), p.getCidade(), p.getUf(), p.getPrecoMensalCentavos(),
                p.isMostrarPlanos(), p.getAvaliacaoInicial(), p.getWhatsapp(), p.getRegistroProfissional(), v, foto != null, foto,
                p.getVersao(), oferta(p), p.getPlanoDestacadoId(), capa != null, capa, endereco);
    }

    /** Linha sem texto é descartada (o app não inventa nenhuma); ícone fora da lista, linha longa ou a sexta linha recusam. */
    static List<ItemDaOferta> linhasDaOferta(List<ItemDaOferta> enviadas) {
        List<ItemDaOferta> linhas = enviadas.stream().filter(i -> i != null && Buscas.opcional(i.texto()) != null)
                .map(i -> new ItemDaOferta(i.icone(), i.texto().strip())).toList();
        String erro = linhas.size() > LINHAS_DA_OFERTA ? "Use até " + LINHAS_DA_OFERTA + " linhas."
                : linhas.stream().anyMatch(i -> i.texto().length() > LETRAS_DA_OFERTA) ? "Use até " + LETRAS_DA_OFERTA + " caracteres por linha."
                : linhas.stream().anyMatch(i -> i.icone() == null || !ICONES_DA_OFERTA.contains(i.icone())) ? "Escolha o ícone de cada linha."
                : null;
        if (erro != null) {
            throw invalido("oferta", erro);
        }
        return linhas;
    }

    static PerfilProfissional.Dados validar(PerfilRequest r, String oferta) {
        List<FieldError> erros = new ArrayList<>();
        String nome = texto(erros, "nomePublico", r.nomePublico(), 120);
        if (nome == null || nome.length() < 2) {
            erros.add(new FieldError("nomePublico", "Informe o nome com pelo menos 2 letras."));
        }
        String uf = Buscas.opcional(r.uf());
        if (uf != null && !Formatos.UFS.contains(uf)) {
            erros.add(new FieldError("uf", "Escolha um estado da lista."));
        }
        Long preco = r.precoMensalCentavos();
        if (preco != null && (preco < 1 || preco > PRECO_MAXIMO)) {
            erros.add(new FieldError("precoMensalCentavos", "Informe um valor de até R$ 1.000.000,00."));
        }
        String whatsapp = null;
        try {
            whatsapp = Formatos.telefone(r.whatsapp());
        } catch (br.com.plataforma.comum.web.BadRequestException e) {
            erros.add(new FieldError("whatsapp", e.getMessage()));
        }
        PerfilProfissional.Dados dados = new PerfilProfissional.Dados(nome, texto(erros, "apresentacao", r.apresentacao(), 1000),
                texto(erros, "formacao", r.formacao(), 500), texto(erros, "especialidades", r.especialidades(), 200),
                Boolean.TRUE.equals(r.atendeOnline()), Boolean.TRUE.equals(r.atendePresencial()), texto(erros, "cidade", r.cidade(), 80),
                uf, preco, Boolean.TRUE.equals(r.mostrarPlanos()), texto(erros, "avaliacaoInicial", r.avaliacaoInicial(), 200), whatsapp,
                texto(erros, "registroProfissional", r.registroProfissional(), 40), "[]".equals(oferta) ? null : oferta,
                r.planoDestacadoId());
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os dados do perfil.", "PERFIL_PROFISSIONAL_INVALIDO", erros);
        }
        return dados;
    }

    private static String texto(List<FieldError> erros, String campo, String bruto, int maximo) {
        String limpo = Buscas.opcional(bruto);
        if (limpo != null && limpo.length() > maximo) {
            erros.add(new FieldError(campo, "Use até " + maximo + " caracteres."));
        }
        return limpo;
    }

    private static void exigirPublicavel(PerfilProfissional p) {
        List<FieldError> erros = new ArrayList<>();
        if (!p.isAtendeOnline() && !p.isAtendePresencial()) {
            erros.add(new FieldError("atendeOnline", "Marque atendimento online, presencial ou os dois."));
        }
        if (p.isAtendePresencial() && p.getCidade() == null) {
            erros.add(new FieldError("cidade", "Informe a cidade do atendimento presencial."));
        }
        if (p.isAtendePresencial() && p.getUf() == null) {
            erros.add(new FieldError("uf", "Informe o estado do atendimento presencial."));
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Complete o perfil para publicar.", "PERFIL_PROFISSIONAL_INVALIDO", erros);
        }
    }

    private void travar() {
        consultorias.travar(TenantContext.get());
    }

    private PerfilProfissional buscar(UUID id) {
        return perfis.findById(id).orElseThrow(PerfilProfissionalService::naoEncontrado);
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira os dados do perfil.", "PERFIL_PROFISSIONAL_INVALIDO", List.of(new FieldError(campo, mensagem)));
    }

    private static ConflictException conflito() {
        return new ConflictException("Outra pessoa ou aba alterou o perfil. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
    }

    private static NaoEncontradoException naoEncontrado() {
        return new NaoEncontradoException("Perfil não encontrado.");
    }

    private static NaoEncontradoException semFoto() {
        return new NaoEncontradoException("Foto não encontrada.");
    }
}
