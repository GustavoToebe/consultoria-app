package br.com.treinos.api.importacao;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.importacao.GravadorDaImportacao.Conta;
import br.com.treinos.api.importacao.GravadorDaImportacao.FalhaDaLinha;
import br.com.treinos.api.importacao.GravadorDaImportacao.Indice;
import br.com.treinos.api.importacao.GravadorDaImportacao.Leitura;
import br.com.treinos.api.importacao.LeitorDePlanilha.Linha;
import br.com.treinos.api.pagamentos.CobrancasImportadas;
import br.com.treinos.api.pagamentos.FormaDePagamento;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.Formatos;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static br.com.treinos.api.importacao.GravadorDaImportacao.CELULA_COM_ERRO;
import static br.com.treinos.api.importacao.GravadorDaImportacao.leitura;

/**
 * Destino {@code cobrancas} da importação (R1128-C54): cada linha liga uma cobrança avulsa a um aluno que já existe, casado pelo
 * e-mail (normalizado) e, sem ele, pelo CPF, só entre os alunos ativos e não anonimizados da consultoria (o índice lê pelo
 * {@code @TenantId}). A prévia não grava; a confirmação grava só as linhas boas (como os outros destinos) por
 * {@link CobrancasImportadas}. Motivos fixos: nunca repetem e-mail, CPF ou valor da linha.
 */
@Component
class GravadorDeCobrancas {

    static final List<String> CAMPOS = List.of("email", "cpf", "valor", "vencimento", "descricao", "situacao", "pagamento", "forma");
    static final String DESCRICAO_PADRAO = "Cobrança importada";
    static final LocalDate PRIMEIRO_PAGAMENTO = FaixaDeData.PLANEJAMENTO.minimo();

    static final String SEM_ALUNO = "Informe o e-mail ou o CPF do aluno.";
    static final String NAO_ENCONTRADO = "Aluno não encontrado entre os ativos.";
    static final String INATIVO = "O aluno está inativo ou anonimizado: reative-o antes de importar a cobrança.";
    static final String AMBIGUO = "Há mais de um aluno ativo com este dado; use o outro (e-mail ou CPF).";
    static final String ALUNOS_DIFERENTES = "O e-mail e o CPF são de alunos diferentes.";
    static final String CPF_INVALIDO = "CPF inválido.";
    static final String VALOR_INVALIDO = "Valor inválido: use de R$ 0,01 a R$ 10.000.000,00, com vírgula nos centavos.";
    static final String VALOR_AMBIGUO = "Valor ambíguo: escreva os centavos com vírgula (1.500,00).";
    static final String SITUACAO_INVALIDA = "Situação inválida: use aberta ou paga.";
    static final String FORMA_INVALIDA = "Forma inválida: use dinheiro, Pix, transferência ou outro.";

    private static final Set<String> ABERTA = Set.of("aberta", "aberto", "em aberto", "a receber", "pendente");
    private static final Set<String> PAGA = Set.of("paga", "pago", "quitada", "quitado", "recebida", "recebido");
    private static final Map<String, FormaDePagamento> FORMAS = Map.ofEntries(
            Map.entry("dinheiro", FormaDePagamento.DINHEIRO), Map.entry("especie", FormaDePagamento.DINHEIRO),
            Map.entry("pix", FormaDePagamento.PIX_DIRETO), Map.entry("pix direto", FormaDePagamento.PIX_DIRETO),
            Map.entry("pix_direto", FormaDePagamento.PIX_DIRETO),
            Map.entry("transferencia", FormaDePagamento.TRANSFERENCIA), Map.entry("transferencia bancaria", FormaDePagamento.TRANSFERENCIA),
            Map.entry("ted", FormaDePagamento.TRANSFERENCIA), Map.entry("doc", FormaDePagamento.TRANSFERENCIA),
            Map.entry("outro", FormaDePagamento.OUTRO), Map.entry("outra", FormaDePagamento.OUTRO), Map.entry("outros", FormaDePagamento.OUTRO));

    private final AlunoRepository alunos;
    private final CobrancasImportadas cobrancas;

    GravadorDeCobrancas(AlunoRepository alunos, CobrancasImportadas cobrancas) {
        this.alunos = alunos;
        this.cobrancas = cobrancas;
    }

    void exigirLigado() {
        cobrancas.exigirLigado();
    }

