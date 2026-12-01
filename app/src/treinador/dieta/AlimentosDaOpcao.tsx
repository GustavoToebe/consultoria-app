import { PencilLine, Plus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Alimento, ItemDieta, OpcaoRefeicao } from '../../api/tipos';
import { novoItem, opcaoNaFrase, recalcularItem, somar, type TotaisComFibra } from '../../dominio/dieta';
import { remover, substituir } from '../../dominio/editorTreino';
import { lugarDaPrevia, preferenciaDoClique } from '../../dominio/lugarDaPrevia';
import { moverPara } from '../../dominio/reordenar';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { AlcaDeArraste, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { fibraParcial, MarcaDoMacro, TotalParaLeitor, ValoresDaDieta, type ValoresComFibra } from '../../ui/ValoresDaDieta';
import { COLUNAS, CONTORNO_DA_FAIXA, FIM_DA_LINHA, larguraDaTabela, type LargurasDasColunas, macroDa, type ModoDoItem, RECUO_DA_FAIXA, VAO_DA_TABELA, valorNaTela } from './colunasDoAlimento';
import { AlcaDesativada, estiloDaColuna, LinhaDoAlimento } from './LinhaDoAlimento';

/** Nenhum alimento aberto ("Fechar edição", tocar na linha aberta): nunca é uid de item (`novoUid` gera UUID). */
const NENHUM_ABERTO = 'nenhum-alimento-aberto';
/** Altura da linha recolhida (o alvo de 44, o respiro de cima e de baixo e o contorno): a do "Novo alimento". */
const ALTURA_DA_LINHA = ALVO_TOQUE + 2 * espaco(0.5) + 2 * CONTORNO_DA_FAIXA;

/**
 * A opção aberta (30/11, alimentos como linhas expansíveis, no padrão das séries do treino): "Alimentos (N)", o cabeçalho
 * das colunas (tabela), uma `LinhaDoAlimento` por item (uma aberta por vez; a primeira nasce aberta, como a série 1; o
 * alimento novo e o que a validação aponta abrem sozinhos), o "Novo alimento" tracejado na largura toda no fim da lista
 * (abre a busca na biblioteca), o "Item manual" secundário e o total da opção ("—" no que faltar, alinhado às colunas na
 * tabela). Teclado na lista (APG Accordion): setas, Home e End movem o foco entre as linhas; Enter e Espaço abrem e fecham.
 */
export function AlimentosDaOpcao({
  opcao, larguraDisponivel, larguras, varias, comProblema, alimentos, aoMudarItens, aoEscolherAlimento, aoTrocarAlimento, aoRemoverItem, nomeDaRefeicao, corDaRefeicao,
}: {
  opcao: OpcaoRefeicao;
  /** Largura medida da opção (a do editor, sem colunas): decide entre a tabela e a linha empilhada, e o lugar da prévia. */
  larguraDisponivel: number;
  /** Larguras das colunas da tabela (`largurasDasColunas` na largura do conteúdo da refeição), as mesmas da comparação. */
  larguras: LargurasDasColunas;
  varias: boolean;
  comProblema: Set<string>;
  alimentos: Map<string, Alimento>;
  aoMudarItens: (fn: (itens: ItemDieta[]) => ItemDieta[]) => void;
  aoEscolherAlimento: () => void;
  aoTrocarAlimento?: (uid: string) => void;
  aoRemoverItem?: (itemIndice: number, nomeItem: string) => void;
  /** Para a prévia do aluno: o título do cartão e a cor da refeição. */
  nomeDaRefeicao: string;
  corDaRefeicao?: { cor: string; fundo: string };
}) {
  const { cores, preferencias, escolherPreferencia } = useTema();
  // Com várias opções, o nome acessível diz a qual delas o botão serve (o texto visível é o mesmo em cada aba).
  const naOpcao = varias ? ` na ${opcaoNaFrase(opcao.rotulo)}` : '';
  const modo: ModoDoItem = larguraDisponivel >= larguraDaTabela() ? 'tabela' : 'empilhado';
  const rotuloDoTotal = `Total da ${opcaoNaFrase(opcao.rotulo)}`;
  const itens = opcao.itens;
  const totais = somar(itens);
  const web = Platform.OS === 'web';
  // Arrastar o alimento pela alça (18/11): a mesma regra da seta, de uma casa em uma (`moverPara`).
  const arraste = useArrasteDaLista({ total: itens.length, folga: 3, aoSoltar: (de, para) => aoMudarItens((lista) => moverPara(lista, de, para)) });

  // O alimento aberto é estado da tela: nasce o primeiro (como a série 1 do treino); nulo = o primeiro (opção que nasceu
  // vazia), o sentinela = nenhum.
  const [guardado, setGuardado] = useState<string | null>(() => itens[0]?.uid ?? null);
  const uids = itens.map((i) => i.uid);
  const abertoDe = (g: string | null, lista: string[]) => (g === NENHUM_ABERTO ? null : g !== null && lista.includes(g) ? g : lista[0] ?? null);
  // Item novo (da busca, manual ou de volta pelo Desfazer) abre sozinho; o aberto que saiu fecha tudo (não abre o vizinho).
  // Pela chave da lista: reordenar não abre nem fecha nada.
  const chave = uids.join('|');
  const [conhecidos, setConhecidos] = useState(chave);
  if (chave !== conhecidos) {
    const antes = conhecidos ? conhecidos.split('|') : [];
    const novo = uids.filter((u) => !antes.includes(u)).at(-1);
    const abertoAntes = abertoDe(guardado, antes);
    setConhecidos(chave);
    if (novo) setGuardado(novo);
    else if (abertoAntes && !uids.includes(abertoAntes)) setGuardado(NENHUM_ABERTO);
    // O "primeiro" vira o uid dele: mover outro para o topo não troca o alimento aberto.
    else if (guardado === null && abertoAntes) setGuardado(abertoAntes);
  }
  // Problemas novos da validação: o primeiro alimento com problema abre, para ele não ficar escondido numa linha fechada
  // (a quantidade que falta precisa do campo). Pela chave: validar de novo com os mesmos problemas não muda o aberto.
  const comProblemaAqui = uids.filter((u) => comProblema.has(u));
  const chaveDosProblemas = [...comProblemaAqui].sort().join('|');
  const [problemasVistos, setProblemasVistos] = useState('');
  if (chaveDosProblemas !== problemasVistos) {
    setProblemasVistos(chaveDosProblemas);
    const aberto = abertoDe(guardado, uids);
    if (comProblemaAqui.length && !(aberto && comProblema.has(aberto))) setGuardado(comProblemaAqui[0]);
  }
  const abertoUid = abertoDe(guardado, uids);

  // A prévia do aluno pela preferência das séries e pela largura desta opção (não da janela).
  const previa = {
    lugar: lugarDaPrevia(preferencias?.previaNoEditor ?? 'AUTOMATICA', larguraDisponivel > 0 ? larguraDisponivel : null),
    aoAlternar: (abrir: boolean) => escolherPreferencia({ previaNoEditor: preferenciaDoClique(abrir) }),
    nomeDaRefeicao,
    cor: corDaRefeicao,
    comFibra: itens.some((i) => i.fibra != null),
  };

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
    <View style={estilos.opcao}>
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
            aoAlternar={() => setGuardado(item.uid === abertoUid ? NENHUM_ABERTO : item.uid)}
            aoFechar={() => { focarDepois.current = ii; setGuardado(NENHUM_ABERTO); }}
            comProblema={comProblema.has(item.uid)}
            alimento={item.alimentoId ? alimentos.get(item.alimentoId) : undefined}
            aoMudar={(novo) => aoMudarItens((lista) => substituir(lista, ii, recalcularItem(novo, novo.alimentoId ? alimentos.get(novo.alimentoId) : undefined)))}
            aoRemover={() => (aoRemoverItem ? aoRemoverItem(ii, item.nome || `Item ${ii + 1}`) : aoMudarItens((lista) => remover(lista, ii)))}
            aoMover={(d) => aoMudarItens((lista) => moverPara(lista, ii, ii + d))}
            aoTrocar={aoTrocarAlimento && !item.manual ? () => aoTrocarAlimento(item.uid) : undefined}
            // Com um item só a alça aparece desativada: o nome começa sempre no mesmo lugar.
            alca={itens.length > 1 ? <AlcaDeArraste arraste={arraste} indice={ii} /> : <AlcaDesativada />}
            arraste={arraste}
            registrar={(no) => { linhas.current[ii] = no; }}
            teclado={web ? ({ onKeyDown: aoTecla(ii) } as object) : {}}
            previa={previa}
          />
        ))}
        {/* "Novo alimento" (30/11) como a última linha da lista, como o "+ Nova série" do treino: tracejado, na largura toda,
            com a altura de uma linha recolhida, texto e ícone neutros. Abre a busca na biblioteca; o item entra aberto. */}
        <Pressable accessibilityRole="button" accessibilityLabel={`Novo alimento${naOpcao}`} onPress={aoEscolherAlimento} testID="novo-alimento"
          style={(st) => [estilos.novo, { borderColor: cores.bordaCampo, backgroundColor: sobre(st) ? cores.superficie2 : 'transparent' }]}>
          <Plus size={18} color={cores.textoSuave} strokeWidth={2} />
          <Texto style={[estilos.forte, { color: cores.textoSuave }]}>Novo alimento</Texto>
        </Pressable>
      </View>
      <LinhaDeAcoes>
        <Botao rotulo="Item manual" rotuloAcessivel={`Item manual${naOpcao}`} tipo="secundario" Icone={PencilLine} aoTocar={() => aoMudarItens((lista) => [...lista, novoItem()])} />
      </LinhaDeAcoes>
      {/* Total separado dos itens por um fio suave. Na tabela, cada número embaixo da coluna dele; empilhado, o nome à
          esquerda e os números à direita (guia pág. 10). O leitor ouve uma frase só. Opção vazia não tem total (seria "0 kcal"). */}
      {itens.length === 0 ? null : <View role="group" aria-label={rotuloDoTotal} style={[estilos.total, { borderTopColor: cores.divisor }]}>
        <TotalParaLeitor rotulo={rotuloDoTotal} totais={totais} />
        {modo === 'tabela' ? <TotalNaTabela rotulo={rotuloDoTotal} totais={totais} larguras={larguras} /> : <>
          <Texto variante="rotulo" cor={cores.texto} aria-hidden>{rotuloDoTotal}</Texto>
          <View style={estilos.cresce} aria-hidden><ValoresDaDieta totais={totais} forte /></View>
        </>}
      </View>}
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

