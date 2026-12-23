package br.com.treinos.api.fotos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.anamneses.Anamnese;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.LogoRepositorio;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.execucao.RegistroPeso;
import br.com.treinos.api.execucao.RegistroPesoRepository;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Linha do tempo das fotos já enviadas e a imagem de comparação para divulgação.
 * A imagem nasce aqui e não fica gravada: o servidor já tem os bytes, a autorização é conferida num lugar só
 * e a web e o celular recebem o mesmo JPEG ou o mesmo ZIP, sem texto e sem EXIF.
 */
@Service
public class ComparacaoDeFotosService {

    public record Item(UUID fotoId, String origem, UUID origemId, LocalDate data, String perguntaId,
                       String posicao, int ordem, BigDecimal pesoKg) {
    }

    public record UsoDeImagem(Instant autorizadoEm) {
    }

    public record PedidoDeUso(boolean autorizado) {
    }

    /**
     * Ajuste do treinador para uma foto (regra em {@link EnquadramentoDaFoto}): vale para todos os formatos pedidos. Não é dado
     * sensível e não vai à auditoria, mas os valores também não vão a log nem a mensagem de erro. Objetos, e não primitivos,
     * para o campo ausente ser recusado; a rotação é {@code Double} para 90,5 não virar 90 calado.
     */
    public record Ajuste(UUID fotoId, Double zoom, Double centroX, Double centroY, Double rotacao) {
    }

    public enum FormatoPedido {
        STORIES, FEED, AMBOS
    }

    /** JPEG único ou ZIP já nomeado. Nada disso fica gravado. Classe, e não record: o byte[] no record é recusado. */
    public static final class ArquivoComparacao {
        private final byte[] bytes;
        private final String nome;
        private final MediaType tipo;

        ArquivoComparacao(byte[] bytes, String nome, MediaType tipo) {
            this.bytes = bytes;
            this.nome = nome;
            this.tipo = tipo;
        }

        public byte[] bytes() {
            return bytes;
        }

        public String nome() {
            return nome;
        }

        public MediaType tipo() {
            return tipo;
        }
    }

    static {
        // O padrão do JDK grava um arquivo temporário em disco para cada fluxo lido: dado de aluno não vai para o disco.
        // Estado global da JVM (vale para todo ImageIO do processo); hoje só esta classe usa ImageIO no código de produção.
        ImageIO.setUseCache(false);
    }

    private static final String RESUMO_AUTORIZADO = "Autorizou o uso das fotos.";
    private static final String RESUMO_REVOGADO = "Revogou o uso das fotos.";
    static final String RESUMO_GERADA = "Gerou uma imagem de comparação de fotos.";
    private static final String RESUMO_BAIXADA = "Baixou uma foto de evolução do aluno.";
    private static final String RESUMO_EXCLUIDA = "Excluiu uma foto de evolução do aluno.";

    private final AtualizacaoFotoRepository fotos;
    private final FotoHistoricaRepository historicas;
    private final AlunoRepository alunos;
    private final RegistroPesoRepository pesos;
    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final FotosProperties propriedades;
    private final LogoRepositorio logos;
    private final Auditoria auditoria;
    private final LimiteTentativas limite;
    private final FotoRemocaoRepositorio remocoes;
    private final JsonMapper json;
    private final TransactionTemplate leitura;
    private final TransactionTemplate gravacao;

