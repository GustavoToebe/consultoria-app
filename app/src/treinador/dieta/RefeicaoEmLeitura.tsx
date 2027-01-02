import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { ItemDieta, OpcaoRefeicao, Refeicao } from '../../api/tipos';
import { avisosDeAlergeno } from '../../dominio/alergenos';
import { nomeDaOpcao, opcaoNaFrase, somar } from '../../dominio/dieta';
import { corDaRefeicao } from '../../dominio/corDaSerie';
import { numeroParaTela, SEM_DADO } from '../../dominio/formatos';
import { temMedida, textoDaMedida, textoDaQuantidade } from '../../dominio/medidaCaseira';
import { textoDoSubstituto } from '../../dominio/substitutos';
import { CONTA_NO_TOTAL, kcalDaAba, letraDoMarcador, nomeDaAba, tituloDaOpcao } from '../../dominio/opcoesDaRefeicao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { AlertaDeAlergeno, useAlergenosDaDieta } from '../../ui/AlertaDeAlergeno';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { Cartao } from '../../ui/Cartao';
import { AbasDasOpcoes } from '../../ui/MarcadorDeOpcao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { MarcaDoMacro, TotalParaLeitor, ValoresDaDieta, valoresPorExtenso } from '../../ui/ValoresDaDieta';
import { CabecalhoDoItem } from '../plano/CabecalhoDoItem';
import { idDaRefeicao, tituloDaRefeicao } from './CartaoRefeicao';
import { COLUNAS_DE_VALOR, macroDa, valorNaTela } from './colunasDoAlimento';

/** Barra lateral na cor da refeição, a mesma do `CartaoRefeicao` (a cor diz qual refeição é, nunca situação). */
const BARRA_DA_REFEICAO = 6;
/** Da largura da opção em diante, os alimentos ficam em tabela (nome, quantidade, kcal, P, C, G e fibra); abaixo, empilhados. */
const LARGURA_DA_TABELA = 600;
/** Larguras das colunas de número na tabela de leitura (o nome fica com o resto). */
const LARGURA_DA_QUANTIDADE = 112;
const LARGURA_DO_VALOR = 64;
const LARGURA_DA_FIBRA = 84;

/** "150 g", "2 unidades"; sem quantidade, "—" (nunca zero inventado). */
const quantidadeNaTela = (i: ItemDieta) => (i.quantidade === null ? SEM_DADO : `${numeroParaTela(i.quantidade)} ${i.unidade}`.trim());

/**
 * Uma refeição só para ler (visualização da dieta do aluno e dos modelos, Frente 4 passo 4): o cartão do editor com a barra
 * na cor da refeição e a faixa do título ("12:30 · Almoço", o subtotal da opção A embaixo), a observação e o modo de preparo
 * por extenso e as opções em abas (a mesma faixa do editor e da dieta do aluno, sem "+ Nova opção" nem ⋯), com os alimentos
 * da aberta e o total dela. Nada é campo nem botão de escrita; o que falta aparece como falta ("—").
 */
export function RefeicaoEmLeitura({ refeicao: r, posicao, style, aberta: expandida = true, aoAlternar }: {
  refeicao: Refeicao;
  posicao: number;
  /** Na coluna do editor (o editor em leitura, 15/12): estica até a base da linha, como o `CartaoRefeicao` com `preencher`. */
  style?: StyleProp<ViewStyle>;
  /** Com `aoAlternar` ("Prescrição no envio" em uma coluna, 29/12) o cartão abre e fecha; fechado, ficam o título e o subtotal. */
  aberta?: boolean;
  aoAlternar?: () => void;
}) {
  const { identificacao } = useTema();
  const corDaBarra = identificacao?.[corDaRefeicao(posicao)]?.cor;
  const [abertaUid, setAbertaUid] = useState<string | null>(null);
  const aberta = r.opcoes.find((o) => o.uid === abertaUid) ?? r.opcoes[0];
  const varias = r.opcoes.length > 1;
  const titulo = tituloDaRefeicao(r, posicao);
  const opcaoA = r.opcoes[0];
  const rotuloDoSubtotal = varias && opcaoA ? `Subtotal da refeição, ${opcaoNaFrase(opcaoA.rotulo)}` : 'Subtotal da refeição';
  const subtotal = opcaoA ? (
    <View role="group" aria-label={rotuloDoSubtotal}>
      <TotalParaLeitor rotulo={rotuloDoSubtotal} totais={somar(opcaoA.itens)} />
      <View aria-hidden style={estilos.subtotal}>
        {varias ? <Texto variante="pequeno">{nomeDaOpcao(opcaoA.rotulo)}:</Texto> : null}
        <ValoresDaDieta totais={somar(opcaoA.itens)} inicio />
      </View>
    </View>
  ) : undefined;
  const alimentos = aberta ? <AlimentosEmLeitura key={aberta.uid} opcao={aberta} varias={varias} /> : <Texto variante="suave">Sem opções.</Texto>;

  return (
    <AlvoDeRolagem chave={r.uid} style={style}>
      <View nativeID={idDaRefeicao(r.uid)} style={style}>
        <Cartao style={[style, corDaBarra ? { borderLeftWidth: BARRA_DA_REFEICAO, borderLeftColor: corDaBarra } : null]}
          cabecalho={<CabecalhoDoItem faixa titulo={titulo} detalhe={subtotal} aberto={expandida} aoAlternar={aoAlternar} nomeDoItem={titulo} />}>
          {expandida ? <>
          {r.observacao?.trim() ? <Dado rotulo="Observação">{r.observacao.trim()}</Dado> : null}
          {r.modoDePreparo?.trim() ? <Dado rotulo="Modo de preparo">{r.modoDePreparo.trim()}</Dado> : null}
          {varias && aberta ? (
            <AbasDasOpcoes rotulo={`Opções de ${titulo}`} aberta={aberta.uid} aoAbrir={setAbertaUid}
              abas={r.opcoes.map((o, i) => ({
                valor: o.uid,
                letra: letraDoMarcador(o.rotulo),
                titulo: tituloDaOpcao(o),
                rotuloAcessivel: nomeDaAba(o, i === 0, false),
                detalhe: <Texto variante="suave" numerico={o.itens.length > 0}>{kcalDaAba(o)}</Texto>,
                abaixo: i === 0 ? <Selo texto={CONTA_NO_TOTAL} /> : undefined,
              }))}>
              {alimentos}
            </AbasDasOpcoes>
          ) : alimentos}
          </> : null}
        </Cartao>
      </View>
    </AlvoDeRolagem>
  );
}