/**
 * O total da opção na tabela: o rótulo na coluna do nome e cada número embaixo da coluna dele, com o mesmo recuo do
 * cabeçalho. A fibra parcial leva "parcial" embaixo do número (como na comparação).
 */
function TotalNaTabela({ rotulo, totais, larguras }: { rotulo: string; totais: ValoresComFibra & TotaisComFibra; larguras: LargurasDasColunas }) {
  const { cores } = useTema();
  return (
    <View aria-hidden style={[estilos.linhaDaTabela, estilos.cabecalhoDosItens, estilos.cresce]}>
      {COLUNAS.map((c) => (
        <View key={c.chave} style={[estiloDaColuna(c, larguras), c.valor ? estilos.aDireita : null]}>
          {c.chave === 'nome' ? <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto> : null}
          {c.valor ? <Texto numerico cor={cores.texto} style={[estilos.textoADireita, estilos.numeroDoTotal]}>{valorNaTela(c.valor, totais[c.valor])}</Texto> : null}
          {c.valor === 'fibra' && fibraParcial(totais) ? <Texto variante="pequeno" style={estilos.textoADireita}>parcial</Texto> : null}
        </View>
      ))}
      <View style={{ width: FIM_DA_LINHA }} />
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
  numeroDoTotal: { fontFamily: fontes.monoSemi },
  forte: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21 },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5), borderTopWidth: 1, paddingTop: espaco(1) },
  novo: { width: '100%', minHeight: ALTURA_DA_LINHA, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.75), borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 12, paddingHorizontal: espaco(1.5) },
});