    public ComparacaoDeFotosService(AtualizacaoFotoRepository fotos, FotoHistoricaRepository historicas, AlunoRepository alunos,
                                    RegistroPesoRepository pesos, ObjectProvider<ArmazenamentoDeFotos> armazenamento,
                                    FotosProperties propriedades, LogoRepositorio logos, Auditoria auditoria,
                                    LimiteTentativas limite, FotoRemocaoRepositorio remocoes, JsonMapper json,
                                    PlatformTransactionManager transacoes) {
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setReadOnly(true);
        this.gravacao = new TransactionTemplate(transacoes);
        this.fotos = fotos;
        this.historicas = historicas;
        this.alunos = alunos;
        this.pesos = pesos;
        this.armazenamento = armazenamento;
        this.propriedades = propriedades;
        this.logos = logos;
        this.auditoria = auditoria;
        this.limite = limite;
        this.remocoes = remocoes;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<Item> linhaDoTempo(UUID alunoId) {
        if (alunos.findById(alunoId).isEmpty()) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
        return montar(alunoId, AcessoAtual.pode("ANAMNESE_LER"));
    }

    @Transactional(readOnly = true)
    public List<Item> linhaDoTempoDoAluno(UsuarioAutenticado eu) {
        return montar(AlunoAppService.alunoDaSessao(eu), true);
    }

    @Transactional(readOnly = true)
    public UsoDeImagem usoDeImagem(UsuarioAutenticado eu) {
        Aluno aluno = alunos.findById(AlunoAppService.alunoDaSessao(eu))
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        return new UsoDeImagem(aluno.getUsoDeImagemAutorizadoEm());
    }

    /** Só muda o que o aluno pediu, e a auditoria sai apenas quando o estado muda. */
    @Transactional
    public UsoDeImagem definirUsoDeImagem(UsuarioAutenticado eu, boolean autorizado) {
        Aluno aluno = alunos.buscarParaAlterar(AlunoAppService.alunoDaSessao(eu))
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        boolean estava = aluno.getUsoDeImagemAutorizadoEm() != null;
        if (autorizado == estava) {
            return new UsoDeImagem(aluno.getUsoDeImagemAutorizadoEm());
        }
        Instant quando = autorizado ? Instant.now() : null;
        aluno.definirUsoDeImagem(quando);
        auditoria.registrarEvento(autorizado ? "USO_DE_IMAGEM_AUTORIZADO" : "USO_DE_IMAGEM_REVOGADO",
                "ALUNO", aluno.getId(), autorizado ? RESUMO_AUTORIZADO : RESUMO_REVOGADO);
        return new UsoDeImagem(quando);
    }

    /** O que a leitura do banco entrega ao resto: só chaves do bucket, nomes e a logo; nenhuma entidade. */
    private record Preparo(ArmazenamentoDeFotos bucket, List<List<String>> chavesPorImagem, List<String> posicaoPorImagem,
                           LogoRepositorio.Logo logo) {
    }

    /**
     * JPEG ou ZIP da comparação, na ordem pedida. Nada é gravado. Sem autorização do aluno, 409.
     * Foto de outro aluno, pendente, removida ou (sem {@code ANAMNESE_LER}) de anamnese: 404. Logo pedida sem arquivo: 422.
     * Cada imagem leva de 2 a 4 fotos. De 1 a 6 imagens. {@code ajustes} (nulo ou vazio = cobrir centralizado, sem giro):
     * um por foto pedida, no máximo; fora da regra, 422 {@code AJUSTE_INVALIDO}. Foto sem ajuste segue o caminho de sempre
     * ({@link #recorte}), byte a byte.
     * <p>
     * NÃO é transacional, de propósito. (1) O limite conta primeiro, sem transação: a tentativa que falha continua contada.
     * (2) Uma transação curta só lê o banco. (3) O bucket, a decodificação, o desenho e o ZIP rodam sem transação nem conexão
     * do banco presa. (4) A auditoria é uma escrita curta no fim, só se a imagem foi gerada.
     */
    public ArquivoComparacao gerar(UsuarioAutenticado eu, UUID alunoId, FormatoPedido formato, boolean comLogo,
                                   List<List<UUID>> imagens, List<Ajuste> ajustes) {
        limite.comparacaoDeFotos(eu.usuarioId());
        List<Ajuste> pedidos = ajustes == null ? List.of() : ajustes;
        Preparo preparo = leitura.execute(status -> preparar(alunoId, comLogo, imagens, pedidos));
        Map<UUID, Integer> indiceDoAjuste = new HashMap<>();
        for (int k = 0; k < pedidos.size(); k++) {
            indiceDoAjuste.put(pedidos.get(k).fotoId(), k);
        }
        BufferedImage marca = preparo.logo() == null ? null : decodificar(preparo.logo().bytes(), List.of());
        List<LayoutDaComparacao.Formato> quadros = formato == FormatoPedido.AMBOS
                ? List.of(LayoutDaComparacao.Formato.STORIES, LayoutDaComparacao.Formato.FEED)
                : List.of(formato == FormatoPedido.FEED ? LayoutDaComparacao.Formato.FEED : LayoutDaComparacao.Formato.STORIES);
        List<List<String>> caminhos = new ArrayList<>();
        List<List<byte[]>> arquivos = new ArrayList<>();
        for (int q = 0; q < quadros.size(); q++) {
            caminhos.add(new ArrayList<>());
            arquivos.add(new ArrayList<>());
        }
        // Uma imagem de cada vez: cada foto pertence a uma imagem só (validarGrupos), então é baixada e decodificada uma
        // vez, mesmo com os dois formatos, e só as fotos da imagem em curso ficam na memória.
        for (int i = 0; i < preparo.chavesPorImagem().size(); i++) {
            List<String> chaves = preparo.chavesPorImagem().get(i);
            List<Preparada> fotosDaImagem = new ArrayList<>();
            for (int j = 0; j < chaves.size(); j++) {
                Integer k = indiceDoAjuste.get(imagens.get(i).get(j));
                Ajuste ajuste = k == null ? null : pedidos.get(k);
                Decodificada foto = decodificarComTamanho(preparo.bucket().ler(chaves.get(j)),
                        alvosDaFoto(quadros, chaves.size(), j, ajuste));
                if (ajuste != null) {
                    exigirZoomNaFaixa(foto, quadros, chaves.size(), j, ajuste, k);
                }
                fotosDaImagem.add(new Preparada(ajuste == null ? foto.imagem() : girar(foto.imagem(), rotacao(ajuste)),
                        foto.largura(), foto.altura(), ajuste));
            }
            for (int q = 0; q < quadros.size(); q++) {
                LayoutDaComparacao.Formato quadro = quadros.get(q);
                LayoutDaComparacao.Layout layout = LayoutDaComparacao.montar(quadro, fotosDaImagem.size(), marca != null,
                        marca == null ? 0 : marca.getWidth(), marca == null ? 0 : marca.getHeight());
                String pasta = quadro == LayoutDaComparacao.Formato.STORIES ? "Stories" : "Feed";
                caminhos.get(q).add(pasta + "/" + nomeDaEntrada(i + 1, preparo.posicaoPorImagem().get(i)));
                arquivos.get(q).add(desenhar(layout, fotosDaImagem, marca));
            }
        }
        ArquivoComparacao arquivo;
        if (imagens.size() == 1 && formato != FormatoPedido.AMBOS) {
            String nome = formato == FormatoPedido.FEED ? "feed.jpg" : "stories.jpg";
            arquivo = new ArquivoComparacao(arquivos.get(0).get(0), nome, MediaType.IMAGE_JPEG);
        } else {
            arquivo = new ArquivoComparacao(zip(caminhos.stream().flatMap(List::stream).toList(),
                    arquivos.stream().flatMap(List::stream).toList()), "comparacao.zip", MediaType.parseMediaType("application/zip"));
        }
        gravacao.executeWithoutResult(status ->
                auditoria.registrarEvento("COMPARACAO_DE_FOTOS_GERADA", "ALUNO", alunoId, RESUMO_GERADA));
        return arquivo;
    }

    /**
     * Tudo o que precisa do banco, numa transação curta e somente leitura. A ordem das recusas é a de sempre:
     * aluno (404), autorização de uso (409), quantidades (400), logo (422), bucket (503), fotos (404).
     */
    private Preparo preparar(UUID alunoId, boolean comLogo, List<List<UUID>> imagens, List<Ajuste> ajustes) {
        Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        if (aluno.getUsoDeImagemAutorizadoEm() == null) {
            throw new ConflictException("O aluno não autorizou o uso das fotos.", "USO_DE_IMAGEM_NAO_AUTORIZADO");
        }
        validarGrupos(imagens);
        validarAjustes(imagens, ajustes);
        boolean comAnamnese = AcessoAtual.pode("ANAMNESE_LER");
        Map<UUID, String> posicoes = new HashMap<>();
        for (Item item : montar(alunoId, comAnamnese)) {
            posicoes.put(item.fotoId(), item.posicao());
        }
        LogoRepositorio.Logo logo = null;
        if (comLogo) {
            logo = logos.ler(TenantContext.get()).orElseThrow(() -> new ValidacaoException(
                    "A consultoria não tem logo.", "SEM_LOGO", List.of()));
        }
        ArmazenamentoDeFotos bucket = propriedades.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            throw FotoException.indisponivel();
        }
        List<List<String>> chaves = new ArrayList<>();
        List<String> posicaoPorImagem = new ArrayList<>();
        for (List<UUID> ids : imagens) {
            List<String> daImagem = new ArrayList<>();
            for (UUID id : ids) {
                daImagem.add(objetoDe(alunoId, id, comAnamnese).chave());
            }
            chaves.add(List.copyOf(daImagem));
            posicaoPorImagem.add(posicoes.get(ids.getFirst()));
        }
        return new Preparo(bucket, List.copyOf(chaves), posicaoPorImagem, logo);
    }

