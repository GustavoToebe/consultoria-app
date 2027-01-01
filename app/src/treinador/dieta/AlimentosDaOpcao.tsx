import { PencilLine, Utensils } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { Alimento, ItemDieta, OpcaoRefeicao } from '../../api/tipos';
import { algumValorParcial, divisaoDasCalorias, type DivisaoDasCalorias, itemSemValor, itensSemValorPorCampo, novoItem, opcaoNaFrase, percentuaisInteiros, recalcularItem, somar, textoDosItensSemValor, type TotaisComFibra } from '../../dominio/dieta';
import { SEM_DADO } from '../../dominio/formatos';
import { gramasSemUnidade } from '../../dominio/opcoesDaRefeicao';
import { remover, substituir } from '../../dominio/editorTreino';
import { moverPara } from '../../dominio/reordenar';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { AlcaDeArraste, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import type { AcaoDoMenu } from '../FolhaDeAcoes';
import { focarCampoDaLinhaAberta } from '../../ui/focarCampoDaLinhaAberta';
import { Botao } from '../../ui/Botao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { SeloComDica } from '../../ui/SeloComDica';
import { fibraParcial, gramasNaTela, kcalNaTela, MACROS, MarcaDoMacro, TotalParaLeitor } from '../../ui/ValoresDaDieta';
import { BarraTracejada } from './BarraTracejada';
import { type ChaveDoValor, COLUNAS, COLUNAS_DE_VALOR, CONTORNO_DA_FAIXA, FIM_DA_LINHA, larguraDaTabela, type LargurasDasColunas, macroDa, type ModoDoItem, RECUO_DA_FAIXA, VAO_DA_TABELA } from './colunasDoAlimento';
import { estiloDaColuna, LinhaDoAlimento } from './LinhaDoAlimento';

/** Nenhum alimento aberto ("Fechar edição", tocar na linha aberta): nunca é uid de item (`novoUid` gera UUID). */
const NENHUM_ABERTO = 'nenhum-alimento-aberto';

/** Para onde um alimento vai fora desta refeição: arrastado até ela ou pelo ⋯. */
export interface ParaOutraRefeicao {
  /** Os nós dos destinos na tela (`useDestinosDeArraste`). */
  nos: ReadonlyMap<string, View>;
  /** As outras refeições da seção aberta; `nome` não se repete (é a chave na folha de ações). */
  destinos: { chave: string; nome: string; detalhe: string }[];
  aoMover: (itemUid: string, paraUid: string) => void;
  /** O alimento que acabou de chegar de outra refeição: não abre sozinho nem puxa o foco, como um novo faria. */
  chegou: string | null;
}

/**
 * A opção aberta (30/11, alimentos como linhas expansíveis, no padrão das séries do treino): "Alimentos (N)", o cabeçalho
 * das colunas (tabela), uma `LinhaDoAlimento` por item (uma aberta por vez; todas nascem recolhidas (11/12); o alimento
 * novo e o da pendência clicada abrem sozinhos, com o foco no campo), o "Novo alimento" tracejado na largura toda no fim da lista
 * (abre a busca na biblioteca), o "Item manual" secundário e o total da opção ("—" no que faltar, alinhado às colunas na
 * tabela). Teclado na lista (APG Accordion): setas, Home e End movem o foco entre as linhas; Enter e Espaço abrem e fecham.
 */
export function AlimentosDaOpcao({
  opcao, podeSalvarNaBiblioteca, larguraDisponivel, larguras, varias, comProblema, irPara, alimentos, aoMudarItens, aoEscolherAlimento, aoTrocarAlimento, aoRemoverItem, paraOutraRefeicao: outra,
}: {
  opcao: OpcaoRefeicao;
  /** Largura medida da opção (a do editor, sem colunas): decide entre a tabela e a linha empilhada. */
  larguraDisponivel: number;
  /** Larguras das colunas da tabela (`largurasDasColunas` na largura do conteúdo da refeição), as mesmas da comparação. */
  larguras: LargurasDasColunas;
  varias: boolean;
  comProblema: Set<string>;
  /**
   * A pendência clicada ("Ir ao primeiro"): uids do problema, do item à refeição; cada `vez` nova abre o alimento dela.
   * `saidas`: veio de um link do item sem valor (chip da refeição, aviso do Total do dia): o foco vai a "Trocar alimento".
   */
  irPara?: { uids: string[]; vez: number; saidas?: boolean } | null;
  alimentos: Map<string, Alimento>;
  podeSalvarNaBiblioteca?: boolean;
  aoMudarItens: (fn: (itens: ItemDieta[]) => ItemDieta[]) => void;
  aoEscolherAlimento: () => void;
  aoTrocarAlimento?: (uid: string) => void;
  aoRemoverItem?: (itemIndice: number, nomeItem: string) => void;
  paraOutraRefeicao?: ParaOutraRefeicao;
}) {
  // Com várias opções, o nome acessível diz a qual delas o botão serve (o texto visível é o mesmo em cada aba).
  const naOpcao = varias ? ` na ${opcaoNaFrase(opcao.rotulo)}` : '';
  const modo: ModoDoItem = larguraDisponivel >= larguraDaTabela() ? 'tabela' : 'empilhado';
  const rotuloDoTotal = `Total da ${opcaoNaFrase(opcao.rotulo)}`;
  const itens = opcao.itens;
  const totais = somar(itens);
  // A biblioteca inteira, para escolher substitutos (D3).
  const biblioteca = useMemo(() => [...alimentos.values()], [alimentos]);
  const web = Platform.OS === 'web';
  // Arrastar o alimento pela alça (18/11): a mesma regra da seta, de uma casa em uma (`moverPara`).
  const arraste = useArrasteDaLista({
    total: itens.length, folga: 3, aoSoltar: (de, para) => aoMudarItens((lista) => moverPara(lista, de, para)),
    fora: outra?.destinos.length ? { nos: outra.nos, destinos: outra.destinos, grupo: 'outra refeição', aoSoltar: (de, uid) => outra.aoMover(itens[de].uid, uid) } : undefined,
  });
  const moverDeRefeicao = (itemUid: string): AcaoDoMenu | null => (outra?.destinos.length ? {
    rotulo: 'Mover para outra refeição…', detalhe: 'Vai para o fim da refeição escolhida.', Icone: Utensils, aoTocar: () => undefined,
    opcoes: outra.destinos.map((d) => ({ rotulo: d.nome, detalhe: d.detalhe, aoTocar: () => outra.aoMover(itemUid, d.chave) })),
  } : null);

  // O alimento aberto é estado da tela: nada abre por padrão (11/12); nulo e o sentinela = nenhum.
  const [guardado, setGuardado] = useState<string | null>(null);
  const uids = itens.map((i) => i.uid);
  const abertoDe = (g: string | null, lista: string[]) => (g !== null && lista.includes(g) ? g : null);
  // Alimento novo e o da pendência abrem com o foco no campo (o da pendência, o marcado com erro), depois de o editor aparecer
  // e de a opção ser medida (a refeição que monta pelo clique troca a linha empilhada pela tabela e o campo focado sumiria).
  const raiz = useRef<View>(null);
  const [focar, setFocar] = useState<{ uid: string; pendencia: boolean; quantidade?: boolean } | null>(null);
  // Item sem valor aberto pelo toque ou por um link: o foco vai às saídas dele ("Trocar alimento" / "Informar valores").
  const [saida, setSaida] = useState<{ uid: string; vez: number } | null>(null);
  const focarSaidas = (uid: string) => setSaida((s) => ({ uid, vez: (s?.vez ?? 0) + 1 }));
  const medida = larguraDisponivel > 0;
  useEffect(() => { if (focar && medida) focarCampoDaLinhaAberta(raiz.current, focar.pendencia, focar.quantidade); }, [focar, medida]);
  // Item novo (da busca, manual ou de volta pelo Desfazer) abre sozinho, o primeiro quando entram vários; o aberto que saiu fecha tudo (não abre o vizinho).
  // Pela chave da lista: reordenar não abre nem fecha nada.
  const chave = uids.join('|');
  const [conhecidos, setConhecidos] = useState(chave);
  if (chave !== conhecidos) {
    const antes = conhecidos ? conhecidos.split('|') : [];
    const novo = uids.find((u) => !antes.includes(u) && u !== outra?.chegou);
    const abertoAntes = abertoDe(guardado, antes);
    setConhecidos(chave);
    if (novo) { setGuardado(novo); setFocar({ uid: novo, pendencia: false, quantidade: !!itens.find((i) => i.uid === novo)?.nome }); }
    else if (abertoAntes && !uids.includes(abertoAntes)) setGuardado(NENHUM_ABERTO);
  }
  // Pendência clicada: o alimento dela abre (a quantidade que falta precisa do campo). Só o clique abre: validar ou trocar
  // de refeição deixa tudo recolhido (11/12). Começa sem vez vista: a refeição que monta pelo clique também abre o dela.
  const [vezVista, setVezVista] = useState<number | null>(null);
  if (irPara && irPara.vez !== vezVista) {
    setVezVista(irPara.vez);
    const alvo = uids.find((u) => irPara.uids.includes(u));
    if (alvo && irPara.saidas) { setGuardado(alvo); focarSaidas(alvo); }
    else if (alvo) { setGuardado(alvo); setFocar({ uid: alvo, pendencia: true }); }
  }
  const abertoUid = abertoDe(guardado, uids);

  // Teclado (APG Accordion, opcional): setas para cima e para baixo, Home e End movem o foco entre as linhas, sem abrir.
  const linhas = useRef<(View | null)[]>([]);
  const aoTecla = (i: number) => (e: { nativeEvent?: { key?: string }; key?: string; preventDefault?: () => void }) => {
    const tecla = e.key ?? e.nativeEvent?.key;
    const alvo = tecla === 'ArrowDown' ? i + 1 : tecla === 'ArrowUp' ? i - 1 : tecla === 'Home' ? 0 : tecla === 'End' ? itens.length - 1 : null;
    if (alvo === null) return;
    e.preventDefault?.();
    linhas.current[(alvo + itens.length) % itens.length]?.focus();
  };
  // "Fechar edição" some com o editor: o foco volta à linha do alimento, que continua montada (WCAG 2.4.3).
  const focarDepois = useRef<number | null>(null);
  useEffect(() => {
    const i = focarDepois.current;
    if (i === null || !web) return;
    focarDepois.current = null;
    linhas.current[i]?.focus();
  });

  return (
    <View ref={raiz} style={estilos.opcao}>
      <View style={estilos.tituloDaOpcao}>
        <Texto variante="secao" style={estilos.cresce}>Alimentos ({itens.length})</Texto>
      </View>
      {itens.length === 0 ? <Texto variante="suave">Nenhum alimento nesta opção ainda. Adicione um da biblioteca ou um item manual.</Texto> : null}
      <View style={estilos.itens}>
        {modo === 'tabela' && itens.length ? <CabecalhoDosItens larguras={larguras} /> : null}
        {itens.map((item, ii) => (
          <LinhaDoAlimento
            key={item.uid}
            modo={modo}
            larguras={larguras}
            item={item}
            posicao={ii}
            total={itens.length}
            aberta={item.uid === abertoUid}
            aoAlternar={() => {
              const abrindo = item.uid !== abertoUid;
              setGuardado(abrindo ? item.uid : NENHUM_ABERTO);
              if (abrindo && itemSemValor(item)) focarSaidas(item.uid);
            }}
            focarQuantidade={!web && item.uid === focar?.uid && focar.quantidade}
            focarSaida={saida?.uid === item.uid ? saida.vez : undefined}
            aoFechar={() => { focarDepois.current = ii; setGuardado(NENHUM_ABERTO); }}
            comProblema={comProblema.has(item.uid)}
            alimento={item.alimentoId ? alimentos.get(item.alimentoId) : undefined}
            aoMudar={(novo) => aoMudarItens((lista) => substituir(lista, ii, recalcularItem(novo, novo.alimentoId ? alimentos.get(novo.alimentoId) : undefined)))}
            aoRenomear={(novo) => aoMudarItens((lista) => substituir(lista, ii, novo))}
            aoRemover={() => (aoRemoverItem ? aoRemoverItem(ii, item.nome || `Item ${ii + 1}`) : aoMudarItens((lista) => remover(lista, ii)))}
            aoMover={(d) => aoMudarItens((lista) => moverPara(lista, ii, ii + d))}
            // O manual troca pelo campo de nome; sem valor, também pela biblioteca (a saída "Trocar alimento", 14/12).
            aoTrocar={aoTrocarAlimento && (!item.manual || itemSemValor(item)) ? () => aoTrocarAlimento(item.uid) : undefined}
            biblioteca={biblioteca}
            podeSalvarNaBiblioteca={podeSalvarNaBiblioteca}
            // Com um item só não há alça (22/12), mas o lugar dela fica: o nome começa sempre no mesmo ponto.
            alca={<AlcaDeArraste arraste={arraste} indice={ii} />}
            nomes={itens.map((x) => x.nome)}
            arraste={arraste}
            moverDeRefeicao={moverDeRefeicao(item.uid)}
            registrar={(no) => { linhas.current[ii] = no; }}
            teclado={web ? ({ onKeyDown: aoTecla(ii) } as object) : {}}
          />
        ))}
        {/* "Novo alimento" (30/11) como a última linha da lista, como o "+ Nova série" do treino: tracejado, na largura toda,
            com a altura de uma linha recolhida, texto e ícone neutros. Abre a busca na biblioteca; o item entra aberto. */}
        <BarraTracejada rotulo="Novo alimento" rotuloAcessivel={`Novo alimento${naOpcao}`} aoTocar={aoEscolherAlimento} testID="novo-alimento" />
      </View>
      <LinhaDeAcoes>
        <Botao rotulo="Item manual" rotuloAcessivel={`Item manual${naOpcao}`} tipo="secundario" Icone={PencilLine} aoTocar={() => aoMudarItens((lista) => [...lista, novoItem()])} />
      </LinhaDeAcoes>
      {/* Opção vazia não tem total (seria "0 kcal"). */}
      {itens.length === 0 ? null : <TotalDaOpcao rotulo={rotuloDoTotal} itens={itens} totais={totais} modo={modo} larguras={larguras} />}
    </View>
  );
}

/** Cabeçalho das colunas, uma vez por opção. Fora do leitor de tela: cada linha já diz o nome e os valores numa frase. */
function CabecalhoDosItens({ larguras }: { larguras: LargurasDasColunas }) {
  return (
    <View testID="cabecalho-dos-alimentos" aria-hidden style={[estilos.linhaDaTabela, estilos.cabecalhoDosItens]}>
      {COLUNAS.map((c) => {
        const macro = macroDa(c.valor);
        return (
          <View key={c.chave} style={[estiloDaColuna(c, larguras), c.valor ? estilos.aDireita : null, estilos.celulaDoCabecalho]}>
            {macro ? <MarcaDoMacro cor={macro.cor} /> : null}
            {c.rotulo ? <Texto variante="rotulo" numberOfLines={1} style={estilos.tituloDaColuna}>{c.rotulo}</Texto> : null}
          </View>
        );
      })}
      <View style={{ width: FIM_DA_LINHA }} />
    </View>
  );
}

/** O número de um valor do total com a unidade junto: "437 kcal", "24,0 g"; "—" sem valor, sem unidade. */
const comUnidade = (chave: ChaveDoValor, v: number | null) => (v === null ? SEM_DADO : chave === 'kcal' ? `${kcalNaTela(v)} kcal` : gramasNaTela(v));
/** O rótulo de cada valor no total: "Kcal", "P", "C", "G" e "Fibra" (a marca vem de `macroDa`). */
const rotuloDoValor = (chave: ChaveDoValor) => (chave === 'kcal' ? 'Kcal' : MACROS.find((m) => m.chave === chave)?.curto ?? 'Fibra');

/**
 * O total da opção (01/12): faixa em `superficie3` com o fio `borda` em cima (o rodapé da tabela), para ler como um total
 * e não como mais um alimento. Na tabela (PC), o rótulo na coluna do nome e, embaixo de cada coluna, o rótulo
 * com a marca ("● P") sobre o número com a unidade ("24,0 g"), à direita como os números das linhas; empilhado (celular),
 * o rótulo em cima e os valores em grade de duas colunas ("● P 24,0 g"). Embaixo, a divisão das calorias ("● P 22%  ● C
 * 43%  ● G 35%"; sem macros, não aparece). Valor que soma só uma parte dos itens: o selo "parcial" ao lado do rótulo, que
 * diz no balão quais itens estão sem qual valor. O leitor ouve o total e a divisão numa frase cada; o selo é o único controle.
 */
function TotalDaOpcao({ rotulo, itens, totais, modo, larguras }: {
  rotulo: string; itens: ItemDieta[]; totais: TotaisComFibra; modo: ModoDoItem; larguras: LargurasDasColunas;
}) {
  const { cores } = useTema();
  const [dicaAberta, setDicaAberta] = useState(false);
  const parcial = algumValorParcial(totais) || fibraParcial(totais);
  const divisao = divisaoDasCalorias(totais);
  const cabeca = (
    <View style={estilos.cabecaDoTotal}>
      <Texto variante="rotulo" cor={cores.texto} aria-hidden>{rotulo}</Texto>
      {parcial ? (
        <SeloComDica texto="parcial" rotulo="Parcial: itens sem valor" dica={textoDosItensSemValor(itensSemValorPorCampo(itens))} aoMudar={setDicaAberta} />
      ) : null}
    </View>
  );
  const tabela = modo === 'tabela';
  return (
    <View role="group" aria-label={rotulo} style={[estilos.total, tabela ? estilos.totalNaTabela : null, { backgroundColor: cores.superficie3, borderTopColor: cores.borda }]}>
      <TotalParaLeitor rotulo={rotulo} totais={totais} />
      {tabela ? (
        <View style={[estilos.linhaDaTabela, estilos.linhaDoTotal]}>
          {COLUNAS.map((c) => (c.chave === 'nome'
            // Com o balão aberto, a célula do rótulo sobe de camada: as células depois dela pintariam por cima (web).
            ? <View key={c.chave} style={[estiloDaColuna(c, larguras), dicaAberta ? estilos.porCima : null]}>{cabeca}</View>
            : c.valor ? <ValorNaColuna key={c.chave} chave={c.valor} valor={totais[c.valor]} estilo={estiloDaColuna(c, larguras)} />
              : <View key={c.chave} style={estiloDaColuna(c, larguras)} />))}
          <View style={{ width: FIM_DA_LINHA }} />
        </View>
      ) : (
        <>
          {cabeca}
          <View style={estilos.gradeDoTotal} aria-hidden>
            {COLUNAS_DE_VALOR.map((c) => (c.valor ? (
              <View key={c.chave} style={estilos.valorNaGrade}>
                {c.valor === 'kcal' ? null : <MarcaDoMacro cor={macroDa(c.valor)?.cor ?? 'FIBRA'} />}
                <Texto numerico cor={cores.texto} style={estilos.numeroDoTotal}>
                  {c.valor === 'kcal' ? comUnidade('kcal', totais.kcal) : `${rotuloDoValor(c.valor)} ${comUnidade(c.valor, totais[c.valor])}`}
                </Texto>
              </View>
            ) : null))}
          </View>
        </>
      )}
      {divisao ? <DivisaoDasKcal divisao={divisao} recuo={tabela ? larguras.alca + larguras.numero + 2 * VAO_DA_TABELA : 0} /> : null}
    </View>
  );
}

/** Um valor na coluna da tabela: o rótulo com a marca em cima e o número com a unidade embaixo, à direita. */
function ValorNaColuna({ chave, valor, estilo }: { chave: ChaveDoValor; valor: number | null; estilo: ReturnType<typeof estiloDaColuna> }) {
  const { cores } = useTema();
  const macro = macroDa(chave);
  return (
    <View aria-hidden style={[estilo, estilos.aDireita, estilos.valorNaColuna]}>
      <View style={estilos.rotuloDoValor}>
        {macro ? <MarcaDoMacro cor={macro.cor} /> : null}
        <Texto variante="pequeno" cor="suave" numberOfLines={1}>{rotuloDoValor(chave)}</Texto>
      </View>
      {/* Sem quebra: "1250 kcal" passa para a esquerda (a coluna da quantidade fica vazia no total). */}
      <View style={estilos.numeroEUnidade}>
        <Texto numerico cor={cores.texto} style={estilos.numeroDoTotal}>{valor === null ? SEM_DADO : chave === 'kcal' ? kcalNaTela(valor) : gramasSemUnidade(valor)}</Texto>
        {valor === null ? null : <Texto variante="pequeno" cor="suave">{chave === 'kcal' ? 'kcal' : 'g'}</Texto>}
      </View>
    </View>
  );
}

/** "Divisão das kcal ● P 22%  ● C 43%  ● G 35%" (e "parcial"); o leitor ouve "proteína 22%, …". */
function DivisaoDasKcal({ divisao, recuo }: { divisao: DivisaoDasCalorias; recuo: number }) {
  const p = percentuaisInteiros(divisao);
  return (
    <View style={[estilos.divisao, { paddingLeft: recuo }]}>
      <Texto style={estilos.soParaLeitor}>{`Divisão das kcal: ${MACROS.map((m) => `${m.nome.toLowerCase()} ${p[m.chave]}%`).join(', ')}${divisao.parcial ? ', parcial' : ''}`}</Texto>
      <Texto variante="pequeno" cor="suave" aria-hidden>Divisão das kcal</Texto>
      {MACROS.map((m) => (
        <View key={m.chave} style={estilos.rotuloDoValor} aria-hidden>
          <MarcaDoMacro cor={m.cor} />
          <Texto variante="pequeno" numerico>{`${m.curto} ${p[m.chave]}%`}</Texto>
        </View>
      ))}
      {divisao.parcial ? <Texto variante="pequeno" cor="suave" aria-hidden>(parcial)</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  opcao: { gap: espaco(1), minWidth: 0 },
  tituloDaOpcao: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: 44 },
  cresce: { flex: 1 },
  // Os itens ficam a 6 px um do outro: cada faixa já separa pelo fundo.
  itens: { gap: 6 },
  linhaDaTabela: { flexDirection: 'row', alignItems: 'center', gap: VAO_DA_TABELA },
  // Mesmo recuo e contorno da faixa, para cada título ficar em cima da sua coluna.
  cabecalhoDosItens: { paddingHorizontal: RECUO_DA_FAIXA + CONTORNO_DA_FAIXA },
  celulaDoCabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  tituloDaColuna: { flexShrink: 1, textAlign: 'left' },
  aDireita: { alignItems: 'flex-end', justifyContent: 'flex-end' },
  textoADireita: { textAlign: 'right' },
  numeroDoTotal: { fontFamily: fontes.monoSemi, fontSize: 14, lineHeight: 20 },
  forte: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21 },
  // A faixa do total, como o rodapé de uma tabela: o fio de cima (`borda`) a separa das linhas também no Claro, onde a
  // `superficie3` fica a ~1,03:1 do poço das linhas (4.3); cantos de baixo no raio das linhas (12). Na tabela, o recuo delas.
  total: { borderTopWidth: 1, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), gap: espaco(1) },
  totalNaTabela: { paddingHorizontal: RECUO_DA_FAIXA + CONTORNO_DA_FAIXA, gap: espaco(0.5) },
  linhaDoTotal: { alignItems: 'flex-start' },
  porCima: { zIndex: 1 },
  cabecaDoTotal: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), minHeight: ALVO_TOQUE },
  valorNaColuna: { gap: 2, paddingTop: espaco(0.5) },
  rotuloDoValor: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  numeroEUnidade: { flexDirection: 'row', alignItems: 'baseline', gap: 3, flexShrink: 0 },
  // Duas colunas no celular: Kcal | P, C | G, Fibra.
  gradeDoTotal: { flexDirection: 'row', flexWrap: 'wrap', rowGap: espaco(0.75) },
  valorNaGrade: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), paddingRight: espaco(1) },
  divisao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: 2 },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
