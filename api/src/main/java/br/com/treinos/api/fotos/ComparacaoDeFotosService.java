package br.com.treinos.api.fotos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.anamneses.Anamnese;
import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.EnquadramentoDaFoto;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.FotoDaArte;
import br.com.treinos.api.arte.RenderizadorDeArte;
import br.com.treinos.api.arte.Retangulo;
import br.com.treinos.api.arte.VagaDeDesenho;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.LogoRepositorio;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.execucao.RegistroPeso;
import br.com.treinos.api.execucao.RegistroPesoRepository;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.vitrine.VitrineResultadoRepository;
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

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.text.Normalizer;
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
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Linha do tempo das fotos já enviadas e a imagem de comparação para divulgação.
 * A imagem nasce aqui e não fica gravada: o servidor já tem os bytes, a autorização é conferida num lugar só
 * e a web e o celular recebem o mesmo JPEG ou o mesmo ZIP, sem EXIF e sem nome, data, peso ou medida do aluno. Quem desenha é o
 * {@link RenderizadorDeArte}; aqui ficam a autorização, as fotos e o arranjo ({@link LayoutDaComparacao}).
 */
@Service
public class ComparacaoDeFotosService {

    static {
        // O padrão do JDK grava um arquivo temporário em disco para cada fluxo lido ou escrito: dado de aluno não vai para o disco.
        // Estado global da JVM: fica num bean, que sobe com a API, e vale também para quem desenha fora daqui (a assinatura do contrato).
        ImageIO.setUseCache(false);
    }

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

    /** Uma imagem pedida. {@code fotoInteira} (opcional, uma das {@code fotoIds}): com moldura, o quadro toma a proporção dela. */
    public record Imagem(List<UUID> fotoIds, UUID fotoInteira) {
    }

    public enum FormatoPedido {
        QUADRADO, FEED, STORIES, TODOS;

        List<FormatoDaArte> formatos() {
            return this == TODOS ? List.of(FormatoDaArte.values()) : List.of(FormatoDaArte.valueOf(name()));
        }
    }

    /**
     * O que vai em volta das fotos. {@code moldura} nula = só as fotos, coladas, sem título, com a logo por cima. {@code comLogo}: a logo; com
     * moldura e sem logo, o nome da consultoria. {@code etiquetas}: "Antes" e "Depois", pela data de cada foto, nas imagens de duas.
     */
    public record Aparencia(LayoutDaComparacao.Moldura moldura, String titulo, boolean comLogo, boolean etiquetas) {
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

    private static final String RESUMO_AUTORIZADO = "Autorizou o uso das fotos.";
    private static final String RESUMO_REVOGADO = "Revogou o uso das fotos.";
    static final String RESUMO_GERADA = "Gerou uma imagem de comparação de fotos para divulgação.";
    private static final String RESUMO_BAIXADA = "Baixou uma foto de evolução do aluno.";
    private static final String RESUMO_EXCLUIDA = "Excluiu uma foto de evolução do aluno.";
    /** Zoom 1 cobre o quadro: menos que isso deixaria faixa. A folga aceita o arredondamento do app. */
    private static final double ZOOM_MINIMO_ACEITO = 1 - 1e-6;

    private final AtualizacaoFotoRepository fotos;
    private final FotoHistoricaRepository historicas;
    private final AlunoRepository alunos;
    private final RegistroPesoRepository pesos;
    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final FotosProperties propriedades;
    private final LogoRepositorio logos;
    private final ConsultoriaRepository consultorias;
    private final Auditoria auditoria;
    private final LimiteTentativas limite;
    private final FotoRemocaoRepositorio remocoes;
    private final VitrineResultadoRepository resultados;
    private final JsonMapper json;
    private final TransactionTemplate leitura;
    private final TransactionTemplate gravacao;