    /**
     * Os lugares que a foto {@code indice} ocupa, um por formato pedido: a decodificação serve a todos. Com ajuste, o lugar
     * cresce com o zoom (a janela na foto encolhe na mesma proporção) e, com a foto deitada (90/270), largura e altura
     * trocam, porque a subamostragem olha a foto antes do giro.
     */
    private static List<Alvo> alvosDaFoto(List<LayoutDaComparacao.Formato> quadros, int fotosNaImagem, int indice, Ajuste ajuste) {
        List<Alvo> alvos = new ArrayList<>();
        for (LayoutDaComparacao.Formato quadro : quadros) {
            LayoutDaComparacao.Retangulo lugar = LayoutDaComparacao.montar(quadro, fotosNaImagem, false, 0, 0).fotos().get(indice);
            if (ajuste == null) {
                alvos.add(new Alvo(lugar.largura(), lugar.altura()));
                continue;
            }
            int largura = (int) Math.ceil(lugar.largura() * ajuste.zoom());
            int altura = (int) Math.ceil(lugar.altura() * ajuste.zoom());
            boolean deitada = rotacao(ajuste) == 90 || rotacao(ajuste) == 270;
            alvos.add(deitada ? new Alvo(altura, largura) : new Alvo(largura, altura));
        }
        return alvos;
    }