    /** {@code hash}: o da prévia (arquivo, configuração e ajustes), que dá o pedido de cada linha. */
    GravadorDaImportacao.Resultado processar(LeitorDePlanilha.Planilha planilha, ConfiguracaoDaImportacao config, String hash,
                                             UUID usuarioId, boolean gravar) {
        List<Linha> dados = List.copyOf(planilha.linhas().subList(
                ConfiguracaoDaImportacao.primeiraDeDados(planilha, config.linhaDoCabecalho()), planilha.linhas().size()));
        Indice indice = new Indice(alunos.findAll());
        LocalDate hoje = FaixaDeData.hoje();
        Conta conta = new Conta();
        int naoCasaram = 0;
        List<CobrancasImportadas.Nova> boas = new ArrayList<>();
        for (Linha linha : dados) {
            conta.amostra(linha, config, CAMPOS);
            Aluno aluno;
            try {
                aluno = casar(linha, config, indice);
            } catch (FalhaDaLinha e) {
                conta.falha(e.linha, e.campo, e.motivo);
                naoCasaram++;
                continue;
            }
            try {
                boas.add(cobranca(linha, config, planilha.data1904(), hoje, aluno.getId(), pedido(hash, linha.numero())));
            } catch (FalhaDaLinha e) {
                conta.falha(e.linha, e.campo, e.motivo);
            }
        }
        Set<UUID> ja = cobrancas.jaImportados(boas.stream().map(CobrancasImportadas.Nova::pedidoId).toList());
        List<CobrancasImportadas.Nova> novas = boas.stream().filter(n -> !ja.contains(n.pedidoId())).toList();
        if (gravar && !novas.isEmpty()) {
            cobrancas.gravar(novas, usuarioId);
        }
        return new GravadorDaImportacao.Resultado(dados.size(), novas.size(), 0, boas.size() - novas.size(), conta.comErro,
                conta.erros, conta.amostra, naoCasaram);
    }

    /** Um pedido por linha do mesmo arquivo e configuração: reconfirmar acha o mesmo e não grava de novo. */
    static UUID pedido(String hash, int linha) {
        return UUID.nameUUIDFromBytes(("importacao-cobrancas:" + hash + ":" + linha).getBytes(StandardCharsets.UTF_8));
    }

    /**
     * O aluno da linha pelo e-mail e pelo CPF, cada um entre todos os alunos da consultoria (qualquer situação). Os dois preenchidos
     * precisam apontar a mesma pessoa (sem aluno em comum = {@link #ALUNOS_DIFERENTES}: dinheiro nunca vai ao aluno errado); um só
     * preenchido vale sozinho. Dos candidatos, só o ativo e não anonimizado casa: um = casa, mais de um = {@link #AMBIGUO}, nenhum =
     * {@link #INATIVO}. E-mail que acha dois alunos com o CPF de um deles casa com esse. CPF preenchido e inválido recusa a linha.
     */
    private static Aluno casar(Linha linha, ConfiguracaoDaImportacao config, Indice indice) {
        int n = linha.numero();
        Leitura email = leitura(linha, config, "email");
        Leitura cpf = leitura(linha, config, "cpf");
        if (email.erro() || cpf.erro()) {
            throw new FalhaDaLinha(n, email.erro() ? "email" : "cpf", CELULA_COM_ERRO);
        }
        if (email.vazio() && cpf.vazio()) {
            throw new FalhaDaLinha(n, config.mapeado("email") ? "email" : "cpf", SEM_ALUNO);
        }
        if (!cpf.vazio() && !cpfValido(cpf.texto())) {
            throw new FalhaDaLinha(n, "cpf", CPF_INVALIDO);
        }
        List<Aluno> porEmail = email.vazio() ? List.of() : indice.buscar("email", email.texto());
        List<Aluno> porCpf = cpf.vazio() ? List.of() : indice.buscar("cpf", cpf.texto());
        String campo = email.vazio() ? "cpf" : "email";
        List<Aluno> candidatos;
        if (!porEmail.isEmpty() && !porCpf.isEmpty()) {
            candidatos = porEmail.stream().filter(porCpf::contains).toList();
            if (candidatos.isEmpty()) {
                throw new FalhaDaLinha(n, "cpf", ALUNOS_DIFERENTES);
            }
        } else {
            candidatos = porEmail.isEmpty() ? porCpf : porEmail;
            campo = porEmail.isEmpty() && !porCpf.isEmpty() ? "cpf" : campo;
        }
        if (candidatos.isEmpty()) {
            throw new FalhaDaLinha(n, campo, NAO_ENCONTRADO);
        }
        List<Aluno> vivos = candidatos.stream().filter(a -> a.isAtivo() && !a.isAnonimizado()).toList();
        if (vivos.size() == 1) {
            return vivos.getFirst();
        }
        throw new FalhaDaLinha(n, campo, vivos.isEmpty() ? INATIVO : AMBIGUO);
    }

    private static boolean cpfValido(String texto) {
        try {
            Formatos.cpf(texto);
            return true;
        } catch (BadRequestException e) {
            return false;
        }
    }

