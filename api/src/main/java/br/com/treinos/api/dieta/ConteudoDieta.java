package br.com.treinos.api.dieta;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.function.UnaryOperator;
import java.util.stream.Stream;

/**
 * Conteúdo do plano de dieta, no formato dos PDFs do Saraiva. Os valores de cada item são calculados no
 * app ao editar e gravados aqui; a versão publicada guarda os números e não recalcula. {@code suplementacao} é campo
 * livre do treinador: o sistema só guarda e mostra (sem validar, sugerir nem calcular nada).
 *
 * <p>{@code ergogenicos} (medicação e ergogênicos do aluno) é dado sensível: só sai do servidor para quem tem
 * {@code ERGOGENICO_LER} (e para o próprio aluno), só muda com {@code ERGOGENICO_ALTERAR} e nunca vai para modelo
 * ({@link #semErgogenicos()}). Dose, horário e prescrição são texto que o treinador escreve; nada é sugerido nem calculado.
 *
 * <p>{@code aguaLitros} é a água por dia que o treinador escreveu (pedido do Saraiva em 17/10, para o aluno ver no início).
 * Só se mostra: o sistema não calcula, não sugere meta e não registra consumo. Nulo = não aparece.
 *
 * <p>{@code Item.fatorCorrecao}/{@code Item.fatorCoccao} são os fatores do alimento da biblioteca, copiados pelo servidor
 * ao publicar ({@code PlanoDietaService.paraPublicar}) para a versão imutável levar o que o app do aluno precisa para a
 * lista de compras, inclusive sem internet. O que o cliente manda nesses campos não vale: a publicação regrava os dois.
 *
 * <p>{@code Refeicao.modoDePreparo} é a receita da refeição (pedido de 28/10): texto livre do treinador, até
 * {@link #MODO_DE_PREPARO_MAXIMO} caracteres, com as quebras de linha que ele escreveu. Só se guarda e mostra (editor,
 * dieta do aluno e PDF): o sistema não calcula rendimento, porção nem conversão, e o texto nunca vai a log nem à
 * auditoria. Copiar, aplicar modelo e replicar levam o campo junto; a anonimização apaga a dieta inteira.
 *
 * {@code Item.grupo} (grupo do alimento, que agrupa a lista de compras) segue a mesma regra: copiado do alimento atual
 * na publicação, nulo no item manual.
 *
 * <p>{@code Item.fibra} (g na quantidade do item) vai pelo mesmo caminho dos macros: o app a calcula ao editar e a
 * versão publicada guarda o número. Nula = sem dado ("—"), nunca zero; versões publicadas antes do campo leem como nula
 * (sem migração do JSON). Não entra na kcal. <b>Todo método que reconstrói o {@code Item} leva {@code fibra}</b>.
 *
 * <p>{@code Item.observacao} é o recado do treinador sobre aquele alimento no plano (até {@link #OBSERVACAO_DO_ITEM_MAXIMO}
 * depois do strip; vazio = nulo; não confundir com {@code Refeicao.observacao}). Não vem da biblioteca e nunca vai a log,
 * auditoria nem mensagem de erro. <b>Todo método que reconstrói o {@code Item} leva {@code observacao}</b>.
 *
 * <p>{@code variacoes} (dieta por dia da semana, ciclo de carbo; plano {@code dieta-por-dia-da-semana}): sem variação, as
 * refeições ficam em {@code refeicoes} e valem nos 7 dias; com variação, cada uma guarda {@code uid}, {@code rotulo},
 * {@code dias} (1 = segunda ... 7 = domingo) e as próprias refeições, e {@code refeicoes} da raiz fica vazia (o
 * {@link ValidadorDieta} recusa as duas juntas). Orientações, observações, suplementação, medicação e água são globais, na
 * raiz. Nunca vem nulo (lista vazia = sem variação). O {@code rotulo} é texto do treinador: nunca em log nem em mensagem
 * de erro. <b>Todo método que reconstrói o record leva {@code variacoes}</b>; não crie construtor de 9 argumentos "sem
 * variações", que compilaria e apagaria as variações em silêncio.
 *
 * <p>{@code exibicaoValores} (o que o aluno vê dos números da dieta, no app e no PDF): {@code COMPLETO}, {@code SEM_KCAL}
 * ou {@code SO_QUANTIDADES}; nulo lê {@code COMPLETO} (versão gravada antes do campo, sem migração do JSON). É texto, não
 * enum, para o valor desconhecido chegar ao {@link ValidadorDieta} (422 {@code PLANO_INVALIDO}) em vez de cair no Jackson.
 * O editor do treinador mostra tudo sempre. <b>Todo método que reconstrói o record leva {@code exibicaoValores}</b>.
 *
 * <p>{@code Item.nome} é o nome mostrado do alimento: o treinador pode trocá-lo mantendo o {@code alimentoId}. A
 * publicação recopia da biblioteca os fatores, o grupo e o {@code nomeBiblioteca} (o nome do alimento no momento; nulo no
 * item manual), que só a lista de compras usa para estimar o fator que falta; kcal, macros e fibra ficam os do item
 * (calculados no editor) e trocar o nome não recalcula nada. A publicação nunca substitui o nome pelo da biblioteca e ele
 * nunca vai a log nem à auditoria.
 *
 * <p>{@code Item.medidaCaseira}/{@code medidaCaseiraQtd} (lote 3A, D4): "4 colheres de sopa". {@code quantidade} continua
 * sendo sempre o peso real em g ou ml ("(100 g)"); a medida só se mostra e a publicação não recalcula nada com ela.
 * {@code Item.substitutos} (D3): até {@link #SUBSTITUTOS_MAXIMO} alimentos que o aluno pode usar no lugar do item, com a
 * quantidade equivalente que o editor sugeriu (e o treinador pode ter mudado); nunca entram em total nem na lista de
 * compras. <b>Todo método que reconstrói o {@code Item} leva os quatro campos</b>.
 */