    /** O que não depende da foto: cada ajuste aponta para uma foto pedida, sem repetir, com campos dentro da faixa. */
    private static void validarAjustes(List<List<UUID>> imagens, List<Ajuste> ajustes) {
        Set<UUID> pedidas = new HashSet<>();
        imagens.forEach(pedidas::addAll);
        Set<UUID> vistas = new HashSet<>();
        List<ApiError.FieldError> problemas = new ArrayList<>();
        for (int k = 0; k < ajustes.size(); k++) {
            Ajuste a = ajustes.get(k);
            String campo = "ajustes[" + k + "]";
            if (a == null) {
                problemas.add(new ApiError.FieldError(campo, "Informe o ajuste da foto."));
                continue;
            }
            if (a.fotoId() == null || !pedidas.contains(a.fotoId())) {
                problemas.add(new ApiError.FieldError(campo + ".fotoId", "A foto não está na comparação."));
            } else if (!vistas.add(a.fotoId())) {
                problemas.add(new ApiError.FieldError(campo + ".fotoId", "A foto já tem um ajuste."));
            }
            if (a.zoom() == null || !EnquadramentoDaFoto.zoomPossivel(a.zoom())) {
                problemas.add(new ApiError.FieldError(campo + ".zoom", "Use um zoom de até 3 vezes."));
            }
            if (a.centroX() == null || !EnquadramentoDaFoto.centroValido(a.centroX())) {
                problemas.add(new ApiError.FieldError(campo + ".centroX", "O centro vai de 0 a 1."));
            }
            if (a.centroY() == null || !EnquadramentoDaFoto.centroValido(a.centroY())) {
                problemas.add(new ApiError.FieldError(campo + ".centroY", "O centro vai de 0 a 1."));
            }
            if (a.rotacao() == null || !EnquadramentoDaFoto.rotacaoValida(a.rotacao())) {
                problemas.add(new ApiError.FieldError(campo + ".rotacao", "Gire de 90 em 90 graus."));
            }
        }
        if (!problemas.isEmpty()) {
            throw ajusteInvalido(problemas);
        }
    }

    /**
     * O limite de baixo do zoom depende da foto e do lugar: conferido com as dimensões do arquivo (as mesmas que o app vê),
     * em cada formato pedido. Com "Os dois", o zoom precisa valer no formato mais exigente.
     */
    private static void exigirZoomNaFaixa(Decodificada foto, List<LayoutDaComparacao.Formato> quadros, int fotosNaImagem,
                                          int indice, Ajuste ajuste, int k) {
        for (LayoutDaComparacao.Formato quadro : quadros) {
            LayoutDaComparacao.Retangulo lugar = LayoutDaComparacao.montar(quadro, fotosNaImagem, false, 0, 0).fotos().get(indice);
            if (!EnquadramentoDaFoto.zoomNaFaixa(foto.largura(), foto.altura(), lugar.largura(), lugar.altura(),
                    rotacao(ajuste), ajuste.zoom())) {
                throw ajusteInvalido(List.of(new ApiError.FieldError("ajustes[" + k + "].zoom",
                        "Com esse zoom a foto fica menor que a foto inteira.")));
            }
        }
    }

    private static ValidacaoException ajusteInvalido(List<ApiError.FieldError> problemas) {
        return new ValidacaoException("Confira os ajustes das fotos.", "AJUSTE_INVALIDO", problemas);
    }

    private static int rotacao(Ajuste ajuste) {
        return ajuste.rotacao().intValue();
    }

    private static void validarGrupos(List<List<UUID>> imagens) {
        if (imagens == null || imagens.isEmpty() || imagens.size() > 6) {
            throw new br.com.plataforma.comum.web.BadRequestException("A comparação usa de 1 a 6 imagens.");
        }
        Set<UUID> vistos = new HashSet<>();
        for (List<UUID> ids : imagens) {
            if (ids == null || ids.size() < 2 || ids.size() > 4 || ids.contains(null) || new HashSet<>(ids).size() != ids.size()) {
                throw new br.com.plataforma.comum.web.BadRequestException("Cada imagem usa de 2 a 4 fotos.");
            }
            for (UUID id : ids) {
                if (!vistos.add(id)) {
                    throw new br.com.plataforma.comum.web.BadRequestException("Cada imagem usa de 2 a 4 fotos.");
                }
            }
        }
    }

