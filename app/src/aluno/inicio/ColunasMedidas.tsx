import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View, type LayoutChangeEvent } from 'react-native';

import { colunasMedidas, numeroDeColunasMedidas, toposMedidos, type RegraDaPeca } from '../../dominio/colunasMedidas';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

/** `assentar`: quanto tempo as alturas ficam paradas para valer, e quantas conferências esperam um carregamento por dentro. */
const ASSENTAR_MS = 300;
const TENTATIVAS_DE_ASSENTAR = 13;
/** Carregamento em curso dentro da peça: o `Esqueleto` (`progressbar` sem valor), como na `ui/PilhasEquilibradas`. */
const CARREGANDO = '[role="progressbar"]:not([aria-valuenow])';

export interface PecaMedida extends RegraDaPeca {
  chave: string;
  /** Com `ateABase`, uma função: recebe `esticar` quando a peça, sozinha na coluna, cresce até a base da mais alta. */
  conteudo: ReactNode | ((esticar: boolean) => ReactNode);
}

/**
 * Colunas empilhadas do Início e da Dieta do aluno no computador (27/11): a coluna de cada peça sai da altura MEDIDA de
 * todas (`dominio/colunasMedidas`), para as colunas terminarem perto uma da outra, sem esticar cartão com vazio por dentro;
 * o vão entre as peças é sempre `vao` (a diferença que sobra fica no fim da coluna). As peças
 * ficam no DOM na ordem dada, só posicionadas por cima (`position: absolute`), então o Tab e o leitor de tela seguem a
 * ordem lógica; mudar de coluna não remonta a peça (a chave não muda). Invisível até medir a própria largura e todas as
 * peças na largura da célula. Com 1 coluna, uma pilha comum.
 *
 * `congelar` (a ficha e a Conta; 15/12): a distribuição é escolhida uma vez por largura e conjunto de peças com altura; abrir
 * um "Ver mais" ou trocar o tamanho do texto só empurra as de baixo, sem trocar cartão de coluna. Sem ele (o Início: o número
 * de colunas, `colunasMinimas`, sai das alturas com os dados, que chegam em vários tempos), refaz a cada medida; mudar de
 * coluna não remonta a peça (posição absoluta), então não entra em laço. Tela nova usa `congelar`.
 * `colunasMinimas` (o Início): com as peças medidas, usa menos colunas quando as de `colunas` não fecham em `limite` px
 * (`numeroDeColunasMedidas`; poucos blocos). A escolha vale para a largura e o conjunto de peças com altura: medir de novo
 * na largura nova não a desfaz (sem pingue-pongue entre três e duas).
 * `assentar` (com `congelar`; a ficha do aluno, 15/12): só congela depois de as alturas ficarem `ASSENTAR_MS` sem mudar e, na
 * web, sem carregamento por dentro (o `Esqueleto`); antes disso a distribuição acompanha as medidas (os cartões trazem os
 * dados depois). Assim a escolha sai das alturas com os dados, e um "Ver mais" aberto depois não troca cartão de coluna.
 * `ateABase` (a ficha do aluno, 15/12): só o cartão sozinho numa coluna estica até a base da mais alta (recebe `esticar`);
 * com dois ou mais, o vão entre eles é sempre `vao` e a diferença fica no fim da coluna (nunca espalhada entre os cartões).
 * Esticada, a peça continua valendo a altura natural na conta (a medida maior que a esticada é conteúdo que cresceu).
 * shortcut: encolher o conteúdo de uma peça esticada não entra na conta (a altura natural fica a última conhecida); medir o conteúdo por dentro se isso pesar.
 * Variante da `ui/Alvenaria` (sugestão para o design system: juntar as duas numa peça); a Conta do aluno também usa esta.
 */
