package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.Retangulo;
import br.com.treinos.api.arte.TextoDaArte;
import br.com.treinos.api.posts.DesenhoDoPost.Bloco;
import br.com.treinos.api.posts.DesenhoDoPost.Letra;
import br.com.treinos.api.posts.DocumentoDoPost.Coluna;
import br.com.treinos.api.posts.DocumentoDoPost.Cores;
import br.com.treinos.api.posts.DocumentoDoPost.Fundo;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.posts.DocumentoDoPost.Posicao;
import br.com.treinos.api.posts.DocumentoDoPost.TamanhoDaMarca;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Interpreta o desenho ({@link DesenhoDoPost}) numa página do post. A mesma conta de {@code arteDoPost} em
 * {@code app/src/dominio/post.ts}, que desenha a prévia: {@code paridade-post/casos.json} trava as duas. Texto sobre imagem vai
 * sempre em cima de uma cor do post, então o contraste não depende da foto.
 * <p>
 * Índice das fotos: {@link #FOTO_DA_PAGINA} é a imagem de fundo e {@link #FOTO_DO_AUTOR} a do "Post de texto".
 */
final class ArteDoPost {

    static final int FOTO_DA_PAGINA = 0;
    static final int FOTO_DO_AUTOR = 1;
    private static final int LARGURA = FormatoDaArte.LARGURA;
    /** O fundo quase preto e o texto claro do Neon: não saem das cores do post. */
    static final String NOITE = "#07090A";
    static final String CLARO = "#F4F8F7";

    private final DocumentoDoPost doc;
    private final DesenhoDoPost d;
    private final Map<String, String> papeis;
    private final Map<String, String> doPost;

    private ArteDoPost(DocumentoDoPost doc, Pagina p, FormatoDaArte formato) {
        this.doc = doc;
        this.d = DesenhoDoPost.de(doc.estilo(), p.tipo(), formato);
        Cores c = doc.cores();
        this.papeis = p.fundo() == Fundo.DESTAQUE ? d.noDestaque() : d.cores();
        String brilho = brilhoDe(c.destaque());
        this.doPost = Map.of("fundo", c.fundo(), "texto", c.texto(), "destaque", c.destaque(),
                "sobreDestaque", textoSobre(c.destaque()), "noite", NOITE, "claro", CLARO, "brilho", brilho,
                "noiteViva", mistura(brilho, NOITE, 16));
    }

    /** Fundo escuro pede a segunda logo, quando a consultoria tem. */
    static boolean logoEscura(DocumentoDoPost doc, Pagina p) {
        return textoSobre(new ArteDoPost(doc, p, FormatoDaArte.FEED).cor("fundo")).equals("#FFFFFF");
    }

    /** {@code nomeDaMarca} sai quando a consultoria não tem logo. */
    static Arte montar(DocumentoDoPost doc, Pagina p, FormatoDaArte formato, String nomeDaMarca, boolean temLogo) {
        return new ArteDoPost(doc, p, formato).montar(p, formato, nomeDaMarca,
                temLogo && doc.tamanhoDaMarca() != TamanhoDaMarca.SO_NOME);
    }

    @SuppressWarnings("ReferenceEquality")
    private Arte montar(Pagina p, FormatoDaArte formato, String nomeDaMarca, boolean comLogo) {
        boolean comImagem = p.fundo() == Fundo.IMAGEM && p.imagemId() != null;
        String fundo = cor("fundo");
        Map<String, String> campos = Map.of("titulo", TextoDaArte.limpar(p.titulo()), "texto", TextoDaArte.limpar(p.texto()));
        List<Bloco> blocos = new ArrayList<>();
        if (d.autor() != null) {
            blocos.add(d.autor());
        }
        d.pilha().stream().filter(b -> temConteudo(b, p, campos)).forEach(blocos::add);
        // A foto numa parte da página e o texto na outra, em vez da página inteira.
        DesenhoDoPost.Foto dividida = comImagem && !blocos.isEmpty() ? d.foto() : null;
        boolean sobreAFoto = comImagem && dividida == null;
        List<Arte.Elemento> elementos = new ArrayList<>();
        int margem = d.margem();
        int comeco = margem;
        int fim = formato.altura() - margem;
        List<Arte.Elemento> daMarca = new ArrayList<>();
        if (doc.comMarca() && d.marca() != null) {
            int daBorda = d.pe() == null ? margem : d.pe();
            if (d.marca().noAlto()) {
                comeco = marcaNoAlto(daMarca, daBorda, fundo, sobreAFoto, nomeDaMarca, comLogo);
            } else {
                fim = marca(daMarca, formato.altura() - daBorda, fundo, sobreAFoto, nomeDaMarca, comLogo);
            }
        }
        // Pela identidade: duas páginas iguais não são a mesma.
        boolean ultima = p == doc.paginas().getLast();
        for (DesenhoDoPost.Enfeite e : d.enfeites()) {
            if (ultima && e.menosNaUltima()) {
                continue;
            }
            int chao = (e.acimaDaMarca() ? fim : formato.altura()) - (e.base() == null ? 0 : e.base());
            int y = e.topo() == null ? chao - e.altura() : e.topo();
            int altura = e.altura() == null ? chao - y : e.altura();
            elementos.add(e.halo() == null ? forma(e.x(), y, e.largura(), altura, cor(e.cor()), e.raio())
                    : new Arte.Halo(new Retangulo(e.x(), y, e.largura(), altura), cor(e.cor()), e.halo()));
        }
        if (sobreAFoto) {
            elementos.add(new Arte.Foto(new Retangulo(0, 0, LARGURA, formato.altura()), 0, FOTO_DA_PAGINA));
        }
        elementos.addAll(daMarca);
        if (blocos.isEmpty()) {
            return new Arte(LARGURA, formato.altura(), fundo, List.copyOf(elementos));
        }
        DesenhoDoPost.Painel painel = d.painel();
        int recuo = sobreAFoto ? painel.recuo() : 0;
        int area = fim - comeco;
        // Com imagem o texto não toma a página inteira: a foto precisa aparecer.
        int cabe = (comImagem ? area * painel.alturaMaxima() / 100 : area) - 2 * recuo;
        Pilha pilha = empilharBlocos(blocos, p, campos, nomeDaMarca, comLogo, cabe);
        int bloco = pilha.altura() + 2 * recuo;
        Posicao posicao = dividida != null && p.posicao() == Posicao.MEIO ? dividida.meio() : p.posicao();
        int topo = comeco + (posicao == Posicao.TOPO ? 0 : posicao == Posicao.BASE ? area - bloco : (area - bloco) / 2);
        if (dividida != null) {
            int y = posicao == Posicao.TOPO ? topo + bloco + dividida.vao() : dividida.topo();
            int ate = posicao == Posicao.TOPO ? fim + dividida.base() : topo - dividida.vao();
            elementos.add(new Arte.Foto(new Retangulo(dividida.x(), y, dividida.largura(), ate - y), dividida.raio(), FOTO_DA_PAGINA));
        }
        if (sobreAFoto && !painel.semFundo()) {
            elementos.add(new Arte.Forma(new Retangulo(painel.x(), topo, painel.largura(), bloco), fundo, painel.raio()));
        }
        juntar(elementos, pilha.elementos(), topo + recuo);
        return new Arte(LARGURA, formato.altura(), fundo, List.copyOf(elementos));
    }

    /** A logo ou o nome terminando em {@code pe}; devolve onde o resto da página termina. */
    private int marca(List<Arte.Elemento> em, int pe, String fundo, boolean sobreAFoto, String nomeDaMarca, boolean comLogo) {
        DesenhoDoPost.Medidas t = medidasDaMarca();
        int y = pe - t.altura();
        desenharMarca(em, t, y, fundo, sobreAFoto, nomeDaMarca, comLogo);
        return y - d.marca().espaco();
    }

    /** A logo ou o nome começando em {@code alto}; devolve onde o resto da página começa. */
    private int marcaNoAlto(List<Arte.Elemento> em, int alto, String fundo, boolean sobreAFoto, String nomeDaMarca, boolean comLogo) {
        DesenhoDoPost.Medidas t = medidasDaMarca();
        desenharMarca(em, t, alto, fundo, sobreAFoto, nomeDaMarca, comLogo);
        return alto + t.altura() + d.marca().espaco();
    }

    private DesenhoDoPost.Medidas medidasDaMarca() {
        DesenhoDoPost.Marca m = d.marca();
        DesenhoDoPost.Medidas t = m.tamanhos() == null ? null : m.tamanhos().get(doc.tamanhoDaMarca().name());
        return t != null ? t : new DesenhoDoPost.Medidas(m.x(), m.largura(), m.altura(), m.recuoX(), m.recuoY(), m.nome());
    }

    private void desenharMarca(List<Arte.Elemento> em, DesenhoDoPost.Medidas t, int y, String fundo, boolean sobreAFoto, String nomeDaMarca,
                               boolean comLogo) {
        DesenhoDoPost.Marca m = d.marca();
        if (sobreAFoto) {
            em.add(new Arte.Forma(new Retangulo(t.x(), y, t.largura(), t.altura()), fundo, m.raio()));
        }
        Retangulo lugar = new Retangulo(t.x() + t.recuoX(), y + t.recuoY(), t.largura() - 2 * t.recuoX(), t.altura() - 2 * t.recuoY());
        Arte.Alinhamento alinhar = sobreAFoto ? null : m.alinhar();
        em.add(comLogo ? new Arte.Logo(lugar, alinhar)
                : elemento(alinhar == null ? t.nome() : t.nome().alinhada(alinhar), nomeDaMarca, lugar));
    }

    /** Os blocos montados a partir do alto (y = 0). */
    private record Pilha(List<Arte.Elemento> elementos, int altura) {
    }

    private Pilha empilharBlocos(List<Bloco> blocos, Pagina p, Map<String, String> campos, String nomeDaMarca, boolean comLogo, int cabe) {
        int n = blocos.size();
        int[] vaos = new int[n];
        int ultimoTexto = 0;
        int textos = 0;
        int usado = 0;
        for (int i = 0; i < n; i++) {
            Bloco b = blocos.get(i);
            vaos[i] = i == n - 1 ? 0 : b.depois() == null ? d.espaco() : b.depois();
            if (b.alturaFixa()) {
                usado += b.altura();
            } else {
                ultimoTexto = i;
                textos++;
            }
        }
        // Os vãos depois do último texto já têm dono; os de antes entram conforme a pilha desce.
        for (int i = ultimoTexto; i < n; i++) {
            usado += vaos[i];
        }
        List<Arte.Elemento> elementos = new ArrayList<>();
        int antes = 0;
        int y = 0;
        for (int i = 0; i < n; i++) {
            Bloco b = blocos.get(i);
            List<Arte.Elemento> parte = new ArrayList<>();
            // Cada texto toma no máximo a sua parte do que ainda sobra.
            int disponivel = b.alturaFixa() ? 0 : (cabe - usado - antes) / textos--;
            int altura = switch (b.tipo()) {
                case "forma" -> {
                    parte.add(new Arte.Forma(new Retangulo(b.x(), 0, b.largura(), b.altura()), cor(b.cor()), b.raio()));
                    yield b.altura();
                }
                case "autor" -> autor(parte, b, nomeDaMarca, comLogo);
                case "texto" -> texto(parte, b.letra(), b.fixo() == null ? campos.get(b.campo()) : b.fixo(), b.x(), b.largura(), disponivel);
                case "lista" -> empilhar(parte, b, List.of(itens(p.itens())), b.x(), b.largura(), 0, disponivel, null);
                case "colunas" -> colunas(parte, b, p.colunas(), disponivel);
                default -> throw new IllegalStateException("bloco desconhecido no desenho do post: " + b.tipo());
            };
            usado += b.alturaFixa() ? 0 : altura;
            juntar(elementos, parte, y);
            antes += vaos[i];
            y += altura + vaos[i];
        }
        return new Pilha(elementos, y);
    }

    private static boolean temConteudo(Bloco b, Pagina p, Map<String, String> campos) {
        return switch (b.tipo()) {
            case "forma" -> b.se() == null || !campos.get(b.se()).isEmpty();
            case "texto" -> !campos.get(b.campo()).isEmpty();
            case "lista" -> !itens(p.itens()).isEmpty();
            case "colunas" -> p.colunas().stream()
                    .anyMatch(c -> !TextoDaArte.limpar(c.titulo()).isEmpty() || !itens(c.itens()).isEmpty());
            default -> true;
        };
    }

    private static List<String> itens(List<String> itens) {
        return itens.stream().map(TextoDaArte::limpar).filter(i -> !i.isEmpty()).toList();
    }

    /** Foto ou logo num círculo, com o nome e o @ ao lado; sem nenhuma das duas, a inicial. */
    private int autor(List<Arte.Elemento> em, Bloco b, String nomeDaMarca, boolean comLogo) {
        int lado = b.altura();
        String escrito = TextoDaArte.limpar(doc.autor().nome());
        String nome = escrito.isEmpty() ? nomeDaMarca : escrito;
        String arroba = TextoDaArte.limpar(doc.autor().arroba());
        boolean comFoto = doc.autor().imagemId() != null;
        boolean comInicial = b.inicial() != null && !nome.isEmpty();
        if (comFoto) {
            em.add(new Arte.Foto(new Retangulo(b.x(), 0, lado, lado), lado / 2, FOTO_DO_AUTOR));
        } else if (comLogo) {
            if (b.circulo() != null) {
                em.add(forma(b.x(), 0, lado, lado, cor(b.circulo()), lado));
            }
            int folga = b.circulo() == null ? 0 : lado * 16 / 100;
            em.add(new Arte.Logo(new Retangulo(b.x() + folga, folga, lado - 2 * folga, lado - 2 * folga)));
        } else if (comInicial) {
            em.add(forma(b.x(), 0, lado, lado, cor("enfeite"), lado));
            em.add(elemento(b.inicial(), nome.substring(0, nome.offsetByCodePoints(0, 1)), new Retangulo(b.x(), 0, lado, lado)));
        }
        int recuo = comFoto || comLogo || comInicial ? lado + b.vao() : 0;
        int doNome = arroba.isEmpty() ? lado : lado * 3 / 5;
        em.add(elemento(b.nome(), nome, new Retangulo(b.x() + recuo, 0, b.largura() - recuo, doNome)));
        if (!arroba.isEmpty()) {
            em.add(elemento(b.arroba(), "@" + arroba, new Retangulo(b.x() + recuo, doNome, b.largura() - recuo, lado - doNome)));
        }
        return lado;
    }

    private Arte.Texto elemento(Letra l, String escrito, Retangulo lugar) {
        Arte.Brilho b = l.brilho();
        return new Arte.Texto(lugar, l.maiusculas() ? escrito.toUpperCase(Locale.ROOT) : escrito, fonte(l.fonte()), cor(l.cor()),
                l.maximo(), l.minimo(), Math.max(1, l.linhas()), l.alinhar(), l.entrelinha(),
                b == null ? null : new Arte.Brilho(cor(b.cor()), b.raio(), b.camadas(), b.opacidade()));
    }

    /** Um texto no alto do bloco, com a caixa dele; devolve a altura que ele tomou. */
    private int texto(List<Arte.Elemento> em, Letra letra, String escrito, int x, int largura, int disponivel) {
        DesenhoDoPost.Caixa caixa = letra.caixa();
        int recuoX = caixa == null ? 0 : caixa.recuoX();
        int recuoY = caixa == null ? 0 : caixa.recuoY();
        int dentro = largura - 2 * recuoX;
        int altura = altura(elemento(letra, escrito, new Retangulo(x + recuoX, 0, dentro, disponivel - 2 * recuoY)));
        Arte.Texto t = elemento(letra, escrito, new Retangulo(x + recuoX, recuoY, dentro, altura));
        if (caixa != null) {
            caixa(em, caixa, t, x, largura);
        }
        em.add(t);
        return altura + 2 * recuoY;
    }

    /** A cor atrás de um texto: do bloco inteiro, da linha mais larga ou de cada linha. */
    private void caixa(List<Arte.Elemento> em, DesenhoDoPost.Caixa c, Arte.Texto t, int x, int largura) {
        TextoDaArte.Resultado r = TextoDaArte.ajustar(t);
        int[] larguras = r.linhas().stream()
                .mapToInt(l -> (t.fonte().largura(l.texto()) * r.tamanho() + 999) / 1000 + 2 * c.recuoX()).toArray();
        int total = t.lugar().altura() + 2 * c.recuoY();
        if (!c.forma().equals("LINHAS")) {
            umaCaixa(em, c, t, x, largura, c.forma().equals("JUSTA") ? Arrays.stream(larguras).max().orElseThrow() : largura, 0, total);
            return;
        }
        int de = 0;
        for (int i = 0; i < larguras.length; i++) {
            int ate = i == larguras.length - 1 ? total : c.recuoY() + (i + 1) * r.tamanho() * TextoDaArte.entrelinha(t) / 100;
            umaCaixa(em, c, t, x, largura, larguras[i], de, ate - de);
            de = ate;
        }
    }

    private void umaCaixa(List<Arte.Elemento> em, DesenhoDoPost.Caixa c, Arte.Texto t, int x, int largura, int daCaixa, int y, int altura) {
        int doX = x + (t.alinhar() == Arte.Alinhamento.ESQUERDA ? 0
                : t.alinhar() == Arte.Alinhamento.DIREITA ? largura - daCaixa : (largura - daCaixa) / 2);
        em.add(forma(doX, y, daCaixa, altura, cor(c.cor()), c.raio()));
        if (c.borda() > 0) {
            em.add(forma(doX + c.borda(), y + c.borda(), daCaixa - 2 * c.borda(), altura - 2 * c.borda(), cor("fundo"), c.raio() - c.borda()));
        }
    }

    /** O que uma lista ocupa neste tamanho, antes do texto e em volta dele. */
    private record Medidas(int recuoX, int recuoY, int numero, int larguraDoNumero, int ateOTexto) {
    }

    /** {@code parte}: a altura de cada item. */
    private static Medidas medidas(Bloco b, int tamanho, int parte) {
        int recuoX = b.cartao() == null ? 0 : b.cartao().recuoX();
        int recuoY = b.cartao() == null ? 0 : b.cartao().recuoY();
        DesenhoDoPost.Numeros n = b.numeros();
        if (n == null) {
            return new Medidas(recuoX, recuoY, 0, 0, 2 * b.marcador());
        }
        int numero = Math.max(1, Math.min(tamanho * n.escala() / 100, parte - 2 * recuoY));
        int largura = Math.max(numero, tamanho * n.largura() / 100);
        return new Medidas(recuoX, recuoY, numero, largura, largura + n.vao());
    }

    /**
     * Uma ou duas listas lado a lado, todos os itens no mesmo tamanho: o maior em que a mais alta cabe. Nem no menor: cada item
     * fica com a sua parte da altura e o que passar vira reticências (o app avisa). Devolve a altura da mais alta.
     */
    private int empilhar(List<Arte.Elemento> em, Bloco b, List<List<String>> listas, int x, int largura, int entre, int disponivel,
                         List<DesenhoDoPost.CartaoDaColuna> cartoes) {
        int tamanho = b.maximo();
        while (tamanho > b.minimo() && !cabem(b, listas, largura, disponivel, tamanho)) {
            tamanho -= 2;
        }
        tamanho = Math.max(tamanho, b.minimo());
        boolean cabe = cabem(b, listas, largura, disponivel, tamanho);
        int maior = 0;
        for (int c = 0; c < listas.size(); c++) {
            List<String> itens = listas.get(c);
            int doX = x + c * (largura + entre);
            Letra letra = b.letra().noTamanho(tamanho).naCor(cartoes == null ? b.cor() : cartoes.get(c).texto());
            String enfeite = cor(cartoes == null ? "enfeite" : cartoes.get(c).enfeite());
            int y = 0;
            for (int i = 0; i < itens.size(); i++) {
                int parte = cabe ? disponivel : (disponivel - (itens.size() - 1) * b.vao()) / itens.size();
                Medidas m = medidas(b, tamanho, parte);
                List<Arte.Elemento> um = new ArrayList<>(1);
                int altura = texto(um, letra, itens.get(i), doX + m.recuoX() + m.ateOTexto(), largura - 2 * m.recuoX() - m.ateOTexto(),
                        parte - 2 * m.recuoY());
                int dentro = Math.max(altura, m.numero());
                int doTexto = y + m.recuoY() + (dentro - altura) / 2;
                if (b.cartao() != null) {
                    em.add(forma(doX, y, largura, dentro + 2 * m.recuoY(), cor(b.cartao().cor()), b.cartao().raio()));
                }
                if (b.numeros() != null) {
                    numero(em, b.numeros(), i + 1, m, doX + m.recuoX(), y + m.recuoY() + (dentro - m.numero()) / 2);
                } else if (b.marcador() > 0) {
                    // No meio da primeira linha.
                    int entrelinha = b.entrelinha() == null ? 115 : b.entrelinha();
                    int doMarcador = doTexto + (tamanho * entrelinha - b.marcador() * 100) / 200;
                    em.add(new Arte.Forma(new Retangulo(doX + m.recuoX(), doMarcador, b.marcador(), b.marcador()), enfeite, b.marcador() / 2));
                }
                juntar(em, um, doTexto);
                y += dentro + 2 * m.recuoY();
                if (b.divisa() != null && i < itens.size() - 1) {
                    em.add(forma(doX, y + (b.vao() - b.divisa().altura()) / 2, largura, b.divisa().altura(), cor(b.divisa().cor()), 0));
                }
                y += b.vao();
            }
            maior = Math.max(maior, y - b.vao());
        }
        return maior;
    }

    private void numero(List<Arte.Elemento> em, DesenhoDoPost.Numeros n, int qual, Medidas m, int x, int y) {
        boolean noCirculo = n.circulo() != null;
        if (noCirculo) {
            em.add(forma(x, y, m.numero(), m.numero(), cor(n.circulo()), m.numero()));
        }
        int tamanho = noCirculo ? m.numero() * 55 / 100 : m.numero();
        em.add(elemento(new Letra(n.fonte(), n.cor(), tamanho, tamanho, 1, noCirculo ? null : Arte.Alinhamento.ESQUERDA, 100, false, null, null),
                String.valueOf(qual), new Retangulo(x, y, noCirculo ? m.numero() : m.larguraDoNumero(), m.numero())));
    }

    private boolean cabem(Bloco b, List<List<String>> listas, int largura, int disponivel, int tamanho) {
        Medidas m = medidas(b, tamanho, disponivel);
        Letra letra = b.letra().noTamanho(tamanho);
        for (List<String> itens : listas) {
            int soma = (itens.size() - 1) * b.vao();
            for (String item : itens) {
                Arte.Texto t = elemento(letra, item, new Retangulo(0, 0, largura - 2 * m.recuoX() - m.ateOTexto(), disponivel));
                if (TextoDaArte.ajustar(t).cortado()) {
                    return false;
                }
                soma += Math.max(altura(t), m.numero()) + 2 * m.recuoY();
            }
            if (soma > disponivel) {
                return false;
            }
        }
        return true;
    }

    /** Os cabeçalhos na mesma linha e, embaixo, os itens das duas colunas começando juntos; com {@code cartoes}, cada uma na sua cor. */
    private int colunas(List<Arte.Elemento> em, Bloco b, List<Coluna> colunas, int disponivel) {
        int largura = (b.largura() - b.entre()) / 2;
        int recuo = b.cartoes() == null ? 0 : b.recuo();
        int dentro = largura - 2 * recuo;
        int cabe = disponivel - 2 * recuo;
        List<Arte.Elemento> conteudo = new ArrayList<>();
        int cabecalho = 0;
        List<List<String>> listas = new ArrayList<>();
        for (int c = 0; c < colunas.size(); c++) {
            listas.add(itens(colunas.get(c).itens()));
            String titulo = TextoDaArte.limpar(colunas.get(c).titulo());
            if (titulo.isEmpty() && b.rotulos() != null) {
                titulo = b.rotulos().get(c);
            }
            if (!titulo.isEmpty()) {
                Letra letra = b.cartoes() == null ? b.titulo() : b.titulo().naCor(b.cartoes().get(c).titulo());
                cabecalho = Math.max(cabecalho,
                        texto(conteudo, letra, titulo, b.x() + c * (largura + b.entre()) + recuo, dentro, cabe / 3));
            }
        }
        int altura = cabecalho;
        if (!listas.stream().allMatch(List::isEmpty)) {
            int inicio = cabecalho == 0 ? 0 : cabecalho + b.vao();
            List<Arte.Elemento> dosItens = new ArrayList<>();
            altura = inicio + empilhar(dosItens, b, listas, b.x() + recuo, dentro, b.entre() + 2 * recuo, cabe - inicio, b.cartoes());
            juntar(conteudo, dosItens, inicio);
        }
        int total = b.cheia() ? disponivel : altura + 2 * recuo;
        for (int c = 0; b.cartoes() != null && c < b.cartoes().size(); c++) {
            em.add(forma(b.x() + c * (largura + b.entre()), 0, largura, total, cor(b.cartoes().get(c).fundo()), b.raio()));
        }
        if (b.divisoria() != null) {
            int daLinha = b.divisoria().largura();
            em.add(forma(b.x() + largura + (b.entre() - daLinha) / 2, 0, daLinha, total, cor(b.divisoria().cor()), 0));
        }
        juntar(em, conteudo, recuo);
        return total;
    }

    /** O canto nunca passa da metade do lado: a tela e o arquivo reduzem canto grande demais cada um de um jeito. */
    private static Arte.Forma forma(int x, int y, int largura, int altura, String cor, int raio) {
        return new Arte.Forma(new Retangulo(x, y, largura, altura), cor, Math.max(0, Math.min(raio, Math.min(largura, altura) / 2)));
    }

    private static void juntar(List<Arte.Elemento> em, List<Arte.Elemento> de, int y) {
        de.forEach(e -> em.add(descer(e, y)));
    }

    private static Arte.Elemento descer(Arte.Elemento elemento, int y) {
        Retangulo l = elemento.lugar();
        Retangulo novo = new Retangulo(l.x(), l.y() + y, l.largura(), l.altura());
        return switch (elemento) {
            case Arte.Forma f -> new Arte.Forma(novo, f.cor(), f.raio());
            case Arte.Halo h -> new Arte.Halo(novo, h.cor(), h.opacidade());
            case Arte.Foto f -> new Arte.Foto(novo, f.raio(), f.indice());
            case Arte.Desfoque d -> new Arte.Desfoque(novo, d.indice());
            case Arte.Logo logo -> new Arte.Logo(novo, logo.alinhar());
            case Arte.Texto t -> new Arte.Texto(novo, t.texto(), t.fonte(), t.cor(), t.maximo(), t.minimo(), t.linhas(), t.alinhar(),
                    t.entrelinha(), t.brilho());
            case Arte.Traco t -> new Arte.Traco(novo, t.pontos(), t.cor(), t.espessura(), t.cheio(), t.brilho());
        };
    }

    /** As três cores da página vêm do post; as outras saem delas, sempre legíveis. */
    private String cor(String papel) {
        return switch (papel) {
            case "suave" -> mistura(daPagina("texto"), daPagina("fundo"), 9);
            case "sobreSuave" -> {
                String suave = cor("suave");
                yield seLer(daPagina("texto"), suave, 4.5, textoSobre(suave));
            }
            case "apagado" -> seLer(mistura(daPagina("texto"), daPagina("fundo"), 68), daPagina("fundo"), 4.5, daPagina("texto"));
            case "sobreEnfeite" -> textoSobre(daPagina("enfeite"));
            // Só em letra grande: 3:1.
            case "vivo" -> seLer(daPagina("enfeite"), daPagina("fundo"), 3, daPagina("texto"));
            default -> daPagina(papel);
        };
    }

    /**
     * A cor do brilho e do enfeite do Neon: a de destaque no tom mais vivo, clareada se sumir no fundo escuro e escurecida se
     * apagar o texto claro (o mesmo {@code brilhoDe} do app).
     */
    static String brilhoDe(String destaque) {
        int[] canais = new int[3];
        int maior = 0;
        for (int i = 0; i < 3; i++) {
            canais[i] = Integer.parseInt(destaque.substring(1 + 2 * i, 3 + 2 * i), 16);
            maior = Math.max(maior, canais[i]);
        }
        String viva = maior == 0 ? CLARO : String.format(Locale.ROOT, "#%02X%02X%02X", (canais[0] * 255 + maior / 2) / maior,
                (canais[1] * 255 + maior / 2) / maior, (canais[2] * 255 + maior / 2) / maior);
        String brilho = viva;
        for (int q = 90; q > 0 && contraste(brilho, NOITE) < 3; q -= 10) {
            brilho = mistura(viva, "#FFFFFF", q);
        }
        for (int q = 90; q > 0 && contraste(brilho, CLARO) < 2; q -= 10) {
            brilho = mistura(viva, NOITE, q);
        }
        return brilho;
    }

    private String daPagina(String papel) {
        return doPost.get(papeis.get(papel));
    }

    private static String seLer(String cor, String sobre, double minimo, String senao) {
        return contraste(cor, sobre) >= minimo ? cor : senao;
    }

    /** {@code quanto}% de {@code a} sobre {@code b}. */
    static String mistura(String a, String b, int quanto) {
        StringBuilder cor = new StringBuilder("#");
        for (int i = 1; i < 7; i += 2) {
            int de = Integer.parseInt(b.substring(i, i + 2), 16);
            int para = Integer.parseInt(a.substring(i, i + 2), 16);
            cor.append(String.format(Locale.ROOT, "%02X", (para * quanto + de * (100 - quanto) + 50) / 100));
        }
        return cor.toString();
    }

    private FonteDaArte fonte(String nome) {
        return nome.equals("POST") ? doc.fonte() : FonteDaArte.valueOf(nome);
    }

    /** Altura das linhas depois do ajuste, para cima: com ela, o mesmo ajuste dá o mesmo tamanho. */
    private static int altura(Arte.Texto t) {
        TextoDaArte.Resultado r = TextoDaArte.ajustar(t);
        return (r.linhas().size() * r.tamanho() * TextoDaArte.entrelinha(t) + 99) / 100;
    }

    static double contraste(String a, String b) {
        double la = luminancia(a);
        double lb = luminancia(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }

    /** Branco ou preto, o que contrastar mais: sempre passa de 4,5:1. O mesmo {@code textoSobre} de {@code tema/tokens.ts}. */
    static String textoSobre(String fundo) {
        double l = luminancia(fundo) + 0.05;
        return 1.05 / l >= l / 0.05 ? "#FFFFFF" : "#000000";
    }

    private static double luminancia(String cor) {
        return 0.2126 * canal(cor, 1) + 0.7152 * canal(cor, 3) + 0.0722 * canal(cor, 5);
    }

    private static double canal(String cor, int inicio) {
        double v = Integer.parseInt(cor.substring(inicio, inicio + 2), 16) / 255.0;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }
}