    public ComparacaoDeFotosService(AtualizacaoFotoRepository fotos, FotoHistoricaRepository historicas, AlunoRepository alunos,
                                    RegistroPesoRepository pesos, ObjectProvider<ArmazenamentoDeFotos> armazenamento,
                                    FotosProperties propriedades, LogoRepositorio logos,
                                    ConsultoriaRepository consultorias, Auditoria auditoria,
                                    LimiteTentativas limite, FotoRemocaoRepositorio remocoes, VitrineResultadoRepository resultados,
                                    JsonMapper json, PlatformTransactionManager transacoes) {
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
        this.consultorias = consultorias;
        this.auditoria = auditoria;
        this.limite = limite;
        this.remocoes = remocoes;
        this.resultados = resultados;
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
        if (!autorizado) {
            // Quem revoga o uso das fotos não quer a foto pública: o "sim" da página da consultoria sai junto.
            aluno.definirFotosNaPagina(null, false);
            resultados.apagarDoAluno(aluno.getId());
        }
        auditoria.registrarEvento(autorizado ? "USO_DE_IMAGEM_AUTORIZADO" : "USO_DE_IMAGEM_REVOGADO",
                "ALUNO", aluno.getId(), autorizado ? RESUMO_AUTORIZADO : RESUMO_REVOGADO);
        return new UsoDeImagem(quando);
    }

    /** O que a leitura do banco entrega ao resto: chaves do bucket, nomes, a logo e a marca; nenhuma entidade. */
    private record Preparo(ArmazenamentoDeFotos bucket, List<List<String>> chavesPorImagem, List<String> posicaoPorImagem,
                           List<Integer> antesPorImagem, LogoRepositorio.Logo logo, String titulo, String nomeDaMarca,
                           String corDaMarca, FonteDaArte fonteDaMarca) {
    }

    /**
     * JPEG ou ZIP da comparação, na ordem pedida. Nada é gravado. Sem autorização do aluno, 409.
     * Foto de outro aluno, pendente, removida ou (sem {@code ANAMNESE_LER}) de anamnese: 404. Logo pedida sem arquivo e sem
     * moldura: 422; título com nome do aluno, peso ou medida: 422 {@code TITULO_INVALIDO}.
     * Cada imagem leva de 2 a 4 fotos. De 1 a 6 imagens. {@code ajustes} (nulo ou vazio = cobrir centralizado, sem giro):
     * um por foto pedida, no máximo, com zoom de 1 a 3; fora da regra, ou com {@code fotoInteira} de fora da imagem,
     * 422 {@code AJUSTE_INVALIDO}.
     * <p>
     * NÃO é transacional, de propósito. (1) O limite conta primeiro, sem transação: a tentativa que falha continua contada.
     * (2) Uma transação curta só lê o banco. (3) O bucket, a decodificação, o desenho e o ZIP rodam sem transação nem conexão
     * do banco presa, numa {@link VagaDeDesenho} (429 sem vaga). (4) A auditoria é uma escrita curta no fim, só se a imagem foi gerada.
     */
    public ArquivoComparacao gerar(UsuarioAutenticado eu, UUID alunoId, FormatoPedido formato, Aparencia aparencia,
                                   List<Imagem> imagens, List<Ajuste> ajustes) {
        limite.comparacaoDeFotos(eu.usuarioId());
        List<Ajuste> pedidos = ajustes == null ? List.of() : ajustes;
        Preparo preparo = leitura.execute(status -> preparar(alunoId, aparencia, imagens, pedidos));
        ArquivoComparacao arquivo = VagaDeDesenho.comVaga(() -> desenhar(preparo, formato, aparencia, imagens, pedidos));
        gravacao.executeWithoutResult(status ->
                auditoria.registrarEvento("COMPARACAO_DE_FOTOS_GERADA", "ALUNO", alunoId, RESUMO_GERADA));
        return arquivo;
    }

    /** Cada metade do antes e depois da página da consultoria (3:4), com o vão entre elas. */
    private static final int METADE_DO_RESULTADO = 538;
    private static final int ALTURA_DO_RESULTADO = 720;
    private static final int VAO_DO_RESULTADO = 4;

    /** A imagem do antes e depois, ainda sem gravar. Classe, e não record: o byte[] no record é recusado. */
    public static final class AntesEDepois {
        private final UUID antes;
        private final UUID depois;
        private final int intervaloDias;
        private final LocalDate antesEm;
        private final byte[] jpeg;