public record ConteudoDieta(
        @Size(max = 200) String objetivo,
        @Size(max = 10) String dataInicio,
        @Size(max = 120) String profissional,
        @NotNull @Size(max = 12) List<@Valid @NotNull Refeicao> refeicoes,
        @Size(max = 30) List<@Valid @NotNull Orientacao> orientacoes,
        @Size(max = 8000) String observacoes,
        @Size(max = 40) List<@Valid @NotNull Suplemento> suplementacao,
        @Size(max = 40) List<@Valid @NotNull Ergogenico> ergogenicos,
        @DecimalMin("0") @DecimalMax("100") BigDecimal aguaLitros,
        @Size(max = 7) List<@Valid @NotNull Variacao> variacoes,
        @Size(max = 20) String exibicaoValores) {

    public ConteudoDieta {
        variacoes = variacoes == null ? List.of() : variacoes;
        exibicaoValores = exibicaoValores == null ? EXIBICAO_COMPLETO : exibicaoValores;
    }

    public static final String EXIBICAO_COMPLETO = "COMPLETO";

    /** Valores aceitos de {@code exibicaoValores} (o mesmo do app). */
    public static final Set<String> EXIBICOES_DE_VALORES = Set.of(EXIBICAO_COMPLETO, "SEM_KCAL", "SO_QUANTIDADES");

    /** Limite do nome mostrado do item (o mesmo do app); conferido ao salvar e na publicação. */
    public static final int NOME_DO_ITEM_MAXIMO = 160;

    /** Substitutos por item (D3) e tamanho do nome da medida caseira (o mesmo do app e da biblioteca). */
    public static final int SUBSTITUTOS_MAXIMO = 6;
    public static final int MEDIDA_CASEIRA_MAXIMO = 160;

    /**
     * Conteúdo novo (importação e seed), que nasce {@code COMPLETO}.
     * shortcut: nunca para copiar um conteúdo existente (apagaria o exibicaoValores); sai quando a importação passar a usar o construtor completo.
     */
    public ConteudoDieta(String objetivo, String dataInicio, String profissional, List<Refeicao> refeicoes,
                         List<Orientacao> orientacoes, String observacoes, List<Suplemento> suplementacao,
                         List<Ergogenico> ergogenicos, BigDecimal aguaLitros, List<Variacao> variacoes) {
        this(objetivo, dataInicio, profissional, refeicoes, orientacoes, observacoes, suplementacao, ergogenicos,
                aguaLitros, variacoes, null);
    }

    /** Limite do modo de preparo da refeição (o mesmo do app, `MODO_DE_PREPARO_MAXIMO` em `dominio/dieta.ts`). */
    public static final int MODO_DE_PREPARO_MAXIMO = 2000;

    /** Limite da observação por alimento (o mesmo do app); conferido depois do strip, ao salvar e na publicação. */
    public static final int OBSERVACAO_DO_ITEM_MAXIMO = 300;

    /** Sem a água por dia. */
    public ConteudoDieta(String objetivo, String dataInicio, String profissional, List<Refeicao> refeicoes,
                         List<Orientacao> orientacoes, String observacoes, List<Suplemento> suplementacao,
                         List<Ergogenico> ergogenicos) {
        this(objetivo, dataInicio, profissional, refeicoes, orientacoes, observacoes, suplementacao, ergogenicos, null,
                null);
    }

    /** Sem a lista de medicação e ergogênicos nem a água (a maior parte dos usos). */
    public ConteudoDieta(String objetivo, String dataInicio, String profissional, List<Refeicao> refeicoes,
                         List<Orientacao> orientacoes, String observacoes, List<Suplemento> suplementacao) {
        this(objetivo, dataInicio, profissional, refeicoes, orientacoes, observacoes, suplementacao, null, null, null);
    }

    public record Refeicao(
            UUID uid,
            @Size(max = 80) String nome,
            @Size(max = 5) String horario,
            @Size(max = 1000) String observacao,
            @Size(max = 6) List<@Valid @NotNull Opcao> opcoes,
            @Size(max = MODO_DE_PREPARO_MAXIMO) String modoDePreparo) {

        /** Sem o modo de preparo (seed, receitas padrão e testes). */
        public Refeicao(UUID uid, String nome, String horario, String observacao, List<Opcao> opcoes) {
            this(uid, nome, horario, observacao, opcoes, null);
        }

        public List<Opcao> opcoesOuVazio() {
            return opcoes == null ? List.of() : opcoes;
        }
    }

    public record Opcao(
            UUID uid,
            @Size(max = 10) String rotulo,
            @Size(max = 40) List<@Valid @NotNull Item> itens) {

        public List<Item> itensOuVazio() {
            return itens == null ? List.of() : itens;
        }
    }

    public record Item(
            UUID uid,
            UUID alimentoId,
            @Size(max = NOME_DO_ITEM_MAXIMO) String nome,
            BigDecimal quantidade,
            @Size(max = 5) String unidade,
            BigDecimal kcal,
            BigDecimal proteina,
            BigDecimal carboidrato,
            BigDecimal gordura,
            Boolean manual,
            BigDecimal fatorCorrecao,
            BigDecimal fatorCoccao,
            @Size(max = 60) String grupo,
            BigDecimal fibra,
            @Size(max = OBSERVACAO_DO_ITEM_MAXIMO) String observacao,
            @Size(max = MEDIDA_CASEIRA_MAXIMO) String medidaCaseira,
            BigDecimal medidaCaseiraQtd,
            @Size(max = SUBSTITUTOS_MAXIMO) List<@Valid @NotNull Substituto> substitutos,
            @Size(max = NOME_DO_ITEM_MAXIMO) String nomeBiblioteca) {

        /** Aparada; em branco vira nulo, então toda leitura (corpo, rascunho, versão antiga sem o campo) sai igual. */
        public Item {
            observacao = observacao == null || observacao.isBlank() ? null : observacao.strip();
            medidaCaseira = medidaCaseira == null || medidaCaseira.isBlank() ? null : medidaCaseira.strip();
            substitutos = substitutos == null ? List.of() : substitutos;
        }

        /** Sem os dados da biblioteca (rascunho, modelo, seed e testes: só a publicação os preenche), fibra nem observação. */
        public Item(UUID uid, UUID alimentoId, String nome, BigDecimal quantidade, String unidade, BigDecimal kcal,
                    BigDecimal proteina, BigDecimal carboidrato, BigDecimal gordura, Boolean manual) {
            this(uid, alimentoId, nome, quantidade, unidade, kcal, proteina, carboidrato, gordura, manual, null, null,
                    null, null, null);
        }

        /**
         * Item novo sem medida caseira, substitutos nem nome da biblioteca (importação, dietas padrão e a V130).
         * shortcut: só para item que nunca teve esses campos (lido de fora ou da lista padrão); copiar um item gravado por
         * aqui apagaria medida e substitutos. Sai quando a importação passar a usar o construtor completo.
         */
        public Item(UUID uid, UUID alimentoId, String nome, BigDecimal quantidade, String unidade, BigDecimal kcal,
                    BigDecimal proteina, BigDecimal carboidrato, BigDecimal gordura, Boolean manual,
                    BigDecimal fatorCorrecao, BigDecimal fatorCoccao, String grupo, BigDecimal fibra, String observacao) {
            this(uid, alimentoId, nome, quantidade, unidade, kcal, proteina, carboidrato, gordura, manual, fatorCorrecao,
                    fatorCoccao, grupo, fibra, observacao, null, null, null, null);
        }

        /**
         * Cópia com os fatores, o grupo e o nome da biblioteca trocados (a publicação põe os do alimento atual; nulos sem
         * alimento). Medida caseira e substitutos passam intactos.
         */
        public Item comDadosDaBiblioteca(BigDecimal correcao, BigDecimal coccao, String grupoDoAlimento,
                                         String nomeDoAlimento) {
            return new Item(uid, alimentoId, nome, quantidade, unidade, kcal, proteina, carboidrato, gordura, manual,
                    correcao, coccao, grupoDoAlimento, fibra, observacao, medidaCaseira, medidaCaseiraQtd, substitutos,
                    nomeDoAlimento);
        }
    }

    /**
     * Alimento que o aluno pode usar no lugar do item (D3, um nível só): nome, quantidade equivalente e unidade, mais a
     * {@code kcal} dessa quantidade (calculada pelo editor; nula em dieta antiga ou sem dado), que o aluno vê quando o modo
     * de exibição mostra kcal, e os macros dessa quantidade (também nulos em dieta antiga), que só servem à marcação do
     * aluno ("comi o substituto"). Nunca soma em total, refeição nem lista de compras.
     * {@code alimentoId} é o da biblioteca de onde veio (nulo se não há).
     */
    public record Substituto(
            UUID alimentoId,
            @Size(max = NOME_DO_ITEM_MAXIMO) String nome,
            BigDecimal quantidade,
            @Size(max = 5) String unidade,
            BigDecimal kcal,
            BigDecimal proteina,
            BigDecimal carboidrato,
            BigDecimal gordura) {
    }

    /** Variação da dieta por dias da semana; {@code dias} de 1 (segunda) a 7 (domingo), sem repetir entre variações. */
    public record Variacao(
            UUID uid,
            @Size(max = 40) String rotulo,
            @Size(max = 7) List<@NotNull @Min(1) @Max(7) Integer> dias,
            @Size(max = 12) List<@Valid @NotNull Refeicao> refeicoes) {

        public List<Integer> diasOuVazio() {
            return dias == null ? List.of() : dias;
        }

        public List<Refeicao> refeicoesOuVazio() {
            return refeicoes == null ? List.of() : refeicoes;
        }
    }

    public record Orientacao(@Size(max = 80) String titulo, @Size(max = 2000) String texto) {
    }

    public record Suplemento(
            UUID uid,
            @Size(max = 120) String nome,
            @Size(max = 120) String dose,
            @Size(max = 120) String horario,
            @Size(max = 500) String observacao,
            @Size(max = 500) String link,
            // até 40 caracteres depois do strip, conferido na publicação (ValidadorDieta); o @Size só limita o rascunho
            @Size(max = 500) String cupom,
            // Da biblioteca: o suplemento escolhido, para o alerta de alérgeno. Nulo no escrito à mão.
            UUID alimentoId) {
    }

    /** Item copiado da biblioteca (nome, princípio ativo, concentração); o resto o treinador escreve. */
    public record Ergogenico(
            UUID uid,
            @Size(max = 120) String nome,
            @Size(max = 160) String principioAtivo,
            @Size(max = 40) String concentracao,
            @Size(max = 120) String dose,
            @Size(max = 120) String horario,
            @Size(max = 500) String observacao,
            @Size(max = 200) String prescricao) {
    }

    public static ConteudoDieta vazio() {
        return new ConteudoDieta(null, null, null, List.of(), List.of(), null, List.of());
    }

    /** Cópia sem a lista de medicação e ergogênicos (modelos nunca a levam). */
    public ConteudoDieta semErgogenicos() {
        return comErgogenicos(null);
    }

    public ConteudoDieta comErgogenicos(List<Ergogenico> lista) {
        return new ConteudoDieta(objetivo, dataInicio, profissional, refeicoes, orientacoes, observacoes, suplementacao,
                lista, aguaLitros, variacoes, exibicaoValores);
    }

    /** Cópia com a data de início trocada (seed): leva todo o resto, inclusive as variações. */
    public ConteudoDieta comDataInicio(String data) {
        return new ConteudoDieta(objetivo, data, profissional, refeicoes, orientacoes, observacoes, suplementacao,
                ergogenicos, aguaLitros, variacoes, exibicaoValores);
    }

    public List<Refeicao> refeicoesOuVazio() {
        return refeicoes == null ? List.of() : refeicoes;
    }

    /** As refeições da raiz e as de cada variação (publicar e validar olham tudo, não só a raiz). */
    public List<Refeicao> todasAsRefeicoes() {
        return Stream.concat(refeicoesOuVazio().stream(), variacoes.stream().flatMap(v -> v.refeicoesOuVazio().stream()))
                .toList();
    }

    public List<Suplemento> suplementacaoOuVazio() {
        return suplementacao == null ? List.of() : suplementacao;
    }

    /** Cópia com cada item trocado por {@code troca} (mesmos uids e o resto igual), na raiz e em cada variação. */
    public ConteudoDieta comItens(UnaryOperator<Item> troca) {
        return mapearRefeicoes(lista -> lista == null ? null : lista.stream().map(r -> new Refeicao(r.uid(), r.nome(),
                r.horario(), r.observacao(), r.opcoes() == null ? null : r.opcoes().stream().map(o -> new Opcao(
                        o.uid(), o.rotulo(), o.itens() == null ? null : o.itens().stream().map(troca).toList()))
                        .toList(), r.modoDePreparo())).toList(), v -> v);
    }

    /** Cópia com uids novos (receita, cópia ou replicação), inclusive o de cada variação (rótulo e dias ficam). */
    public ConteudoDieta comUidsNovos() {
        Supplier<UUID> novo = UUID::randomUUID;
        UnaryOperator<List<Refeicao>> novasRefeicoes = lista -> lista == null ? List.of() : lista.stream()
                .map(r -> new Refeicao(novo.get(), r.nome(), r.horario(), r.observacao(), r.opcoesOuVazio().stream()
                        .map(o -> new Opcao(novo.get(), o.rotulo(), o.itensOuVazio().stream().map(i -> new Item(
                                novo.get(), i.alimentoId(), i.nome(), i.quantidade(), i.unidade(), i.kcal(),
                                i.proteina(), i.carboidrato(), i.gordura(), i.manual(), i.fatorCorrecao(),
                                i.fatorCoccao(), i.grupo(), i.fibra(), i.observacao(), i.medidaCaseira(),
                                i.medidaCaseiraQtd(), i.substitutos(), i.nomeBiblioteca())).toList())).toList(),
                        r.modoDePreparo())).toList();
        ConteudoDieta base = mapearRefeicoes(novasRefeicoes,
                v -> new Variacao(novo.get(), v.rotulo(), v.dias(), v.refeicoes()));
        List<Suplemento> suplementos = suplementacaoOuVazio().stream().map(s -> new Suplemento(novo.get(), s.nome(),
                s.dose(), s.horario(), s.observacao(), s.link(), s.cupom(), s.alimentoId())).toList();
        List<Ergogenico> medicacao = ergogenicos == null ? null : ergogenicos.stream().map(e -> new Ergogenico(novo.get(),
                e.nome(), e.principioAtivo(), e.concentracao(), e.dose(), e.horario(), e.observacao(),
                e.prescricao())).toList();
        return new ConteudoDieta(objetivo, dataInicio, profissional, base.refeicoes, orientacoes, observacoes,
                suplementos, medicacao, aguaLitros, base.variacoes, exibicaoValores);
    }

    /**
     * Único ponto que reconstrói a raiz e as variações juntas: {@code troca} vale para a lista de refeições da raiz e de
     * cada variação; {@code daVariacao} ajusta o resto da variação (uid novo, por exemplo) depois da troca.
     */
    private ConteudoDieta mapearRefeicoes(UnaryOperator<List<Refeicao>> troca, UnaryOperator<Variacao> daVariacao) {
        List<Variacao> novas = variacoes.stream().map(v -> daVariacao.apply(
                new Variacao(v.uid(), v.rotulo(), v.dias(), troca.apply(v.refeicoes())))).toList();
        return new ConteudoDieta(objetivo, dataInicio, profissional, troca.apply(refeicoes), orientacoes, observacoes,
                suplementacao, ergogenicos, aguaLitros, novas, exibicaoValores);
    }
}