export function ColunasMedidas({ colunas: regra, colunasMinimas, limite = 80, vao, vaoEntreColunas = vao, congelar = false, assentar = false, ateABase = false, idDasPecas, pecas }: {
  colunas: (largura: number) => number;
  colunasMinimas?: number;
  limite?: number;
  vao: number;
  vaoEntreColunas?: number;
  congelar?: boolean;
  assentar?: boolean;
  ateABase?: boolean;
  /** Prefixo do testID de cada peça (`<prefixo>-<chave>`), para o e2e medir as colunas. */
  idDasPecas?: string;
  pecas: readonly PecaMedida[];
}) {
  const { largura, aoMedir } = useFaixaDeLargura();
  const [medidas, setMedidas] = useState<Readonly<Record<string, { largura: number; altura: number }>>>({});
  const [fixa, setFixa] = useState<{ assinatura: string; coluna: number[] } | null>(null);
  const [escolha, setEscolha] = useState<{ assinatura: string; colunas: number } | null>(null);
  const maxima = Math.max(1, Math.min(largura > 0 ? regra(largura) : 1, pecas.length));
  const comAltura = pecas.filter((p) => (medidas[p.chave]?.altura ?? 1) > 0).map((p) => p.chave).join(',');
  const assinaturaDaEscolha = `${Math.round(largura)}|${comAltura}`;
  const colunas = colunasMinimas !== undefined && escolha?.assinatura === assinaturaDaEscolha ? escolha.colunas : maxima;
  const emColunas = colunas > 1;
  // O `- 1` é o da `Grade`: na web o onLayout arredonda a largura e a última coluna passaria meio pixel da borda.
  const celula = (largura - 1 - vaoEntreColunas * (colunas - 1)) / colunas;
  // Só vale a altura medida na largura atual da célula (a de antes de redimensionar distribuiria errado).
  const alturas = pecas.map((p) => {
    const m = medidas[p.chave];
    return m && Math.abs(m.largura - celula) < 1 ? m.altura : undefined;
  });
  const completas = alturas.every((a) => a !== undefined);
  const lidas = alturas.map((a) => a ?? 0);
  const assinatura = `${colunas}|${Math.round(celula)}|${pecas.filter((_, i) => lidas[i] > 0).map((p) => p.chave).join(',')}`;
  const calculada = emColunas && completas ? colunasMedidas(lidas, colunas, vao, pecas) : pecas.map((p, i) => Math.min(colunas - 1, p.coluna ?? i % colunas));
  // `assentar`: as alturas desta rodada só valem para congelar depois de assentarem (efeito com relógio, abaixo).
  const chaveDasAlturas = `${assinatura}|${lidas.map((a) => Math.round(a)).join(',')}`;
  const [assentada, setAssentada] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const raiz = useRef<View>(null);
  useEffect(() => {
    if (!assentar || !congelar || !emColunas || !completas) return;
    const relogio = setTimeout(() => {
      const no = Platform.OS === 'web' ? (raiz.current as unknown as HTMLElement | null) : null;
      // Ainda carregando por dentro: confere de novo, até `TENTATIVAS_DE_ASSENTAR` vezes; depois vale o que houver.
      if (no?.querySelector(CARREGANDO) && tentativa < TENTATIVAS_DE_ASSENTAR) setTentativa((t) => t + 1);
      else setAssentada(chaveDasAlturas);
    }, ASSENTAR_MS);
    return () => clearTimeout(relogio);
  }, [assentar, congelar, emColunas, completas, chaveDasAlturas, tentativa]);
  // Ajuste de estado na renderização (não efeito): escolhe o número de colunas uma vez por largura e conjunto de peças.
  // Com `assentar`, o número de colunas também espera as alturas com os dados (senão sairia das do `Esqueleto`).
  if (colunasMinimas !== undefined && completas && escolha?.assinatura !== assinaturaDaEscolha && (!assentar || !emColunas || assentada === chaveDasAlturas)) {
    setEscolha({ assinatura: assinaturaDaEscolha, colunas: emColunas ? numeroDeColunasMedidas(lidas, maxima, colunasMinimas, vao, pecas, limite) : colunas });
  }
  // Idem: guarda a primeira distribuição completa (e assentada, com `assentar`) desta largura e destas peças.
  if (congelar && emColunas && completas && fixa?.assinatura !== assinatura && (!assentar || assentada === chaveDasAlturas)) setFixa({ assinatura, coluna: calculada });
  const coluna = congelar && fixa?.assinatura === assinatura ? fixa.coluna : calculada;
  const { topos: toposDaPilha, altura } = toposMedidos(coluna, lidas, colunas, vao);
  // `ateABase`: a coluna mais curta com UM cartão só estica até a base da mais alta, com o conteúdo no topo (decisão do
  // Gustavo, 15/12). Com dois ou mais, os topos ficam os da pilha, com o vão de sempre: a diferença fica no fim da coluna
  // (15/12, pedido do Gustavo: nunca espalhar a sobra entre os cartões).
  const topos = toposDaPilha;
  const extras = pecas.map(() => 0);
  // Com `assentar`, só depois de congelar (alturas paradas e sem `Esqueleto`): esticada antes de os dados chegarem, a peça
  // guardaria a altura do carregamento como natural.
  if (ateABase && emColunas && completas && (!assentar || fixa?.assinatura === assinatura)) {
    for (let c = 0; c < colunas; c++) {
      const daColuna = pecas.map((_, i) => i).filter((i) => coluna[i] === c && lidas[i] > 0);
      if (daColuna.length === 1) extras[daColuna[0]] = Math.max(0, altura - topos[daColuna[0]] - lidas[daColuna[0]]);
    }
  }
  const esticadas: Record<string, number> = Object.fromEntries(pecas.map((p, i) => [p.chave, extras[i] > 0.5 ? lidas[i] + extras[i] : 0]));
  const medir = (chave: string) => (evento: LayoutChangeEvent) => {
    const { width } = evento.nativeEvent.layout;
    let { height } = evento.nativeEvent.layout;
    // Esticada: a medida igual à esticada não diz a altura natural (fica a conhecida); maior, é o conteúdo que cresceu.
    const esticada = esticadas[chave];
    if (esticada && height <= esticada + 1) height = medidas[chave]?.altura ?? height;
    setMedidas((atual) => (atual[chave]?.largura === width && atual[chave]?.altura === height ? atual : { ...atual, [chave]: { largura: width, altura: height } }));
  };
  return (
    <View ref={raiz} onLayout={aoMedir} style={emColunas ? { height: altura, opacity: completas ? 1 : 0 } : { gap: vao, opacity: largura > 0 ? 1 : 0 }}
      {...(ateABase ? ({ dataSet: { colunasLivres: 'sim' } } as object) : {})}>
      {pecas.map((p, i) => (
        <View key={p.chave} onLayout={medir(p.chave)} testID={idDasPecas ? `${idDasPecas}-${p.chave}` : undefined}
          style={emColunas ? { position: 'absolute', width: celula, left: coluna[i] * (celula + vaoEntreColunas), top: topos[i], minHeight: extras[i] > 0.5 ? lidas[i] + extras[i] : undefined } : undefined}>
          {typeof p.conteudo === 'function' ? p.conteudo(extras[i] > 0.5) : p.conteudo}
        </View>
      ))}
    </View>
  );
}
