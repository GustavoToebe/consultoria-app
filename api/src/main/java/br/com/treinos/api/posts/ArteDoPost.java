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
import java.util.Map;

/**
 * Interpreta o desenho ({@link DesenhoDoPost}) numa página do post. A mesma conta de {@code arteDoPost} em
 * {@code app/src/dominio/post.ts}, que desenha a prévia: {@code paridade-post/casos.json} trava as duas. Sobre a imagem o texto
 * vai num painel da cor de fundo, então o contraste é o das cores escolhidas, qualquer que seja a foto.
 * <p>
 * Índice das fotos: {@link #FOTO_DA_PAGINA} é a imagem de fundo e {@link #FOTO_DO_AUTOR} a do "Post de texto".
 */
final class ArteDoPost {

    static final int FOTO_DA_PAGINA = 0;
    static final int FOTO_DO_AUTOR = 1;
    private static final int LARGURA = FormatoDaArte.LARGURA;

    private final DocumentoDoPost doc;
    private final DesenhoDoPost d;
    private final Map<String, String> papeis;
    private final Map<String, String> doPost;

    private ArteDoPost(DocumentoDoPost doc, Pagina p, FormatoDaArte formato) {
        this.doc = doc;
        this.d = DesenhoDoPost.de(doc.estilo(), p.tipo(), formato);
        Cores c = doc.cores();
        this.papeis = p.fundo() == Fundo.DESTAQUE ? d.noDestaque() : d.cores();
        this.doPost = Map.of("fundo", c.fundo(), "texto", c.texto(), "destaque", c.destaque(),
                "sobreDestaque", textoSobre(c.destaque()));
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

    private Arte montar(Pagina p, FormatoDaArte formato, String nomeDaMarca, boolean comLogo) {
        boolean comImagem = p.fundo() == Fundo.IMAGEM && p.imagemId() != null;
        String fundo = cor("fundo");
        Map<String, String> campos = Map.of("titulo", TextoDaArte.limpar(p.titulo()), "texto", TextoDaArte.limpar(p.texto()));
        int margem = d.margem();
        int fim = formato.altura() - margem;
        List<Arte.Elemento> elementos = new ArrayList<>();
        if (comImagem) {
            elementos.add(new Arte.Foto(new Retangulo(0, 0, LARGURA, formato.altura()), 0, FOTO_DA_PAGINA));
        }
        if (doc.comMarca() && d.marca() != null) {
            DesenhoDoPost.Marca m = d.marca();
            DesenhoDoPost.Medidas t = m.tamanhos() == null ? null : m.tamanhos().get(doc.tamanhoDaMarca().name());
            if (t == null) {
                t = new DesenhoDoPost.Medidas(m.x(), m.largura(), m.altura(), m.recuoX(), m.recuoY(), m.nome());
            }
            int y = fim - t.altura();
            if (comImagem) {
                elementos.add(new Arte.Forma(new Retangulo(t.x(), y, t.largura(), t.altura()), fundo, m.raio()));
            }
            Retangulo lugar = new Retangulo(t.x() + t.recuoX(), y + t.recuoY(), t.largura() - 2 * t.recuoX(), t.altura() - 2 * t.recuoY());
            elementos.add(comLogo ? new Arte.Logo(lugar) : new Arte.Texto(lugar, nomeDaMarca, fonte(t.nome().fonte()),
                    cor(t.nome().cor()), t.nome().maximo(), t.nome().minimo(), 1, t.nome().alinhar()));
            fim = y - m.espaco();
        }
        List<Bloco> blocos = new ArrayList<>();
        if (d.autor() != null) {
            blocos.add(d.autor());
        }
        d.pilha().stream().filter(b -> temConteudo(b, p, campos)).forEach(blocos::add);
        if (blocos.isEmpty()) {
            return new Arte(LARGURA, formato.altura(), fundo, List.copyOf(elementos));
        }
        int recuo = comImagem ? d.painel().recuo() : 0;
        int area = fim - margem;
        // Sobre a imagem o texto não toma a página inteira: a foto precisa aparecer.
        int cabe = (comImagem ? area * d.painel().alturaMaxima() / 100 : area) - 2 * recuo;
        int usado = blocos.stream().filter(ArteDoPost::alturaFixa).mapToInt(Bloco::altura).sum();
        long textos = blocos.stream().filter(b -> !alturaFixa(b)).count();
        // Cada bloco é montado no alto (y = 0) e descido depois, quando a altura de todos é conhecida.
        List<List<Arte.Elemento>> partes = new ArrayList<>();
        int[] alturas = new int[blocos.size()];
        for (int i = 0; i < alturas.length; i++) {
            Bloco b = blocos.get(i);
            List<Arte.Elemento> parte = new ArrayList<>();
            // Cada texto toma no máximo a sua parte do que ainda sobra.
            int disponivel = alturaFixa(b) ? 0 : (int) ((cabe - usado - i * d.espaco()) / textos--);
            alturas[i] = switch (b.tipo()) {
                case "forma" -> {
                    parte.add(new Arte.Forma(new Retangulo(b.x(), 0, b.largura(), b.altura()), cor(b.cor()), b.raio()));
                    yield b.altura();
                }
                case "autor" -> autor(parte, b, nomeDaMarca, comLogo);
                case "texto" -> texto(parte, new Letra(b.fonte(), b.cor(), b.maximo(), b.minimo(), b.linhas(), b.alinhar()),
                        campos.get(b.campo()), b.x(), b.largura(), disponivel);
                case "lista" -> empilhar(parte, b, List.of(itens(p.itens())), b.x(), b.largura(), disponivel);
                case "colunas" -> colunas(parte, b, p.colunas(), disponivel);
                default -> throw new IllegalStateException("bloco desconhecido no desenho do post: " + b.tipo());
            };
            usado += alturaFixa(b) ? 0 : alturas[i];
            partes.add(parte);
        }
        int bloco = Arrays.stream(alturas).sum() + (alturas.length - 1) * d.espaco() + 2 * recuo;
        int topo = margem + (p.posicao() == Posicao.TOPO ? 0 : p.posicao() == Posicao.BASE ? area - bloco : (area - bloco) / 2);
        if (comImagem) {
            elementos.add(new Arte.Forma(new Retangulo(d.painel().x(), topo, d.painel().largura(), bloco), fundo, d.painel().raio()));
        }
        int y = topo + recuo;
        for (int i = 0; i < alturas.length; i++) {
            for (Arte.Elemento e : partes.get(i)) {
                elementos.add(descer(e, y));
            }
            y += alturas[i] + d.espaco();
        }
        return new Arte(LARGURA, formato.altura(), fundo, List.copyOf(elementos));
    }

    private static boolean alturaFixa(Bloco b) {
        return b.tipo().equals("forma") || b.tipo().equals("autor");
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

    /** Foto ou logo num círculo, com o nome e o @ ao lado. */
    private int autor(List<Arte.Elemento> em, Bloco b, String nomeDaMarca, boolean comLogo) {
        Retangulo avatar = new Retangulo(b.x(), 0, b.altura(), b.altura());
        boolean comFoto = doc.autor().imagemId() != null;
        if (comFoto) {
            em.add(new Arte.Foto(avatar, b.altura() / 2, FOTO_DO_AUTOR));
        } else if (comLogo) {
            em.add(new Arte.Logo(avatar));
        }
        int recuo = comFoto || comLogo ? b.altura() + b.vao() : 0;
        String nome = TextoDaArte.limpar(doc.autor().nome());
        String arroba = TextoDaArte.limpar(doc.autor().arroba());
        int doNome = arroba.isEmpty() ? b.altura() : b.altura() * 3 / 5;
        em.add(new Arte.Texto(new Retangulo(b.x() + recuo, 0, b.largura() - recuo, doNome), nome.isEmpty() ? nomeDaMarca : nome,
                fonte(b.nome().fonte()), cor(b.nome().cor()), b.nome().maximo(), b.nome().minimo(), 1, b.nome().alinhar()));
        if (!arroba.isEmpty()) {
            em.add(new Arte.Texto(new Retangulo(b.x() + recuo, doNome, b.largura() - recuo, b.altura() - doNome), "@" + arroba,
                    fonte(b.arroba().fonte()), cor(b.arroba().cor()), b.arroba().maximo(), b.arroba().minimo(), 1, b.arroba().alinhar()));
        }
        return b.altura();
    }

    /** Um texto no alto do bloco; devolve a altura que ele tomou. */
    private int texto(List<Arte.Elemento> em, Letra letra, String escrito, int x, int largura, int disponivel) {
        Arte.Texto provisorio = new Arte.Texto(new Retangulo(x, 0, largura, disponivel), escrito, fonte(letra.fonte()),
                cor(letra.cor()), letra.maximo(), letra.minimo(), letra.linhas(), letra.alinhar());
        int altura = altura(TextoDaArte.ajustar(provisorio));
        em.add(new Arte.Texto(new Retangulo(x, 0, largura, altura), escrito, provisorio.fonte(), provisorio.cor(), letra.maximo(),
                letra.minimo(), letra.linhas(), letra.alinhar()));
        return altura;
    }

    /**
     * Uma ou duas listas lado a lado, todos os itens no mesmo tamanho: o maior em que a mais alta cabe. Nem no menor: cada item
     * fica com a sua parte da altura e o que passar vira reticências (o app avisa). Devolve a altura da mais alta.
     */
    private int empilhar(List<Arte.Elemento> em, Bloco b, List<List<String>> listas, int x, int largura, int disponivel) {
        int ateOTexto = 2 * b.marcador();
        int tamanho = b.maximo();
        while (tamanho > b.minimo() && !cabem(b, listas, largura - ateOTexto, disponivel, tamanho)) {
            tamanho -= 2;
        }
        tamanho = Math.max(tamanho, b.minimo());
        boolean cabe = cabem(b, listas, largura - ateOTexto, disponivel, tamanho);
        Letra letra = new Letra(b.fonte(), b.cor(), tamanho, tamanho, b.linhas(), b.alinhar());
        int maior = 0;
        for (int c = 0; c < listas.size(); c++) {
            List<String> itens = listas.get(c);
            int doX = x + c * (largura + b.entre());
            int y = 0;
            for (String item : itens) {
                int parte = cabe ? disponivel : (disponivel - (itens.size() - 1) * b.vao()) / itens.size();
                if (b.marcador() > 0) {
                    // No meio da primeira linha.
                    int doMarcador = y + (tamanho * 115 - b.marcador() * 100) / 200;
                    em.add(new Arte.Forma(new Retangulo(doX, doMarcador, b.marcador(), b.marcador()), cor("enfeite"), b.marcador() / 2));
                }
                List<Arte.Elemento> um = new ArrayList<>(1);
                int altura = texto(um, letra, item, doX + ateOTexto, largura - ateOTexto, parte);
                em.add(descer(um.getFirst(), y));
                y += altura + b.vao();
            }
            maior = Math.max(maior, y - b.vao());
        }
        return maior;
    }

    private boolean cabem(Bloco b, List<List<String>> listas, int largura, int disponivel, int tamanho) {
        for (List<String> itens : listas) {
            int soma = (itens.size() - 1) * b.vao();
            for (String item : itens) {
                TextoDaArte.Resultado r = TextoDaArte.ajustar(new Arte.Texto(new Retangulo(0, 0, largura, disponivel), item,
                        fonte(b.fonte()), cor(b.cor()), tamanho, tamanho, b.linhas()));
                if (r.cortado()) {
                    return false;
                }
                soma += altura(r);
            }
            if (soma > disponivel) {
                return false;
            }
        }
        return true;
    }

    /** Os cabeçalhos na mesma linha e, embaixo, os itens das duas colunas começando juntos. */
    private int colunas(List<Arte.Elemento> em, Bloco b, List<Coluna> colunas, int disponivel) {
        int largura = (b.largura() - b.entre()) / 2;
        int cabecalho = 0;
        List<List<String>> listas = new ArrayList<>();
        for (int c = 0; c < colunas.size(); c++) {
            listas.add(itens(colunas.get(c).itens()));
            String titulo = TextoDaArte.limpar(colunas.get(c).titulo());
            if (titulo.isEmpty() && b.rotulos() != null) {
                titulo = b.rotulos().get(c);
            }
            if (!titulo.isEmpty()) {
                cabecalho = Math.max(cabecalho,
                        texto(em, b.titulo(), titulo, b.x() + c * (largura + b.entre()), largura, disponivel / 3));
            }
        }
        if (listas.stream().allMatch(List::isEmpty)) {
            return cabecalho;
        }
        int inicio = cabecalho == 0 ? 0 : cabecalho + b.vao();
        List<Arte.Elemento> dosItens = new ArrayList<>();
        int altura = empilhar(dosItens, b, listas, b.x(), largura, disponivel - inicio);
        dosItens.forEach(e -> em.add(descer(e, inicio)));
        return inicio + altura;
    }

    private static Arte.Elemento descer(Arte.Elemento elemento, int y) {
        Retangulo l = elemento.lugar();
        Retangulo novo = new Retangulo(l.x(), l.y() + y, l.largura(), l.altura());
        return switch (elemento) {
            case Arte.Forma f -> new Arte.Forma(novo, f.cor(), f.raio());
            case Arte.Foto f -> new Arte.Foto(novo, f.raio(), f.indice());
            case Arte.Logo ignorada -> new Arte.Logo(novo);
            case Arte.Texto t -> new Arte.Texto(novo, t.texto(), t.fonte(), t.cor(), t.maximo(), t.minimo(), t.linhas(), t.alinhar());
        };
    }

    private String cor(String papel) {
        return doPost.get(papeis.get(papel));
    }

    private FonteDaArte fonte(String nome) {
        return nome.equals("POST") ? doc.fonte() : FonteDaArte.valueOf(nome);
    }

    /** Altura das linhas depois do ajuste, para cima: com ela, o mesmo ajuste dá o mesmo tamanho. */
    private static int altura(TextoDaArte.Resultado r) {
        return (r.linhas().size() * r.tamanho() * 115 + 99) / 100;
    }

    /** Branco ou preto, o que contrastar mais: sempre passa de 4,5:1. O mesmo {@code textoSobre} de {@code tema/tokens.ts}. */
    private static String textoSobre(String fundo) {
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