        private AntesEDepois(UUID antes, UUID depois, LocalDate antesEm, int intervaloDias, byte[] jpeg) {
            this.antesEm = antesEm;
            this.antes = antes;
            this.depois = depois;
            this.intervaloDias = intervaloDias;
            this.jpeg = jpeg;
        }

        public UUID antes() { return antes; }
        public UUID depois() { return depois; }
        public LocalDate antesEm() { return antesEm; }
        public int intervaloDias() { return intervaloDias; }
        public byte[] jpeg() { return jpeg.clone(); }
    }

    private record Par(ArmazenamentoDeFotos bucket, ObjetoDeFoto antes, ObjetoDeFoto depois, LocalDate antesEm, int intervaloDias) {
    }

    /**
     * Antes e depois para a página da consultoria: duas fotos do aluno que deu o "sim" da página (409 sem ele), a mais antiga à
     * esquerda (datas iguais: 422), sem moldura, logo nem texto, para o app escrever o intervalo por cima. Não grava nem audita:
     * quem chama grava e reconfere o "sim". Como em {@link #gerar}, o desenho roda fora de transação.
     */
    public AntesEDepois antesEDepois(UsuarioAutenticado eu, UUID alunoId, List<UUID> fotoIds, List<Ajuste> ajustes) {
        limite.comparacaoDeFotos(eu.usuarioId());
        if (fotoIds == null || fotoIds.size() != 2 || fotoIds.contains(null) || fotoIds.getFirst().equals(fotoIds.getLast())) {
            throw new ValidacaoException("Confira o resultado.", "RESULTADO_INVALIDO",
                    List.of(new ApiError.FieldError("fotoIds", "Escolha duas fotos.")));
        }
        List<Ajuste> pedidos = ajustes == null ? List.of() : ajustes;
        boolean comAnamnese = AcessoAtual.pode("ANAMNESE_LER");
        Par par = leitura.execute(status -> {
            Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
            if (aluno.getFotosNaPaginaEm() == null) {
                throw new ConflictException("O aluno não autorizou as fotos na página.", "FOTOS_NA_PAGINA_NAO_AUTORIZADAS");
            }
            validarAjustes(List.of(new Imagem(fotoIds, null)), pedidos);
            Map<UUID, Item> itens = new HashMap<>();
            montar(alunoId, comAnamnese).forEach(item -> itens.put(item.fotoId(), item));
            ObjetoDeFoto primeira = objetoDe(alunoId, fotoIds.getFirst(), comAnamnese);
            ObjetoDeFoto segunda = objetoDe(alunoId, fotoIds.getLast(), comAnamnese);
            Item a = itens.get(fotoIds.getFirst());
            Item b = itens.get(fotoIds.getLast());
            Integer antes = maisAntiga(a, b);
            if (antes == null) {
                throw new ValidacaoException("Confira o resultado.", "RESULTADO_INVALIDO",
                        List.of(new ApiError.FieldError("fotoIds", "Escolha fotos de dias diferentes.")));
            }
            ArmazenamentoDeFotos bucket = propriedades.habilitado() ? armazenamento.getIfAvailable() : null;
            if (bucket == null) {
                throw FotoException.indisponivel();
            }
            int dias = Math.toIntExact(Math.abs(ChronoUnit.DAYS.between(a.data(), b.data())));
            Item maisVelha = antes == 0 ? a : b;
            Instant entrouEm = fotos.linhaDoTempo(alunoId).stream().filter(l -> l.fotoId().equals(maisVelha.fotoId()))
                    .map(LinhaDaFoto::criadaEm).findFirst().orElse(null);
            return new Par(bucket, antes == 0 ? primeira : segunda, antes == 0 ? segunda : primeira,
                    dataParaAIdade(maisVelha.data(), entrouEm), dias);
        });
        byte[] jpeg = VagaDeDesenho.comVaga(() -> ladoALado(par, pedidos));
        return new AntesEDepois(par.antes().fotoId(), par.depois().fotoId(), par.antesEm(), par.intervaloDias(), jpeg);
    }