/**
 * Os alimentos de uma opção: em tabela da largura medida em diante (cabeçalho com as marcas dos macros, uma linha por
 * alimento, números à direita em algarismos tabulares) e, abaixo dela, empilhados (nome e quantidade na linha, os valores
 * embaixo, como na dieta do aluno). A observação do alimento vem sob o nome. No fim, o total da opção. O leitor de tela
 * ouve cada alimento numa frase só ("Arroz, 150 g: 192 kcal, proteína 3,8 g, …").
 */
function AlimentosEmLeitura({ opcao, varias }: { opcao: OpcaoRefeicao; varias: boolean }) {
  const { cores } = useTema();
  const [largura, setLargura] = useState(0);
  const tabela = largura >= LARGURA_DA_TABELA;
  const itens = opcao.itens;
  const rotuloDoTotal = varias ? `Total da ${opcaoNaFrase(opcao.rotulo)}` : 'Total da refeição';
  const totais = somar(itens);
  const alergenos = useAlergenosDaDieta();
  const comAlergeno = (s: NonNullable<ItemDieta['substitutos']>[number]) => {
    const avisos = avisosDeAlergeno([s], alergenos).map((a) => a.texto);
    return avisos.length ? `${textoDoSubstituto(s)} (${avisos.join('; ')})` : textoDoSubstituto(s);
  };
  return (
    <View style={estilos.opcao} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {itens.length > 1 ? <AlertaDeAlergeno itens={itens} /> : null}
      {itens.length === 0 ? <Texto variante="suave">{varias ? 'Nenhum alimento nesta opção.' : 'Nenhum alimento nesta refeição.'}</Texto> : (
        <View role="list" aria-label={`Alimentos da ${opcaoNaFrase(opcao.rotulo)}`}>
          {tabela ? <View style={estilos.recuo}><CabecalhoDaTabela /></View> : null}
          {itens.map((i, ii) => {
            const nome = i.nome.trim() || 'Alimento sem nome';
            const quantidade = quantidadeNaTela(i);
            const observacao = i.observacao?.trim();
            // Lote 3A: a medida caseira (na tabela, sob o nome; a coluna fica com o peso) e os substitutos, que não somam.
            const medida = temMedida(i) ? textoDaMedida(i.medidaCaseira!, i.medidaCaseiraQtd!) : null;
            const substitutos = i.substitutos?.length ? `Pode trocar por: ${i.substitutos.map(comAlergeno).join('; ')}` : null;
            return (
              <View key={i.uid} role="listitem" style={[estilos.item, tabela ? estilos.recuo : null, ii > 0 || tabela ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
                <Texto style={estilos.soParaLeitor}>{`${nome}, ${textoDaQuantidade(i)}: ${valoresPorExtenso(i)}${observacao ? `. ${observacao}` : ''}${substitutos ? `. ${substitutos}` : ''}`}</Texto>
                {tabela ? (
                  <View aria-hidden style={estilos.linhaDaTabela}>
                    <View style={estilos.colunaDoNome}>
                      <Texto>{nome}</Texto>
                      {medida ? <Texto variante="pequeno" numerico>{medida}</Texto> : null}
                      {observacao ? <Texto variante="pequeno">{observacao}</Texto> : null}
                      {substitutos ? <Texto variante="pequeno" numerico>{substitutos}</Texto> : null}
                    </View>
                    <Texto numerico style={[estilos.numero, { width: LARGURA_DA_QUANTIDADE }]}>{quantidade}</Texto>
                    {COLUNAS_DE_VALOR.map((c) => c.valor ? (
                      <Texto key={c.chave} numerico style={[estilos.numero, { width: c.valor === 'fibra' ? LARGURA_DA_FIBRA : LARGURA_DO_VALOR }]}>{valorNaTela(c.valor, i[c.valor])}</Texto>
                    ) : null)}
                  </View>
                ) : (
                  <View aria-hidden style={estilos.empilhado}>
                    <View style={estilos.linhaDoNome}>
                      <Texto style={estilos.nomeEmpilhado}>{nome}</Texto>
                      <Texto numerico>{textoDaQuantidade(i)}</Texto>
                    </View>
                    <ValoresDaDieta totais={i} inicio />
                    {observacao ? <Texto variante="pequeno">{observacao}</Texto> : null}
                    {substitutos ? <Texto variante="pequeno" numerico>{substitutos}</Texto> : null}
                  </View>
                )}
                <AlertaDeAlergeno itens={[i]} />
              </View>
            );
          })}
        </View>
      )}
      {itens.length === 0 ? null : (
        <View role="group" aria-label={rotuloDoTotal} style={[estilos.total, { backgroundColor: cores.superficie3, borderTopColor: cores.borda }]}>
          <TotalParaLeitor rotulo={rotuloDoTotal} totais={totais} />
          {tabela ? (
            <View aria-hidden style={estilos.linhaDaTabela}>
              <Texto variante="rotulo" cor={cores.texto} style={estilos.colunaDoNome}>{rotuloDoTotal}</Texto>
              <View style={{ width: LARGURA_DA_QUANTIDADE }} />
              {COLUNAS_DE_VALOR.map((c) => c.valor ? (
                <Texto key={c.chave} numerico style={[estilos.numero, estilos.forte, { width: c.valor === 'fibra' ? LARGURA_DA_FIBRA : LARGURA_DO_VALOR }]}>{valorNaTela(c.valor, totais[c.valor])}</Texto>
              ) : null)}
            </View>
          ) : (
            <View aria-hidden style={estilos.empilhado}>
              <Texto variante="rotulo" cor={cores.texto}>{rotuloDoTotal}</Texto>
              <ValoresDaDieta totais={totais} forte inicio />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

/** Títulos das colunas, com a marca de cada macro; fora do leitor de tela (cada linha já diz tudo numa frase). */
function CabecalhoDaTabela() {
  return (
    <View aria-hidden testID="cabecalho-dos-alimentos" style={[estilos.linhaDaTabela, estilos.cabecalho]}>
      <Texto variante="rotulo" style={estilos.colunaDoNome}>Alimento</Texto>
      <Texto variante="rotulo" style={[estilos.titulo, { width: LARGURA_DA_QUANTIDADE }]}>Quantidade</Texto>
      {COLUNAS_DE_VALOR.map((c) => {
        const macro = macroDa(c.valor);
        return (
          <View key={c.chave} style={[estilos.celulaDoTitulo, { width: c.valor === 'fibra' ? LARGURA_DA_FIBRA : LARGURA_DO_VALOR }]}>
            {macro ? <MarcaDoMacro cor={macro.cor} /> : null}
            <Texto variante="rotulo" numberOfLines={1}>{c.rotulo}</Texto>
          </View>
        );
      })}
    </View>
  );
}

/** Rótulo pequeno em cima e o texto embaixo, na medida de leitura (as quebras de linha do modo de preparo ficam). */
function Dado({ rotulo, children }: { rotulo: string; children: string }) {
  return (
    <View style={estilos.dado}>
      <Texto variante="rotulo">{rotulo}</Texto>
      <Texto style={estilos.textoCorrido}>{children}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  // Na tabela, as linhas têm o recuo da faixa do total: os números do total ficam embaixo das colunas.
  recuo: { paddingHorizontal: espaco(1.5) },
  subtotal: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  opcao: { gap: espaco(1), minWidth: 0 },
  item: { paddingVertical: espaco(1) },
  linhaDaTabela: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  cabecalho: { alignItems: 'center', paddingBottom: espaco(0.5) },
  colunaDoNome: { flex: 1, minWidth: 0, gap: 2 },
  titulo: { textAlign: 'right' },
  celulaDoTitulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(0.5) },
  numero: { textAlign: 'right' },
  forte: { fontFamily: fontes.semi },
  empilhado: { gap: espaco(0.5) },
  linhaDoNome: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: espaco(2) },
  nomeEmpilhado: { flex: 1, minWidth: 0 },
  total: { borderTopWidth: 1, borderRadius: 12, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  dado: { gap: 2 },
  textoCorrido: { maxWidth: LARGURA_TEXTO_CORRIDO },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
