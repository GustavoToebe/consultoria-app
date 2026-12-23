package br.com.treinos.api.importacao.assistida.ia;

import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.Faixa;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.Papel;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.TipoDeSerie;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.assistida.BlocoTexto;
import br.com.treinos.api.importacao.assistida.FormatoDoPdf;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Serie;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lê por regra fixa os PDFs de treino ("N aquec, N prep, N válidas") e de dieta ("Ficha de dieta") do maior concorrente,
 * sem IA (plano {@code docs/planos/pdf-concorrente-migracao-10-12.md}). O que o texto não diz não é inventado: a
 * borda laranja (superset no treino, substituição na dieta) vem em {@link BlocoTexto#grupos()}; sem ela os itens entram
 * soltos e o aviso diz. As séries do treino saem da metodologia ({@code config}, ou a padrão), como no Colar treino do
 * app ({@code importarTreinoDeTexto.ts}); a paridade é conferida por {@code LeitorDeFormatoConhecidoTest} e pelo teste do
 * app sobre os mesmos arquivos. Função pura: a ligação com a biblioteca é do chamador.
 */
public final class LeitorDeFormatoConhecido {

    /** {@code motivoFallback} do arquivo lido por este leitor: informativo, não é falha. */
    public static final String MOTIVO = "FORMATO_CONHECIDO";

    static final int LIMITE_SERIES = 30;
    private static final int EXERCICIOS_POR_SESSAO = 40;
    private static final int SESSOES = 20;
    private static final int REFEICOES = 12;
    private static final int ITENS_POR_OPCAO = 40;
    private static final int VARIACOES = 7;

    private static final Pattern CABECALHO_TREINO = Pattern.compile("^exercicios?\\s+series\\s+repeticoes$");
    private static final Pattern SESSAO = Pattern.compile("^treino\\s*\\d*\\s*(?:[|/:-]\\s*|l\\s+)(.+)$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern REPETICOES = Pattern.compile("^\\s*(\\d{1,3})(?:\\s*(?:-|a|ate)\\s*(\\d{1,3}))?(?!\\d)");
    private static final Pattern OBSERVACAO = Pattern.compile("^obs\\w*\\s*:\\s*(.*)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern PARA = Pattern.compile("^\\s*para\\s+(.+?),\\s*em\\s+\\d{1,2}/\\d{1,2}/\\d{4}",
            Pattern.CASE_INSENSITIVE);
    private static final List<String> DIAS = List.of("seg", "ter", "qua", "qui", "sex", "sab", "dom");

    private static final Pattern CABECALHO_DIETA = Pattern.compile("^alimento\\s+quantidade$");
    private static final Pattern AGUA = Pattern.compile("^meta de agua\\s*:\\s*(\\d+(?:[.,]\\d+)?)\\s*litros?");
    private static final Pattern VARIACAO = Pattern.compile("^\\s*([A-Z])\\s+\\S.*$");
    private static final Pattern ITEM_COM_MEDIDA = Pattern.compile(
            "^(.*\\S)\\s+(\\d+(?:[.,]\\d+)?\\s+\\S.*?)\\s*\\((\\d+(?:[.,]\\d+)?)\\s*(g|ml)\\)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern ITEM_SIMPLES = Pattern.compile("^(.*\\S)\\s+(\\d+(?:[.,]\\d+)?)\\s*(g|ml)$",
            Pattern.CASE_INSENSITIVE);

    private LeitorDeFormatoConhecido() {
    }

    private record Linha(String texto, int grupo) {
    }

    /** Resultado do leitor, ou {@code null} quando o documento não tem a assinatura de nenhum dos dois formatos. */
    public static ResultadoInterpretacao ler(ContextoIa contexto, ConfiguracaoConsultoria metodologia) {
        List<BlocoTexto> blocos = contexto.blocos() == null ? List.of() : contexto.blocos();
        List<Linha> linhas = new ArrayList<>();
        boolean bordaLida = false;
        for (BlocoTexto b : blocos) {
            String[] partes = b.conteudo() == null ? new String[0] : b.conteudo().split("\\R");
            boolean casa = b.grupos() != null && b.grupos().size() == partes.length;
            bordaLida |= casa;
            for (int i = 0; i < partes.length; i++) {
                if (!partes[i].isBlank()) {
                    linhas.add(new Linha(partes[i].strip(), casa ? b.grupos().get(i) : 0));
                }
            }
        }
        Set<FormatoDoPdf.Tipo> tipos = FormatoDoPdf.reconhecer(String.join("\n", linhas.stream().map(Linha::texto).toList()));
        if (tipos.isEmpty()) {
            return null;
        }
        List<String> avisos = new ArrayList<>();
        ConfiguracaoConsultoria config = metodologia != null ? metodologia : ConfiguracaoConsultoria.padrao();
        ConteudoTreino treino = tipos.contains(FormatoDoPdf.Tipo.TREINO)
                ? lerTreino(linhas, config, contexto, bordaLida, avisos) : null;
        ConteudoDieta dieta = tipos.contains(FormatoDoPdf.Tipo.DIETA) ? lerDieta(linhas, bordaLida, avisos) : null;

        String nome = linhas.stream().map(l -> PARA.matcher(l.texto())).filter(Matcher::find).map(m -> m.group(1).strip())
                .findFirst().orElse(null);
        ResultadoInterpretacao.OrigemDoNome origem = nome != null ? ResultadoInterpretacao.OrigemDoNome.CONTEUDO
                : ResultadoInterpretacao.OrigemDoNome.semNomeNoConteudo(contexto.nomeArquivo(), contexto.formato());
        ResultadoInterpretacao.PropostaGrupo grupo = new ResultadoInterpretacao.PropostaGrupo(contexto.nomeArquivo(), nome,
                null, null, null, null, List.of(), treino, dieta, avisos, origem,
                br.com.treinos.api.importacao.assistida.PistaDeIdentidade.situacaoDoCabecalho(
                        String.join("\n", linhas.stream().map(Linha::texto).toList())));
        return new ResultadoInterpretacao(List.of(grupo), List.of());
    }

    // ---- Treino ----

    private static final class Rascunho {
        String nome;
        int aquec;
        int prep;
        int validas;
        Integer min;
        Integer max;
        String observacao;
        int grupo;
    }

    private static final class Divisao {
        final String nome;
        Integer dia;
        final List<Rascunho> exercicios = new ArrayList<>();

        Divisao(String nome) {
            this.nome = nome;
        }
    }

    private static ConteudoTreino lerTreino(List<Linha> linhas, ConfiguracaoConsultoria config, ContextoIa contexto,
                                            boolean bordaLida, List<String> avisos) {
        List<Divisao> divisoes = new ArrayList<>();
        Divisao atual = null;
        boolean observacaoAberta = false;
        boolean legendaDaBorda = false;
        String titulo = null;
        boolean nasObservacoesGerais = false;
        List<String> orientacoes = new ArrayList<>();
        for (Linha l : linhas) {
            String linha = l.texto();
            String plain = simples(linha);
            if (plain.contains("borda laranja")) {
                legendaDaBorda = true;
            }
            if (CABECALHO_TREINO.matcher(plain).find()) {
                observacaoAberta = false;
                continue;
            }
            Matcher sessao = SESSAO.matcher(linha);
            if (sessao.find() && !FormatoDoPdf.SERIES.matcher(plain).find()) {
                if (divisoes.size() >= SESSOES) {
                    aviso(avisos, "O PDF tem mais de " + SESSOES + " treinos: o resto ficou de fora.");
                    atual = null;
                    continue;
                }
                atual = new Divisao(cortar(sessao.group(1).strip(), 80));
                divisoes.add(atual);
                observacaoAberta = false;
                nasObservacoesGerais = false;
                continue;
            }
            if (atual != null && plain.matches("^dias?\\s*:.*")) {
                observacaoAberta = false;
                String dias = plain.replaceFirst("^dias?\\s*:", "").split("duracao")[0];
                Set<Integer> achados = new LinkedHashSet<>();
                Matcher m = Pattern.compile("\\b(seg|ter|qua|qui|sex|sab|dom)[a-z]*").matcher(dias);
                while (m.find()) {
                    achados.add(DIAS.indexOf(m.group(1)) + 1);
                }
                if (achados.size() == 1) {
                    atual.dia = achados.iterator().next();
                } else if (achados.size() > 1) {
                    aviso(avisos, "“" + atual.nome + "” tem mais de um dia na linha “Dias”: ficou sem dia fixo.");
                }
                continue;
            }
            Matcher series = FormatoDoPdf.SERIES.matcher(plain);
            if (series.find()) {
                observacaoAberta = false;
                String nome = linha.substring(0, Math.min(series.start(), linha.length())).strip();
                if (atual == null || nome.isEmpty()) {
                    continue;
                }
                if (atual.exercicios.size() >= EXERCICIOS_POR_SESSAO) {
                    aviso(avisos, "O treino “" + atual.nome + "” passou de " + EXERCICIOS_POR_SESSAO
                            + " exercícios: o resto ficou de fora.");
                    continue;
                }
                Rascunho r = new Rascunho();
                r.nome = cortar(nome, 120);
                r.aquec = Integer.parseInt(series.group(1));
                r.prep = Integer.parseInt(series.group(2));
                r.validas = Integer.parseInt(series.group(3));
                r.grupo = l.grupo();
                Matcher reps = REPETICOES.matcher(plain.substring(series.end()));
                if (reps.find()) {
                    r.min = Integer.valueOf(reps.group(1));
                    r.max = reps.group(2) == null ? null : Integer.valueOf(reps.group(2));
                }
                atual.exercicios.add(r);
                continue;
            }
            Matcher obs = OBSERVACAO.matcher(linha);
            if (obs.find() && atual != null && !atual.exercicios.isEmpty()) {
                Rascunho r = atual.exercicios.getLast();
                r.observacao = cortar(juntar(r.observacao, obs.group(1).strip()), 1000);
                observacaoAberta = true;
                continue;
            }
            if (observacaoAberta && atual != null && !atual.exercicios.isEmpty()) {
                Rascunho r = atual.exercicios.getLast();
                r.observacao = cortar(juntar(r.observacao, linha), 1000);
                continue;
            }
            if (atual == null) {
                if (titulo == null && !PARA.matcher(linha).find() && !plain.startsWith("*")
                        && !plain.startsWith("observacoes gerais")) {
                    titulo = linha;
                } else if (plain.startsWith("observacoes gerais")) {
                    nasObservacoesGerais = true;
                } else if (nasObservacoesGerais && !plain.startsWith("*") && !PARA.matcher(linha).find()) {
                    orientacoes.add(linha);
                }
            }
        }

        List<ConteudoTreino.Sessao> sessoes = new ArrayList<>();
        int grupos = 0;
        Faltou faltou = new Faltou();
        for (Divisao d : divisoes) {
            if (d.exercicios.isEmpty()) {
                aviso(avisos, "O treino “" + d.nome + "” não tem exercício reconhecido: ficou de fora.");
                continue;
            }
            List<ConteudoTreino.ExercicioPlano> exercicios = new ArrayList<>();
            for (Rascunho r : d.exercicios) {
                String nome = r.nome;
                String apelido = contexto.apelidosConhecidos().get(br.com.treinos.api.importacao.assistida.ChaveDoTermo.de("EXERCICIO", nome));
                List<Serie> series = series(r, config, faltou, avisos);
                exercicios.add(new ConteudoTreino.ExercicioPlano(UUID.randomUUID(), null, apelido != null ? apelido : nome,
                        "MAQUINA", null, r.observacao, null, null, series));
            }
            List<ConteudoTreino.Grupo> gruposDaSessao = new ArrayList<>();
            int i = 0;
            while (i < d.exercicios.size()) {
                int g = d.exercicios.get(i).grupo;
                int fim = i + 1;
                while (g != 0 && fim < d.exercicios.size() && d.exercicios.get(fim).grupo == g) {
                    fim++;
                }
                int tamanho = fim - i;
                if (g != 0 && tamanho >= 2 && gruposDaSessao.size() < 20) {
                    UUID uid = UUID.randomUUID();
                    String tecnica = tamanho == 2 ? ConteudoTreino.SUPERSET
                            : tamanho == 3 ? ConteudoTreino.TRI_SET : ConteudoTreino.GIANT_SET;
                    gruposDaSessao.add(new ConteudoTreino.Grupo(uid, tecnica, null, null));
                    for (int k = i; k < fim; k++) {
                        exercicios.set(k, exercicios.get(k).comGrupoUid(uid));
                    }
                    grupos++;
                }
                i = fim;
            }
            sessoes.add(new ConteudoTreino.Sessao(UUID.randomUUID(), d.nome, d.dia, null, null, null, null, exercicios,
                    gruposDaSessao));
        }
        faltou.avisar(avisos);
        if (grupos > 0) {
            aviso(avisos, grupos + (grupos == 1 ? " grupo" : " grupos") + " de exercícios lidos pela borda do PDF: preencha"
                    + " o descanso depois de cada grupo.");
        } else if (legendaDaBorda && !bordaLida) {
            aviso(avisos, "Este PDF marca superset com uma borda, que não foi lida: confira e crie os grupos.");
        }
        if (sessoes.isEmpty()) {
            return null;
        }
        String objetivo = titulo == null ? null : cortar(titulo, 200);
        String texto = orientacoes.isEmpty() ? null : cortar(String.join("\n", orientacoes), 8000);
        return new ConteudoTreino(objetivo, texto, List.copyOf(sessoes));
    }

    private static final class Faltou {
        int aquecimento;
        int preparacao;
        int trabalho;

        void avisar(List<String> avisos) {
            if (aquecimento > 0) {
                aviso(avisos, "A metodologia não tem tipo de aquecimento: " + aquecimento
                        + (aquecimento == 1 ? " série de aquecimento não foi criada." : " séries de aquecimento não foram criadas."));
            }
            if (preparacao > 0) {
                aviso(avisos, "A metodologia não tem tipo de preparação: " + preparacao
                        + (preparacao == 1 ? " série de preparação não foi criada." : " séries de preparação não foram criadas."));
            }
            if (trabalho > 0) {
                aviso(avisos, "A metodologia não tem tipo de trabalho: " + trabalho
                        + (trabalho == 1 ? " série válida não foi criada." : " séries válidas não foram criadas."));
            }
        }
    }

    /** Aquecimento, preparação (percentuais pela regra do total) e válidas (faixa do PDF), cada uma com o padrão do tipo. */
    private static List<Serie> series(Rascunho r, ConfiguracaoConsultoria config, Faltou faltou, List<String> avisos) {
        TipoDeSerie aquecimento = tipo(config, Papel.AQUECIMENTO);
        TipoDeSerie preparacao = tipo(config, Papel.PREPARACAO);
        TipoDeSerie trabalho = tipo(config, Papel.TRABALHO);
        List<Serie> series = new ArrayList<>();
        if (r.aquec > 0) {
            if (aquecimento == null) {
                faltou.aquecimento += r.aquec;
            } else {
                for (int k = 0; k < r.aquec; k++) {
                    series.add(serie(aquecimento, repsMin(aquecimento), repsMax(aquecimento), aquecimento.cargaPadrao()));
                }
            }
        }
        if (r.prep > 0) {
            if (preparacao == null) {
                faltou.preparacao += r.prep;
            } else {
                List<Faixa> regra = preparacao.regraPercentuais() == null ? null
                        : preparacao.regraPercentuais().get(String.valueOf(r.prep));
                if (regra != null && regra.size() != r.prep) {
                    regra = null;
                }
                for (int k = 0; k < r.prep; k++) {
                    ConteudoTreino.Carga carga = regra != null && regra.get(k).min() != null
                            ? ConteudoTreino.Carga.percentual(ConteudoTreino.PERCENTUAL_WS, regra.get(k).min(), regra.get(k).max())
                            : preparacao.cargaPadrao();
                    series.add(serie(preparacao, repsMin(preparacao), repsMax(preparacao), carga));
                }
            }
        }
        if (r.validas > 0) {
            if (trabalho == null) {
                faltou.trabalho += r.validas;
            } else {
                Integer max = r.min != null && r.max != null && r.max > r.min ? r.max : null;
                for (int k = 0; k < r.validas; k++) {
                    series.add(serie(trabalho, r.min, r.min == null ? null : max != null ? max : r.min,
                            trabalho.cargaPadrao()));
                }
                if (r.min == null) {
                    aviso(avisos, "“" + r.nome + "” veio sem repetições no PDF: as séries válidas ficaram sem repetições.");
                }
            }
        }
        if (series.size() > LIMITE_SERIES) {
            aviso(avisos, "“" + r.nome + "” passou de " + LIMITE_SERIES + " séries: o resto ficou de fora.");
            return new ArrayList<>(series.subList(0, LIMITE_SERIES));
        }
        return series;
    }

    private static Serie serie(TipoDeSerie tipo, Integer min, Integer max, ConteudoTreino.Carga carga) {
        ConteudoTreino.Esforco esforco = tipo.esforcoPadrao() == null || tipo.esforcoPadrao().vazio() ? null
                : tipo.esforcoPadrao();
        return new Serie(UUID.randomUUID(), tipo.codigo().strip(), min, max, null, carga, esforco, null, null, null, null);
    }

    private static TipoDeSerie tipo(ConfiguracaoConsultoria config, Papel papel) {
        return config.tipos().stream().filter(t -> t != null && t.papel() == papel && t.codigo() != null).findFirst()
                .orElse(null);
    }

    private static Integer repsMin(TipoDeSerie t) {
        return t.repeticoes() != null && t.repeticoes().min() != null && t.repeticoes().max() != null
                ? t.repeticoes().min() : null;
    }

    private static Integer repsMax(TipoDeSerie t) {
        return repsMin(t) == null ? null : t.repeticoes().max();
    }

    // ---- Dieta ----

    private record ItemLido(String nome, BigDecimal quantidade, String unidade, String medida, int grupo) {
    }

    private static final class RefeicaoLida {
        final String nome;
        final List<ItemLido> itens = new ArrayList<>();

        RefeicaoLida(String nome) {
            this.nome = nome;
        }
    }

    private static final class VariacaoLida {
        final String rotulo;
        final List<Integer> dias;
        final List<RefeicaoLida> refeicoes = new ArrayList<>();

        VariacaoLida(String rotulo, List<Integer> dias) {
            this.rotulo = rotulo;
            this.dias = dias;
        }
    }

    private static ConteudoDieta lerDieta(List<Linha> linhas, boolean bordaLida, List<String> avisos) {
        List<RefeicaoLida> raiz = new ArrayList<>();
        List<VariacaoLida> variacoes = new ArrayList<>();
        List<RefeicaoLida> destino = raiz;
        RefeicaoLida atual = null;
        String candidato = null;
        String titulo = null;
        BigDecimal agua = null;
        int naoLidas = 0;
        boolean legenda = false;
        for (int i = 0; i < linhas.size(); i++) {
            String linha = linhas.get(i).texto();
            String plain = simples(linha);
            if (plain.equals("ficha de dieta") || PARA.matcher(linha).find()) {
                continue;
            }
            if (plain.startsWith("*")) {
                legenda |= plain.contains("borda laranja");
                continue;
            }
            Matcher a = AGUA.matcher(plain);
            if (a.find()) {
                agua = new BigDecimal(a.group(1).replace(',', '.'));
                continue;
            }
            if (VARIACAO.matcher(linha).find() && i + 1 < linhas.size()
                    && !diasDaLinha(simples(linhas.get(i + 1).texto())).isEmpty()) {
                if (variacoes.size() >= VARIACOES) {
                    aviso(avisos, "O PDF tem mais de " + VARIACOES + " variações da dieta: o resto ficou de fora.");
                    destino = new ArrayList<>();
                } else {
                    VariacaoLida v = new VariacaoLida("Dieta " + linha.charAt(0),
                            diasDaLinha(simples(linhas.get(i + 1).texto())));
                    variacoes.add(v);
                    destino = v.refeicoes;
                }
                atual = null;
                candidato = null;
                i++;
                continue;
            }
            if (CABECALHO_DIETA.matcher(plain).find()) {
                if (candidato != null) {
                    if (destino.size() >= REFEICOES) {
                        aviso(avisos, "A dieta passou de " + REFEICOES + " refeições: o resto ficou de fora.");
                        atual = new RefeicaoLida(candidato);
                    } else {
                        atual = new RefeicaoLida(cortar(candidato, 80));
                        destino.add(atual);
                    }
                    candidato = null;
                }
                continue;
            }
            ItemLido item = atual == null ? null : item(linha, linhas.get(i).grupo());
            if (item != null) {
                atual.itens.add(item);
                continue;
            }
            if (atual == null && titulo == null && variacoes.isEmpty()) {
                titulo = linha;
            } else if (atual != null && candidato != null) {
                naoLidas++;
            }
            candidato = linha;
        }

        List<String> notas = new ArrayList<>();
        int[] substituicoes = new int[1];
        List<ConteudoDieta.Refeicao> refeicoesDaRaiz;
        List<ConteudoDieta.Variacao> variacoesFinais = new ArrayList<>();
        if (variacoes.size() == 1 && variacoes.getFirst().dias.size() == 7) {
            raiz = variacoes.getFirst().refeicoes;
            variacoes = List.of();
        }
        refeicoesDaRaiz = refeicoes(raiz, substituicoes, notas);
        for (VariacaoLida v : variacoes) {
            variacoesFinais.add(new ConteudoDieta.Variacao(UUID.randomUUID(), v.rotulo, v.dias,
                    refeicoes(v.refeicoes, substituicoes, notas)));
        }
        if (refeicoesDaRaiz.isEmpty() && variacoesFinais.stream().allMatch(v -> v.refeicoes().isEmpty())) {
            return null;
        }
        if (substituicoes[0] > 0) {
            aviso(avisos, substituicoes[0] + (substituicoes[0] == 1 ? " alimento foi lido" : " alimentos foram lidos")
                    + " como substituição (borda laranja): o primeiro de cada grupo é o item e os outros foram para a"
                    + " observação dele, fora do total.");
        } else if (legenda && !bordaLida) {
            aviso(avisos, "Este PDF agrupa substituições por uma borda, que não foi lida: todos os alimentos entraram"
                    + " como itens e o total do dia soma os substitutos. Confira antes de publicar.");
        }
        notas.forEach(n -> aviso(avisos, n));
        if (naoLidas > 0) {
            aviso(avisos, naoLidas + (naoLidas == 1 ? " linha da dieta não foi reconhecida" : " linhas da dieta não foram"
                    + " reconhecidas") + " e ficou de fora. Confira os alimentos.");
        }
        return new ConteudoDieta(titulo == null ? null : cortar(titulo, 200), null, null, refeicoesDaRaiz, List.of(), null,
                List.of(), null, agua, variacoesFinais);
    }

    private static List<ConteudoDieta.Refeicao> refeicoes(List<RefeicaoLida> lidas, int[] substituicoes, List<String> notas) {
        List<ConteudoDieta.Refeicao> saida = new ArrayList<>();
        for (RefeicaoLida r : lidas) {
            if (r.itens.isEmpty()) {
                continue;
            }
            List<ConteudoDieta.Item> itens = new ArrayList<>();
            int i = 0;
            while (i < r.itens.size()) {
                ItemLido primeiro = r.itens.get(i);
                int fim = i + 1;
                while (primeiro.grupo() != 0 && fim < r.itens.size() && r.itens.get(fim).grupo() == primeiro.grupo()) {
                    fim++;
                }
                String observacao = primeiro.medida();
                if (fim - i > 1) {
                    String ou = "Ou: " + String.join(" · ", r.itens.subList(i + 1, fim).stream().map(LeitorDeFormatoConhecido::descricao).toList());
                    substituicoes[0] += fim - i - 1;
                    observacao = observacao == null ? ou : observacao + ". " + ou;
                }
                if (observacao != null && observacao.length() > ConteudoDieta.OBSERVACAO_DO_ITEM_MAXIMO) {
                    observacao = cortar(observacao, ConteudoDieta.OBSERVACAO_DO_ITEM_MAXIMO);
                    notas.add("A observação de “" + primeiro.nome() + "” passou de " + ConteudoDieta.OBSERVACAO_DO_ITEM_MAXIMO
                            + " caracteres: as últimas substituições ficaram de fora.");
                }
                if (itens.size() < ITENS_POR_OPCAO) {
                    itens.add(new ConteudoDieta.Item(UUID.randomUUID(), null, cortar(primeiro.nome(), 160),
                            primeiro.quantidade(), primeiro.unidade(), null, null, null, null, true, null, null, null, null,
                            observacao));
                } else {
                    notas.add("“" + r.nome + "” passou de " + ITENS_POR_OPCAO + " alimentos: o resto ficou de fora.");
                }
                i = fim;
            }
            saida.add(new ConteudoDieta.Refeicao(UUID.randomUUID(), r.nome, null, null,
                    List.of(new ConteudoDieta.Opcao(UUID.randomUUID(), "Principal", List.copyOf(itens)))));
        }
        return saida;
    }

    private static String descricao(ItemLido i) {
        return i.nome() + " " + i.quantidade().stripTrailingZeros().toPlainString() + " " + i.unidade();
    }

    /** "Pão de forma 2 Fatia(s) média(s) (50 g)" e "Cuscuz 109 g"; o que não for item de tabela devolve {@code null}. */
    private static ItemLido item(String linha, int grupo) {
        Matcher m = ITEM_COM_MEDIDA.matcher(linha);
        if (m.find()) {
            return new ItemLido(m.group(1).strip(), numero(m.group(3)), m.group(4).toLowerCase(Locale.ROOT),
                    m.group(2).strip(), grupo);
        }
        m = ITEM_SIMPLES.matcher(linha);
        if (m.find()) {
            return new ItemLido(m.group(1).strip(), numero(m.group(2)), m.group(3).toLowerCase(Locale.ROOT), null, grupo);
        }
        return null;
    }

    private static BigDecimal numero(String texto) {
        return new BigDecimal(texto.replace(',', '.'));
    }

    /** Os dias de uma linha só de dias da semana ("segunda · terça · quarta"), de 1 (segunda) a 7; senão, vazio. */
    private static List<Integer> diasDaLinha(String plain) {
        Set<Integer> dias = new LinkedHashSet<>();
        for (String t : plain.split("[^a-z]+")) {
            if (t.isEmpty() || t.equals("e") || t.equals("feira")) {
                continue;
            }
            int k = t.length() >= 3 ? DIAS.indexOf(t.substring(0, 3)) : -1;
            if (k < 0) {
                return List.of();
            }
            dias.add(k + 1);
        }
        return List.copyOf(dias);
    }

    // ---- Comum ----

    private static String simples(String linha) {
        String s = Normalizer.normalize(linha, Normalizer.Form.NFD).replaceAll("\\p{Mn}", "").toLowerCase(Locale.ROOT);
        return s.length() == linha.length() ? s : linha.toLowerCase(Locale.ROOT);
    }

    private static String juntar(String a, String b) {
        return a == null || a.isBlank() ? b : b == null || b.isBlank() ? a : a + " " + b;
    }

    private static String cortar(String texto, int maximo) {
        return texto.length() <= maximo ? texto : texto.substring(0, maximo).strip();
    }

    private static void aviso(List<String> avisos, String texto) {
        if (!avisos.contains(texto)) {
            avisos.add(texto);
        }
    }
}