    /**
     * A data da atualização é a agendada, e a foto pode ter entrado antes dela: para a trava de idade vale a menor das duas.
     * Foto lançada pela equipe (histórico) só tem a data digitada.
     */
    static LocalDate dataParaAIdade(LocalDate data, Instant entrouEm) {
        LocalDate envio = entrouEm == null ? data : entrouEm.atZone(Fuso.BRASILIA).toLocalDate();
        return envio.isBefore(data) ? envio : data;
    }

    /** As duas fotos ainda podem ir à página (404 se alguma saiu): para quem grava o resultado, na transação dele. */
    @Transactional(readOnly = true)
    public void exigirNoAlcance(UUID alunoId, List<UUID> fotoIds) {
        boolean comAnamnese = AcessoAtual.pode("ANAMNESE_LER");
        fotoIds.forEach(id -> objetoDe(alunoId, id, comAnamnese));
    }

    private static byte[] ladoALado(Par par, List<Ajuste> pedidos) {
        List<Retangulo> lugares = List.of(new Retangulo(0, 0, METADE_DO_RESULTADO, ALTURA_DO_RESULTADO),
                new Retangulo(METADE_DO_RESULTADO + VAO_DO_RESULTADO, 0, METADE_DO_RESULTADO, ALTURA_DO_RESULTADO));
        List<ObjetoDeFoto> objetos = List.of(par.antes(), par.depois());
        List<FotoDaArte> prontas = new ArrayList<>();
        List<Arte.Elemento> elementos = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            UUID id = objetos.get(i).fotoId();
            Ajuste ajuste = pedidos.stream().filter(a -> a.fotoId().equals(id)).findFirst().orElse(null);
            prontas.add(FotoDaArte.preparar(par.bucket().ler(objetos.get(i).chave()), List.of(lugares.get(i)),
                    ajuste == null ? null : enquadramento(ajuste)));
            elementos.add(new Arte.Foto(lugares.get(i), 0, i));
        }
        return RenderizadorDeArte.jpeg(new Arte(2 * METADE_DO_RESULTADO + VAO_DO_RESULTADO, ALTURA_DO_RESULTADO, "#111111",
                elementos), prontas, null);
    }

    private static ArquivoComparacao desenhar(Preparo preparo, FormatoPedido formato, Aparencia aparencia, List<Imagem> imagens,
                                              List<Ajuste> pedidos) {
        Map<UUID, Integer> indiceDoAjuste = new HashMap<>();
        for (int k = 0; k < pedidos.size(); k++) {
            indiceDoAjuste.put(pedidos.get(k).fotoId(), k);
        }
        BufferedImage logo = preparo.logo() == null ? null : FotoDaArte.decodificar(preparo.logo().bytes(), List.of());
        List<FormatoDaArte> formatos = formato.formatos();
        List<List<String>> caminhos = new ArrayList<>();
        List<List<byte[]>> arquivos = new ArrayList<>();
        for (int q = 0; q < formatos.size(); q++) {
            caminhos.add(new ArrayList<>());
            arquivos.add(new ArrayList<>());
        }
        // Uma imagem de cada vez: cada foto pertence a uma imagem só (validarGrupos), então é baixada e decodificada uma
        // vez, mesmo com todos os formatos, e só as fotos da imagem em curso ficam na memória.
        for (int i = 0; i < preparo.chavesPorImagem().size(); i++) {
            List<String> chaves = preparo.chavesPorImagem().get(i);
            Imagem imagem = imagens.get(i);
            // A proporção do quadro sai das fotos: os bytes e as dimensões vêm antes de montar a arte.
            List<byte[]> bytes = new ArrayList<>();
            List<Ajuste> daImagem = new ArrayList<>();
            List<FotoDaArte.Alvo> tamanhos = new ArrayList<>();
            for (int j = 0; j < chaves.size(); j++) {
                Integer k = indiceDoAjuste.get(imagem.fotoIds().get(j));
                Ajuste ajuste = k == null ? null : pedidos.get(k);
                bytes.add(preparo.bucket().ler(chaves.get(j)));
                daImagem.add(ajuste);
                tamanhos.add(girada(FotoDaArte.dimensoes(bytes.get(j)), ajuste));
            }
            double proporcao = LayoutDaComparacao.proporcao(tamanhos,
                    imagem.fotoInteira() == null ? -1 : imagem.fotoIds().indexOf(imagem.fotoInteira()));
            LayoutDaComparacao.Opcoes opcoes = new LayoutDaComparacao.Opcoes(aparencia.moldura(), preparo.titulo(),
                    aparencia.etiquetas() ? preparo.antesPorImagem().get(i) : null, aparencia.comLogo(),
                    logo == null ? 0 : logo.getWidth(), logo == null ? 0 : logo.getHeight(), preparo.nomeDaMarca(),
                    preparo.corDaMarca(), preparo.fonteDaMarca(), proporcao);
            List<Arte> artes = formatos.stream().map(f -> LayoutDaComparacao.arte(f, chaves.size(), opcoes)).toList();
            List<FotoDaArte> fotosDaImagem = new ArrayList<>();
            for (int j = 0; j < chaves.size(); j++) {
                int indice = j;
                List<Retangulo> lugares = artes.stream().map(a -> a.lugaresDasFotos().get(indice)).toList();
                Ajuste ajuste = daImagem.get(j);
                fotosDaImagem.add(FotoDaArte.preparar(bytes.get(j), lugares, ajuste == null ? null : enquadramento(ajuste)));
            }
            for (int q = 0; q < formatos.size(); q++) {
                caminhos.get(q).add(formatos.get(q).pasta() + "/" + nomeDaEntrada(i + 1, preparo.posicaoPorImagem().get(i)));
                arquivos.get(q).add(RenderizadorDeArte.jpeg(artes.get(q), fotosDaImagem, logo));
            }
        }
        if (imagens.size() == 1 && formatos.size() == 1) {
            return new ArquivoComparacao(arquivos.get(0).get(0), formatos.get(0).arquivo(), MediaType.IMAGE_JPEG);
        }
        return new ArquivoComparacao(zip(caminhos.stream().flatMap(List::stream).toList(),
                arquivos.stream().flatMap(List::stream).toList()), "comparacao.zip", MediaType.parseMediaType("application/zip"));
    }