    /**
     * Bytes de uma foto de evolução (de atualização, de anamnese ou antiga) para a equipe guardar no aparelho dela, com a
     * auditoria de quem baixou. Fora do alcance: 404. O bucket é lido sem transação aberta.
     */
    public byte[] baixar(UUID alunoId, UUID fotoId) {
        ArmazenamentoDeFotos bucket = propriedades.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            throw FotoException.indisponivel();
        }
        boolean comAnamnese = AcessoAtual.pode("ANAMNESE_LER");
        ObjetoDeFoto objeto = leitura.execute(s -> objetoDe(alunoId, fotoId, comAnamnese));
        byte[] bytes = bucket.ler(objeto.chave());
        gravacao.executeWithoutResult(s -> auditoria.registrarEvento("FOTO_BAIXADA", "ALUNO", alunoId, RESUMO_BAIXADA));
        return bytes;
    }

    /**
     * A equipe exclui uma foto enviada pelo aluno (atualização ou anamnese): sai da linha do tempo na hora e o arquivo vai para a
     * fila de remoção. Além da permissão da rota, pede alterar o módulo de origem (403). A antiga sai pela rota dela ({@link FotoHistoricaService#remover}). A resposta enviada não muda: a tela
     * mostra "Foto excluída" no lugar.
     */
    @Transactional
    public void excluir(UUID alunoId, UUID fotoId) {
        boolean comAnamnese = AcessoAtual.pode("ANAMNESE_LER");
        AtualizacaoFoto foto = fotos.findById(fotoId).filter(f -> aoAlcance(f, alunoId, comAnamnese))
                .orElseThrow(() -> new NaoEncontradoException("Foto não encontrada."));
        AcessoAtual.exigir(foto.getAnamneseId() == null ? "ATUALIZACAO_RESPONDER" : "ANAMNESE_ALTERAR");
        // Condição dentro do UPDATE: de duas exclusões ao mesmo tempo, só uma enfileira e audita.
        if (fotos.removerDaEquipe(fotoId, alunoId, Instant.now()) == 0) {
            throw new NaoEncontradoException("Foto não encontrada.");
        }
        remocoes.enfileirar(List.of(ObjetoDeFoto.de(foto)));
        auditoria.registrarEvento("FOTO_EXCLUIDA", "ALUNO", alunoId, RESUMO_EXCLUIDA);
    }

    private static boolean aoAlcance(AtualizacaoFoto f, UUID alunoId, boolean comAnamnese) {
        return alunoId.equals(f.getAlunoId()) && f.getPerguntaId() != null && f.getRemovidaEm() == null
                && (comAnamnese || f.getAnamneseId() == null);
    }

    /**
     * Foto de anamnese sem {@code ANAMNESE_LER} é "não encontrada", como a de outro aluno: não revela que existe. A foto antiga
     * (histórica) é do aluno e vale na comparação como as outras.
     */
    private ObjetoDeFoto objetoDe(UUID alunoId, UUID id, boolean comAnamnese) {
        return fotos.findById(id).filter(f -> aoAlcance(f, alunoId, comAnamnese))
                .map(ObjetoDeFoto::de)
                .or(() -> historicas.findById(id).filter(f -> alunoId.equals(f.getAlunoId())).map(ObjetoDeFoto::de))
                .orElseThrow(() -> new NaoEncontradoException("Foto não encontrada."));
    }

    /**
     * {@code 01-frente.jpg}. Pose conhecida vira nome curto; o resto vira slug.
     * Só letras, números e hífen, para o nome não sair da pasta do ZIP.
     */
    static String nomeDaEntrada(int ordem, String posicao) {
        String pose = poseDoTexto(posicao);
        String normal = pose != null ? pose : slug(posicao);
        return "%02d-%s.jpg".formatted(ordem, normal);
    }

    /** frente, costas, lado-esquerdo, lado ou lado-direito. Palavra inteira: "colados" não vira lado. */
    static String poseDoTexto(String posicao) {
        Set<String> palavras = new HashSet<>();
        for (String palavra : semAcento(posicao).split("[^a-z0-9]+")) {
            if (!palavra.isEmpty()) {
                palavras.add(palavra);
            }
        }
        if (palavras.contains("livre")) {
            return null;
        }
        boolean lado = palavras.contains("lado");
        if (lado && palavras.contains("esquerdo")) {
            return "lado-esquerdo";
        }
        if (lado && palavras.contains("direito")) {
            return "lado-direito";
        }
        if (lado) {
            return "lado";
        }
        if (palavras.contains("frente")) {
            return "frente";
        }
        if (palavras.contains("costas")) {
            return "costas";
        }
        return null;
    }

    private static String slug(String posicao) {
        String normal = semAcento(posicao).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-+|-+$)", "");
        return normal.isBlank() ? "foto" : normal;
    }

    private static String semAcento(String texto) {
        if (texto == null || texto.isBlank()) {
            return "";
        }
        return Normalizer.normalize(texto, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replace('-', ' ')
                .replace('_', ' ');
    }

    /** {@code comAnamnese} falso omite as fotos de anamnese (a equipe sem {@code ANAMNESE_LER}); o aluno vê as próprias. */
    private List<Item> montar(UUID alunoId, boolean comAnamnese) {
        Map<LocalDate, BigDecimal> pesosDoDia = new HashMap<>();
        for (RegistroPeso peso : pesos.findByAlunoIdOrderByDataAsc(alunoId)) {
            pesosDoDia.putIfAbsent(peso.getData(), peso.getPesoKg());
        }
        List<Item> itens = new ArrayList<>();
        for (LinhaDaFoto linha : fotos.linhaDoTempo(alunoId)) {
            Item item = itemDe(linha, pesosDoDia);
            if (item != null && (comAnamnese || !"ANAMNESE".equals(item.origem()))) {
                itens.add(item);
            }
        }
        for (FotoHistorica foto : historicas.findByAlunoId(alunoId)) {
            // origemId = a própria foto (não há atualização nem anamnese); o grupo da comparação é a posição, não uma pergunta.
            itens.add(new Item(foto.getId(), "HISTORICO", foto.getId(), foto.getDataDaFoto(), foto.getPosicao().idDoGrupo(),
                    foto.getPosicao().rotulo(), 0, pesosDoDia.get(foto.getDataDaFoto())));
        }
        itens.sort(Comparator.comparing(Item::data).thenComparingInt(Item::ordem).thenComparing(Item::fotoId));
        return itens;
    }

    private Item itemDe(LinhaDaFoto linha, Map<LocalDate, BigDecimal> pesosDoDia) {
        if (linha.atualizacaoId() != null && ("ENVIADA".equals(linha.estadoAtualizacao()) || "REVISADA".equals(linha.estadoAtualizacao()))) {
            LocalDate data = linha.dataAtualizacao();
            return new Item(linha.fotoId(), "ATUALIZACAO", linha.atualizacaoId(), data, linha.perguntaId(),
                    rotulo(linha.conteudoAtualizacao(), linha.perguntaId()),
                    ordem(linha.respostasAtualizacao(), linha.perguntaId(), linha.fotoId()),
                    data == null ? null : pesosDoDia.get(data));
        }
        if (linha.anamneseId() != null && (linha.situacaoAnamnese() == Anamnese.Situacao.ENVIADA
                || linha.situacaoAnamnese() == Anamnese.Situacao.REVISADA) && linha.enviadaAnamnese() != null) {
            LocalDate data = linha.enviadaAnamnese().atZone(Fuso.BRASILIA).toLocalDate();
            return new Item(linha.fotoId(), "ANAMNESE", linha.anamneseId(), data, linha.perguntaId(),
                    rotulo(linha.conteudoAnamnese(), linha.perguntaId()),
                    ordem(linha.respostasAnamnese(), linha.perguntaId(), linha.fotoId()),
                    pesosDoDia.get(data));
        }
        return null;
    }

    private String rotulo(String conteudo, String perguntaId) {
        if (conteudo == null || conteudo.isBlank()) {
            return perguntaId;
        }
        JsonNode raiz = json.readTree(conteudo);
        for (JsonNode secao : raiz.path("secoes")) {
            for (JsonNode pergunta : secao.path("perguntas")) {
                if (perguntaId.equals(pergunta.path("id").asString())) {
                    String texto = pergunta.path("rotulo").asString("");
                    return texto.isBlank() ? perguntaId : texto;
                }
            }
        }
        return perguntaId;
    }

    private int ordem(String respostas, String perguntaId, UUID fotoId) {
        if (respostas == null || respostas.isBlank()) {
            return 0;
        }
        JsonNode lista = json.readTree(respostas).path(perguntaId);
        int i = 0;
        for (JsonNode item : lista) {
            if (fotoId.toString().equalsIgnoreCase(item.asString())) {
                return i;
            }
            i++;
        }
        return 0;
    }

    /** Tamanho em que a foto vai aparecer na imagem final. */
    record Alvo(int largura, int altura) {
    }

    /**
     * Decodifica uma vez, já reduzida: se a foto é muito maior do que o maior lugar que ela vai ocupar, o leitor pula
     * linhas e colunas inteiras (subamostragem) e o bitmap grande nem chega a existir. O fator é inteiro e nunca passa de
     * quantas vezes a foto excede o lugar, então o recorte que cobre o lugar continua com pelo menos o tamanho dele e o
     * {@code recorte} só reduz o que sobra (menos de 2x). Sem alvos (a logo), decodifica inteira. Lê de um fluxo em
     * memória: nenhum arquivo temporário.
     */
    static BufferedImage decodificar(byte[] bytes, List<Alvo> alvos) {
        return decodificarComTamanho(bytes, alvos).imagem();
    }

    /** A imagem decodificada (talvez reduzida) e as dimensões do arquivo, que o enquadramento usa. */
    record Decodificada(BufferedImage imagem, int largura, int altura) {
    }

    /** Foto pronta para desenhar: já girada; {@code largura} e {@code altura} são as do arquivo, antes do giro. */
    private record Preparada(BufferedImage imagem, int largura, int altura, Ajuste ajuste) {
    }

    private static Decodificada decodificarComTamanho(byte[] bytes, List<Alvo> alvos) {
        try (ImageInputStream entrada = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> leitores = ImageIO.getImageReaders(entrada);
            if (!leitores.hasNext()) {
                throw imagemInvalida();
            }
            ImageReader leitor = leitores.next();
            try {
                leitor.setInput(entrada, true, true);
                ImageReadParam parametros = leitor.getDefaultReadParam();
                int largura = leitor.getWidth(0);
                int altura = leitor.getHeight(0);
                int passo = passoDeSubamostragem(largura, altura, alvos);
                if (passo > 1) {
                    parametros.setSourceSubsampling(passo, passo, 0, 0);
                }
                BufferedImage imagem = leitor.read(0, parametros);
                if (imagem == null) {
                    throw imagemInvalida();
                }
                return new Decodificada(imagem, largura, altura);
            } finally {
                leitor.dispose();
            }
        } catch (ValidacaoException e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            throw imagemInvalida();
        }
    }

    /** O JPEG com o lado maior até {@code ladoMaximo}, sem metadados: o tamanho que vai ao assistente de IA. */
    public static byte[] reduzida(byte[] jpeg, int ladoMaximo) {
        BufferedImage origem = decodificar(jpeg, List.of(new Alvo(ladoMaximo, ladoMaximo)));
        double escala = Math.min(1, ladoMaximo / (double) Math.max(origem.getWidth(), origem.getHeight()));
        BufferedImage saida = new BufferedImage(Math.max(1, (int) Math.round(origem.getWidth() * escala)),
                Math.max(1, (int) Math.round(origem.getHeight() * escala)), BufferedImage.TYPE_INT_RGB);
        Graphics2D g = saida.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(origem, 0, 0, saida.getWidth(), saida.getHeight(), null);
        } finally {
            g.dispose();
        }
        return JpegSemMetadados.limpar(jpeg(saida));
    }

    /** Quantas vezes a foto excede o menor lugar necessário (cobrir o lugar), arredondado para baixo; no mínimo 1. */
    static int passoDeSubamostragem(int largura, int altura, List<Alvo> alvos) {
        double menor = Double.MAX_VALUE;
        for (Alvo alvo : alvos) {
            if (alvo.largura() > 0 && alvo.altura() > 0) {
                menor = Math.min(menor, Math.min(largura / (double) alvo.largura(), altura / (double) alvo.altura()));
            }
        }
        return menor == Double.MAX_VALUE ? 1 : (int) Math.max(1, Math.floor(menor));
    }

    private static ValidacaoException imagemInvalida() {
        return new ValidacaoException("Não foi possível montar a imagem.", "IMAGEM_INVALIDA", List.of());
    }

    private static byte[] desenhar(LayoutDaComparacao.Layout layout, List<Preparada> fotos, BufferedImage logo) {
        BufferedImage quadro = new BufferedImage(layout.largura(), layout.altura(), BufferedImage.TYPE_INT_RGB);
        Graphics2D g = quadro.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setColor(Color.BLACK);
            g.fillRect(0, 0, layout.largura(), layout.altura());
            for (int i = 0; i < fotos.size(); i++) {
                LayoutDaComparacao.Retangulo lugar = layout.fotos().get(i);
                Preparada foto = fotos.get(i);
                BufferedImage pronta = foto.ajuste() == null
                        ? recorte(foto.imagem(), lugar.largura(), lugar.altura())
                        : enquadrar(foto, lugar.largura(), lugar.altura());
                g.drawImage(pronta, lugar.x(), lugar.y(), null);
            }
            if (logo != null && layout.logo() != null) {
                LayoutDaComparacao.Retangulo lugar = layout.logo();
                g.drawImage(logo, lugar.x(), lugar.y(), lugar.largura(), lugar.altura(), null);
            }
        } finally {
            g.dispose();
        }
        return JpegSemMetadados.limpar(jpeg(quadro));
    }

    private static byte[] zip(List<String> caminhos, List<byte[]> arquivos) {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(saida)) {
            for (int i = 0; i < caminhos.size(); i++) {
                zip.putNextEntry(new ZipEntry(caminhos.get(i)));
                zip.write(arquivos.get(i));
                zip.closeEntry();
            }
        } catch (IOException e) {
            throw new ValidacaoException("Não foi possível montar a imagem.", "IMAGEM_INVALIDA", List.of());
        }
        return saida.toByteArray();
    }

    /** Recorte central que cobre o lugar, já no tamanho dele. */
    private static BufferedImage recorte(BufferedImage origem, int destinoLargura, int destinoAltura) {
        int largura = origem.getWidth();
        int altura = origem.getHeight();
        double alvo = destinoLargura / (double) destinoAltura;
        int recorteLargura;
        int recorteAltura;
        int x;
        int y;
        if (largura / (double) altura > alvo) {
            recorteAltura = altura;
            recorteLargura = Math.max(1, (int) Math.round(altura * alvo));
            x = (largura - recorteLargura) / 2;
            y = 0;
        } else {
            recorteLargura = largura;
            recorteAltura = Math.max(1, (int) Math.round(largura / alvo));
            x = 0;
            y = Math.max(0, (altura - recorteAltura) / 2);
        }
        BufferedImage saida = new BufferedImage(destinoLargura, destinoAltura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = saida.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(origem, 0, 0, destinoLargura, destinoAltura, x, y, x + recorteLargura, y + recorteAltura, null);
        } finally {
            g.dispose();
        }
        return saida;
    }

    /**
     * A janela do ajuste ({@link EnquadramentoDaFoto}) escalada para o lugar, com preto onde a foto não chega. Desenha num
     * quadro do tamanho do lugar, para nada vazar no espaço entre as fotos nem na vizinha.
     */
    private static BufferedImage enquadrar(Preparada foto, int destinoLargura, int destinoAltura) {
        Ajuste a = foto.ajuste();
        EnquadramentoDaFoto.Resultado r = EnquadramentoDaFoto.calcular(foto.largura(), foto.altura(), destinoLargura,
                destinoAltura, a.zoom(), a.centroX(), a.centroY(), rotacao(a));
        BufferedImage saida = new BufferedImage(destinoLargura, destinoAltura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = saida.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setColor(Color.BLACK);
            g.fillRect(0, 0, destinoLargura, destinoAltura);
            AffineTransform t = AffineTransform.getScaleInstance(r.escala(), r.escala());
            t.translate(-r.x(), -r.y());
            // A imagem pode ter vindo subamostrada: volta para px da foto girada antes da janela.
            t.scale(r.larguraGirada() / foto.imagem().getWidth(), r.alturaGirada() / foto.imagem().getHeight());
            g.drawImage(foto.imagem(), t, null);
        } finally {
            g.dispose();
        }
        return saida;
    }

    /** Giro horário em ângulo reto, por vizinho mais próximo: cada pixel só muda de lugar. */
    static BufferedImage girar(BufferedImage origem, int rotacao) {
        if (rotacao == 0) {
            return origem;
        }
        int largura = origem.getWidth();
        int altura = origem.getHeight();
        AffineTransform t = switch (rotacao) {
            case 90 -> AffineTransform.getTranslateInstance(altura, 0);
            case 180 -> AffineTransform.getTranslateInstance(largura, altura);
            case 270 -> AffineTransform.getTranslateInstance(0, largura);
            default -> throw new IllegalArgumentException("rotação fora de 0, 90, 180 e 270");
        };
        t.quadrantRotate(rotacao / 90);
        boolean deitada = rotacao != 180;
        BufferedImage saida = new BufferedImage(deitada ? altura : largura, deitada ? largura : altura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = saida.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
            g.drawImage(origem, t, null);
        } finally {
            g.dispose();
        }
        return saida;
    }

    private static byte[] jpeg(BufferedImage imagem) {
        Iterator<ImageWriter> escritores = ImageIO.getImageWritersByFormatName("jpeg");
        if (!escritores.hasNext()) {
            throw new ValidacaoException("Não foi possível montar a imagem.", "IMAGEM_INVALIDA", List.of());
        }
        ImageWriter escritor = escritores.next();
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        try {
            escritor.setOutput(new MemoryCacheImageOutputStream(saida));
            ImageWriteParam parametros = escritor.getDefaultWriteParam();
            parametros.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            parametros.setCompressionQuality(0.9f);
            escritor.write(null, new IIOImage(imagem, null, null), parametros);
            return saida.toByteArray();
        } catch (IOException e) {
            throw new ValidacaoException("Não foi possível montar a imagem.", "IMAGEM_INVALIDA", List.of());
        } finally {
            escritor.dispose();
        }
    }
}