    private static CobrancasImportadas.Nova cobranca(Linha linha, ConfiguracaoDaImportacao config, boolean data1904, LocalDate hoje,
                                                     UUID alunoId, UUID pedido) {
        int n = linha.numero();
        long valor = valor(linha, config);
        LocalDate vencimento = data(leitura(linha, config, "vencimento"), data1904, n, "vencimento", "Informe o vencimento.");
        if (!FaixaDeData.PLANEJAMENTO.aceita(vencimento, hoje)) {
            throw new FalhaDaLinha(n, "vencimento", FaixaDeData.PLANEJAMENTO.mensagem("Vencimento", hoje));
        }
        String descricao = descricao(linha, config);
        if (!paga(leitura(linha, config, "situacao"), n)) {
            return new CobrancasImportadas.Nova(pedido, alunoId, descricao, valor, vencimento, null, null);
        }
        LocalDate pagoEm = data(leitura(linha, config, "pagamento"), data1904, n, "pagamento", "Informe a data do pagamento.");
        if (pagoEm.isBefore(PRIMEIRO_PAGAMENTO) || pagoEm.isAfter(hoje)) {
            throw new FalhaDaLinha(n, "pagamento", "Data do pagamento: use uma data entre 01/01/2000 e hoje.");
        }
        return new CobrancasImportadas.Nova(pedido, alunoId, descricao, valor, vencimento, pagoEm, forma(leitura(linha, config, "forma"), n));
    }

    private static long valor(Linha linha, ConfiguracaoDaImportacao config) {
        int n = linha.numero();
        Leitura lida = leitura(linha, config, "valor");
        if (lida.erro()) {
            throw new FalhaDaLinha(n, "valor", CELULA_COM_ERRO);
        }
        if (lida.vazio()) {
            throw new FalhaDaLinha(n, "valor", "Informe o valor.");
        }
        ValoresDeCelula.Centavos c = ValoresDeCelula.centavos(lida.celula());
        if (c.situacao() == ValoresDeCelula.Situacao.COM_ERRO) {
            throw new FalhaDaLinha(n, "valor", CELULA_COM_ERRO);
        }
        if (c.situacao() == ValoresDeCelula.Situacao.AMBIGUO) {
            throw new FalhaDaLinha(n, "valor", VALOR_AMBIGUO);
        }
        if (!c.valido() || c.valor() < 1 || c.valor() > CobrancasImportadas.VALOR_MAXIMO) {
            throw new FalhaDaLinha(n, "valor", VALOR_INVALIDO);
        }
        return c.valor();
    }

    private static LocalDate data(Leitura lida, boolean data1904, int n, String campo, String faltando) {
        if (lida.erro()) {
            throw new FalhaDaLinha(n, campo, CELULA_COM_ERRO);
        }
        if (lida.vazio()) {
            throw new FalhaDaLinha(n, campo, faltando);
        }
        LocalDate data = ValoresDeCelula.data(lida.celula(), data1904);
        if (data == null) {
            throw new FalhaDaLinha(n, campo, ValoresDeCelula.pareceMesDiaAno(lida.celula())
                    ? "Data no formato mês/dia/ano. Use dia/mês/ano." : "Data inválida.");
        }
        return data;
    }

    private static String descricao(Linha linha, ConfiguracaoDaImportacao config) {
        Leitura lida = leitura(linha, config, "descricao");
        if (lida.erro()) {
            throw new FalhaDaLinha(linha.numero(), "descricao", CELULA_COM_ERRO);
        }
        if (lida.vazio()) {
            return DESCRICAO_PADRAO;
        }
        String texto = lida.texto().strip();
        if (texto.length() > CobrancasImportadas.MAXIMO_DA_DESCRICAO) {
            throw new FalhaDaLinha(linha.numero(), "descricao", "Use no máximo " + CobrancasImportadas.MAXIMO_DA_DESCRICAO + " caracteres.");
        }
        return texto;
    }

    /** Vazio = aberta. */
    static boolean paga(Leitura lida, int n) {
        if (lida.erro()) {
            throw new FalhaDaLinha(n, "situacao", CELULA_COM_ERRO);
        }
        String texto = Buscas.semAcento(lida.texto());
        if (texto.isEmpty() || ABERTA.contains(texto)) {
            return false;
        }
        if (PAGA.contains(texto)) {
            return true;
        }
        throw new FalhaDaLinha(n, "situacao", SITUACAO_INVALIDA);
    }

    /** Só as formas da baixa manual ({@link FormaDePagamento#MANUAIS}); "Pix" é o Pix direto (o online tem baixa própria). */
    static FormaDePagamento forma(Leitura lida, int n) {
        if (lida.erro()) {
            throw new FalhaDaLinha(n, "forma", CELULA_COM_ERRO);
        }
        if (lida.vazio()) {
            throw new FalhaDaLinha(n, "forma", "Informe a forma do pagamento.");
        }
        FormaDePagamento forma = FORMAS.get(Buscas.semAcento(lida.texto()));
        if (forma == null) {
            throw new FalhaDaLinha(n, "forma", FORMA_INVALIDA);
        }
        return forma;
    }
}