    private static FotoDaArte.Enquadramento enquadramento(Ajuste a) {
        return new FotoDaArte.Enquadramento(Math.max(1, a.zoom()), a.centroX(), a.centroY(), a.rotacao().intValue());
    }

    private static FotoDaArte.Alvo girada(FotoDaArte.Alvo foto, Ajuste a) {
        return a != null && a.rotacao() % 180 != 0 ? new FotoDaArte.Alvo(foto.altura(), foto.largura()) : foto;
    }

    /**
     * Tudo o que precisa do banco, numa transação curta e somente leitura. A ordem das recusas é a de sempre:
     * aluno (404), autorização de uso (409), quantidades (400), ajustes e título (422), logo (422), bucket (503), fotos (404).
     */
    private Preparo preparar(UUID alunoId, Aparencia aparencia, List<Imagem> imagens, List<Ajuste> ajustes) {
        Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        if (aluno.getUsoDeImagemAutorizadoEm() == null) {
            throw new ConflictException("O aluno não autorizou o uso das fotos.", "USO_DE_IMAGEM_NAO_AUTORIZADO");
        }
        List<List<UUID>> grupos = imagens.stream().map(Imagem::fotoIds).toList();
        validarGrupos(grupos);
        validarAjustes(imagens, ajustes);
        Consultoria marca = consultorias.findById(TenantContext.get())
                .orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada."));
        FonteDaArte fonte = FonteDaArte.valueOf(marca.getFonteTitulo().name());
        // Sem moldura não há onde escrever: o título é ignorado, como na prévia.
        String titulo = aparencia.moldura() == null ? null : TituloDaComparacao.validar(aparencia.titulo(), aluno.getNome(), aluno.getApelido(), fonte);
        boolean comAnamnese = AcessoAtual.pode("ANAMNESE_LER");
        Map<UUID, Item> itens = new HashMap<>();
        for (Item item : montar(alunoId, comAnamnese)) {
            itens.put(item.fotoId(), item);
        }
        LogoRepositorio.Logo logo = null;
        if (aparencia.comLogo()) {
            UUID consultoria = TenantContext.get();
            boolean escuro = LayoutDaComparacao.fundoEscuro(aparencia.moldura(), marca.getCorPrimaria());
            logo = (escuro ? logos.lerEscura(consultoria) : Optional.<LogoRepositorio.Logo>empty())
                    .or(() -> logos.ler(consultoria)).orElse(null);
            if (logo == null && aparencia.moldura() == null) {
                throw new ValidacaoException("A consultoria não tem logo.", "SEM_LOGO", List.of());
            }
        }
        ArmazenamentoDeFotos bucket = propriedades.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            throw FotoException.indisponivel();
        }
        List<List<String>> chaves = new ArrayList<>();
        List<String> posicaoPorImagem = new ArrayList<>();
        List<Integer> antesPorImagem = new ArrayList<>();
        for (List<UUID> ids : grupos) {
            List<String> daImagem = new ArrayList<>();
            for (UUID id : ids) {
                daImagem.add(objetoDe(alunoId, id, comAnamnese).chave());
            }
            chaves.add(List.copyOf(daImagem));
            Item primeira = itens.get(ids.getFirst());
            posicaoPorImagem.add(primeira == null ? null : primeira.posicao());
            antesPorImagem.add(maisAntiga(primeira, itens.get(ids.get(1))));
        }
        return new Preparo(bucket, List.copyOf(chaves), posicaoPorImagem, antesPorImagem, logo, titulo, marca.getNome(),
                marca.getCorPrimaria(), fonte);
    }

    /** Índice (0 ou 1) da foto mais antiga do par; {@code null} quando as datas são iguais ou faltam: sem etiqueta. */
    private static Integer maisAntiga(Item a, Item b) {
        if (a == null || b == null || a.data() == null || b.data() == null || a.data().equals(b.data())) {
            return null;
        }
        return a.data().isBefore(b.data()) ? 0 : 1;
    }

    /** O que não depende da foto: cada ajuste aponta para uma foto pedida, sem repetir, com campos dentro da faixa. */
    private static void validarAjustes(List<Imagem> imagens, List<Ajuste> ajustes) {
        Set<UUID> pedidas = new HashSet<>();
        imagens.forEach(imagem -> pedidas.addAll(imagem.fotoIds()));
        Set<UUID> vistas = new HashSet<>();
        List<ApiError.FieldError> problemas = new ArrayList<>();
        for (int i = 0; i < imagens.size(); i++) {
            UUID inteira = imagens.get(i).fotoInteira();
            if (inteira != null && !imagens.get(i).fotoIds().contains(inteira)) {
                problemas.add(new ApiError.FieldError("imagens[" + i + "].fotoInteira", "A foto não está nesta imagem."));
            }
        }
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
            if (a.zoom() == null || !EnquadramentoDaFoto.zoomPossivel(a.zoom()) || a.zoom() < ZOOM_MINIMO_ACEITO) {
                problemas.add(new ApiError.FieldError(campo + ".zoom", "Use um zoom de 1 a 3 vezes."));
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

    private static ValidacaoException ajusteInvalido(List<ApiError.FieldError> problemas) {
        return new ValidacaoException("Confira os ajustes das fotos.", "AJUSTE_INVALIDO", problemas);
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
        alunos.buscarParaAlterar(alunoId); // em fila com quem está gravando um resultado da página com esta foto
        boolean comAnamnese = AcessoAtual.pode("ANAMNESE_LER");
        AtualizacaoFoto foto = fotos.findById(fotoId).filter(f -> aoAlcance(f, alunoId, comAnamnese))
                .orElseThrow(() -> new NaoEncontradoException("Foto não encontrada."));
        AcessoAtual.exigir(foto.getAnamneseId() == null ? "ATUALIZACAO_RESPONDER" : "ANAMNESE_ALTERAR");
        // Condição dentro do UPDATE: de duas exclusões ao mesmo tempo, só uma enfileira e audita.
        if (fotos.removerDaEquipe(fotoId, alunoId, Instant.now()) == 0) {
            throw new NaoEncontradoException("Foto não encontrada.");
        }
        remocoes.enfileirar(List.of(ObjetoDeFoto.de(foto)));
        resultados.apagarDaFoto(fotoId);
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
}
