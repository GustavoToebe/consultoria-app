import { forwardRef, Fragment } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, Image as SvgImagem, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import {
  corDaBolinha,
  coresDoFundo,
  corLegivel,
  dimensoesDoCartao,
  larguraDoTexto,
  ROTULO_DA_PROPORCAO,
  ROTULO_DO_FUNDO,
  textoDoExercicio,
  textoQueCabe,
  type ExercicioDaLista,
  type FundoDoCartao,
  type NumeroDoCartao,
  type Proporcao,
} from '../dominio/cartaoDoTreino';
import { iniciais } from '../dominio/fotoDePerfil';
import { LAYOUTS_DO_CARTAO, listaDoCartao, MAXIMO_NA_LISTA, type DiaDaSemanaNoCartao, type LayoutDoCartao, type ListaDoCartao } from '../dominio/layoutsDoCartao';
import { contraste } from '../tema/tokens';
import { coluna, LARGURA, linha, MARGEM, texto, UTIL, type Bloco, type Escrita } from './cartao/blocosDoCartao';

/** `id` do elemento que envolve o cartão: na web a imagem sai do `<svg>` dentro dele. */
export const ID_DO_CARTAO = 'cartao-do-treino';

export interface DadosDoCartao {
  nomeDaConsultoria: string;
  corPrimaria: string | null;
  /** Data URI da logo (reduzida); nulo (sem logo, carregando ou falhou) = as iniciais da consultoria. */
  logo: string | null;
  /** Data URI da foto (a do treino ou a escolhida na tela), para o fundo "Com foto". */
  foto: string | null;
  titulo: string;
  /** "Segunda · Costas · 21/12". */
  linhaDoTreino: string;
  /** "Costas · 21/12 · 52 min". */
  resumo: string;
  /** "Costas · 21/12 · 52 min · 8.240 kg". */
  resumoComVolume: string;
  /** Só os números que existem (`numerosDoCartao`): sem "—" nem "0". */
  numeros: NumeroDoCartao[];
  exercicios: ExercicioDaLista[];
  melhores: { nome: string; recorde: boolean; serie: string; aMais: string | null }[];
  dias: DiaDaSemanaNoCartao[];
  /** "2 semanas seguidas"; sem sequência, nulo. */
  sequencia: string | null;
  /** O símbolo e "Overtraining" no rodapé (D8). */
  via: boolean;
}

const VERMELHO = '#E11D2A';
const DOURADO = '#F2C94C';
const SEQUENCIA = '#FF6B73';
/** A consultoria começa aqui, nos dois formatos (como na referência). */
const TOPO = MARGEM;
/** Vão mínimo entre a lista e o bloco de baixo. */
const RESPIRO = 16;

/**
 * O escurecimento sobre a foto, da referência: só em cima e embaixo. `topo` são as paradas em unidades do desenho; embaixo
 * o preto começa `folga` acima do primeiro texto e chega a `base` na borda, então o Feed fica igual ao Stories.
 */
const ESCURECIMENTO: Record<LayoutDoCartao, { topo: [number, number][]; folga: number; base: number; sombra: number }> = {
  classico: { topo: [[0, 0.55], [141, 0]], folga: 138, base: 0.88, sombra: 0.6 },
  // As duas últimas paradas da lista acompanham o fim dela (`desenhar`).
  lista: { topo: [[0, 0.72]], folga: 59, base: 0.78, sombra: 0.6 },
  melhores: { topo: [[0, 0.45], [96, 0]], folga: 74, base: 0.8, sombra: 0.65 },
  semana: { topo: [[0, 0.45], [96, 0]], folga: 66, base: 0.8, sombra: 0.65 },
};

const TROFEU = 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4';
const RAIO_DA_SEQUENCIA = 'M13 2 4 14h7l-1 8 9-12h-7l1-8z';

/** Ícone de traço da referência (desenhado em 24 × 24). */
const icone = (d: string, x: number, lado: number, cor: string, traco: number): Bloco => ({
  altura: lado,
  desenhar: (y) => (
    <G transform={`translate(${x} ${y}) scale(${lado / 24})`}>
      <Path d={d} fill="none" stroke={cor} strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
    </G>
  ),
});

/** Os tipos de um exercício em linhas: quebra só ENTRE tipos (nunca entre a bolinha e o rótulo). */
function emLinhas<T extends { texto: string }>(tipos: readonly T[]): (T & { x: number })[][] {
  const linhas: (T & { x: number })[][] = [[]];
  let x = MARGEM;
  for (const tipo of tipos) {
    const largura = 12 + larguraDoTexto(tipo.texto, 11);
    if (linhas[linhas.length - 1]!.length && x + largura > MARGEM + UTIL) {
      linhas.push([]);
      x = MARGEM;
    }
    linhas[linhas.length - 1]!.push({ ...tipo, x });
    x += largura + 10;
  }
  return linhas;
}

interface Desenho {
  partes: { y: number; bloco: Bloco }[];
  /** Paradas do degradê de cima. */
  topo: [number, number][];
  /** Onde começa o texto de baixo. */
  inicioDosTextos: number;
  /** Quantos exercícios a lista mostra. */
  exercicios: number;
}

function desenhar(d: DadosDoCartao, layout: LayoutDoCartao, fundo: FundoDoCartao, altura: number): Desenho {
  const naFoto = fundo === 'foto';
  const c = coresDoFundo(fundo, d.corPrimaria);
  const { sombra, topo } = ESCURECIMENTO[layout];
  type Estilo = Omit<Escrita, 'cor' | 'sombra'> & { cor?: string };
  const t = (conteudo: string, e: Estilo) => texto(conteudo, { cor: c.texto, sombra: naFoto ? sombra : 0, ...e });
  /** Texto de apoio: branco com a opacidade da referência sobre a foto, a cor suave do fundo sem ela. */
  const apoio = (opacidade: number) => (naFoto ? { opacidade } : { cor: c.suave });
  const viva = (cor: string) => corLegivel(cor, c.fundo, 4.5);
  /** Texto inteiro em até `maximo` linhas (a fonte diminui se preciso). */
  const cabendo = (conteudo: string, largura: number, e: Estilo, maximo = 1) => {
    const r = textoQueCabe(conteudo, largura, e.tamanho, e.peso ?? 400, maximo);
    return coluna(0, r.linhas.map((l) => t(l, { ...e, tamanho: r.fonte })));
  };

  const grande = layout === 'classico';
  const lado = grande ? 36 : 32;
  const corDasIniciais = corLegivel(coresDoFundo('marca', d.corPrimaria).fundo, '#FFFFFF', 4.5);
  const consultoria = linha([
    { altura: lado, desenhar: (y) => <Rect x={MARGEM} y={y} width={lado} height={lado} rx={grande ? 9 : 8} fill="#FFFFFF" stroke={fundo === 'claro' ? '#DADCE0' : 'none'} strokeWidth={1} /> },
    d.logo
      ? { altura: lado - 6, desenhar: (y) => <SvgImagem x={MARGEM + 3} y={y} width={lado - 6} height={lado - 6} href={d.logo!} preserveAspectRatio="xMidYMid meet" /> }
      : texto(iniciais(d.nomeDaConsultoria), { tamanho: grande ? 12 : 11, peso: 800, cor: corDasIniciais, x: MARGEM + lado / 2, ancora: 'middle' }),
    cabendo(d.nomeDaConsultoria.toLocaleUpperCase('pt-BR'), (UTIL - lado - 10) * 0.95, { tamanho: grande ? 14 : 13, peso: 700, x: MARGEM + lado + 10, entreLetras: grande ? 0.02 : 0.04 }),
  ]);

  const vermelho = contraste(VERMELHO, c.fundo) >= 3 ? VERMELHO : c.texto;
  const rodape = d.via ? linha([
    t('Overtraining', { tamanho: 11, peso: 600, entreLetras: 0.04, x: LARGURA - MARGEM, ancora: 'end' }),
    // 72 é a largura do nome na referência.
    { altura: 12, desenhar: (y) => [0, 4.5, 9].map((dy) => <Rect key={dy} x={LARGURA - MARGEM - 72 - 20} y={y + dy} width={14} height={3} rx={1} fill={vermelho} />) },
  ]) : null;

  const tituloCheio = (tamanho: number, tamanhoDaLinha: number, opacidade: number) => coluna(4, [
    d.titulo === 'Treino concluído' ? null : t('Treino concluído', { tamanho: 13, ...apoio(opacidade) }),
    cabendo(d.titulo, UTIL, { tamanho, peso: 800, linha: 1 }, 2),
    cabendo(d.linhaDoTreino, UTIL, { tamanho: tamanhoDaLinha, ...apoio(opacidade) }),
  ]);
  const n = d.numeros.length;
  const larguraDoNumero = (UTIL - 12 * (n - 1)) / Math.max(1, n);
  /** Um número só fica maior (D3, 21/12). */
  const fonteDoNumero = n === 1 ? 32 : 20;
  const numeros = (rotulo: number) => (n ? linha(d.numeros.map((x, i) => {
    const onde = { x: MARGEM + i * (larguraDoNumero + 12) };
    return coluna(2, [
      linha([cabendo(x.valor, larguraDoNumero, { ...onde, tamanho: fonteDoNumero, peso: 800 })], fonteDoNumero * 1.21),
      t(x.rotulo, { ...onde, tamanho: rotulo, ...apoio(0.8) }),
    ]);
  })) : null);
  const tituloCurto = coluna(4, [cabendo(d.titulo, UTIL, { tamanho: 30, peso: 800, linha: 1 }, 2), cabendo(d.resumoComVolume, UTIL, { tamanho: 12, ...apoio(0.9) })]);

  /** A consultoria em cima; `meio` e `pe` juntos embaixo sobre a foto; sem foto, `meio` no centro do espaço que sobra. */
  const compor = (meio: Bloco, pe: (Bloco | null)[], vao: number): Desenho => {
    const embaixo = coluna(vao, naFoto ? [meio, ...pe] : pe);
    const yDeBaixo = altura - MARGEM - embaixo.altura;
    const centro = TOPO + lado + (yDeBaixo - TOPO - lado - meio.altura) / 2;
    return {
      partes: [{ y: TOPO, bloco: consultoria }, ...(naFoto ? [] : [{ y: centro, bloco: meio }]), { y: yDeBaixo, bloco: embaixo }],
      topo, inicioDosTextos: yDeBaixo, exercicios: 0,
    };
  };

  if (layout === 'classico') return compor(tituloCheio(44, 14, 0.85), [numeros(12), rodape], 16);

  if (layout === 'lista') {
    const inicio = TOPO + lado + 18;
    const cheio = coluna(14, [tituloCheio(40, 13, 0.8), numeros(11), rodape]);
    const curto = coluna(14, [tituloCurto, rodape]);
    const livre = (pe: Bloco) => altura - MARGEM - pe.altura - RESPIRO - inicio;
    const tiposDoExercicio = (tipos: ListaDoCartao['exercicios'][number]['tipos']) => coluna(4, emLinhas(tipos).map((l) => linha(l.flatMap((tipo) => [
      { altura: 7, desenhar: (y: number) => <Circle cx={tipo.x + 3.5} cy={y + 3.5} r={3.5} fill={corDaBolinha(tipo.cor, c)} /> },
      t(tipo.texto, { tamanho: 11, x: tipo.x + 12, ...apoio(0.85) }),
    ]))));
    const daLista = (maximo: number) => {
      const l = listaDoCartao(d.exercicios, maximo);
      return coluna(9, [
        ...l.exercicios.map((e) => coluna(5, [cabendo(e.nome, UTIL, { tamanho: 13, peso: 700, linha: 1.25 }, 2), tiposDoExercicio(e.tipos)])),
        l.mais ? t(l.mais, { tamanho: 11, ...apoio(0.85) }) : null,
      ]);
    };
    // Até 6 exercícios com o bloco de baixo inteiro; não coube, ele encolhe para o título e o resumo; ainda não coube
    // (nomes longos ou muitos tipos), menos exercícios e "+ N exercícios".
    let mostrados = Math.min(MAXIMO_NA_LISTA, d.exercicios.length);
    const pe = daLista(mostrados).altura <= livre(cheio) ? cheio : curto;
    while (mostrados > 1 && daLista(mostrados).altura > livre(pe)) mostrados--;
    const lista = daLista(mostrados);
    const fim = inicio + lista.altura;
    const yDoPe = altura - MARGEM - pe.altura;
    return {
      partes: [
        { y: TOPO, bloco: consultoria },
        { y: naFoto ? inicio : inicio + Math.max(0, (livre(pe) - lista.altura) / 2), bloco: lista },
        { y: yDoPe, bloco: pe },
      ],
      topo: [...topo, [fim - 34, 0.5], [fim + 81, 0]], inicioDosTextos: yDoPe, exercicios: mostrados,
    };
  }

  if (layout === 'melhores') {
    const cabeAoLado = larguraDoTexto(d.titulo, 28, 800) + 10 + larguraDoTexto(d.resumo, 12) <= UTIL;
    const titulo = cabendo(d.titulo, UTIL, { tamanho: 28, peso: 800, linha: 1 }, 2);
    const cabecalho: Bloco = cabeAoLado
      ? {
        altura: 28,
        // O resumo na mesma linha de base do título.
        desenhar: (y) => <>{titulo.desenhar(y)}{t(d.resumo, { tamanho: 12, x: LARGURA - MARGEM, ancora: 'end', linha: 1, ...apoio(0.9) }).desenhar(y + 16 * 0.864)}</>,
      }
      : coluna(4, [titulo, cabendo(d.resumo, UTIL, { tamanho: 12, ...apoio(0.9) })]);
    const linhas = d.melhores.map((m): Bloco => {
      const doAMais = m.aMais ? larguraDoTexto(m.aMais, 11, 700) + 4 : 0;
      const recuo = m.recorde ? 19 : 0;
      const larguraDoNome = UTIL - 12 - recuo - doAMais - larguraDoTexto(m.serie, 15, 800);
      const conteudo = linha([
        cabendo(m.nome, larguraDoNome, { tamanho: 13, peso: m.recorde ? 700 : 600, x: MARGEM + recuo, ...(m.recorde ? { cor: viva(DOURADO) } : null) }, 2),
        t(m.serie, { tamanho: 15, peso: 800, x: LARGURA - MARGEM - doAMais, ancora: 'end' }),
        ...(m.aMais ? [t(m.aMais, { tamanho: 11, peso: 700, cor: viva(DOURADO), x: LARGURA - MARGEM, ancora: 'end' })] : []),
        ...(m.recorde ? [icone(TROFEU, MARGEM, 13, viva(DOURADO), 2)] : []),
      ]);
      return {
        altura: conteudo.altura + 17,
        desenhar: (y) => (
          <>
            <Rect x={MARGEM} y={y} width={UTIL} height={1} fill={c.texto} fillOpacity={0.22} />
            {conteudo.desenhar(y + 9)}
          </>
        ),
      };
    });
    return compor(coluna(12, [cabecalho, coluna(0, linhas)]), [rodape], 12);
  }

  const passo = (UTIL - 36) / 7 + 6;
  const dias = d.dias.map((dia, i) => {
    const x = MARGEM + i * passo + (passo - 6) / 2;
    const numero = dia.treinou ? { peso: 800 as const, cor: vermelho === VERMELHO ? '#FFFFFF' : c.fundo } : { peso: 600 as const, ...apoio(0.6) };
    return coluna(6, [
      t(dia.hoje ? 'Hoje' : dia.letra, { tamanho: 11, x, ancora: 'middle', ...(dia.hoje ? { peso: 800 } : { peso: 600, ...apoio(dia.treinou ? 0.75 : 0.5) }) }),
      linha([
        ...(dia.hoje ? [disco(x, 21, c.texto), disco(x, 19, naFoto ? '#0A0A0A' : c.fundo)] : []),
        dia.treinou
          ? disco(x, 16, vermelho)
          : { altura: 32, desenhar: (y: number) => <Circle cx={x} cy={y + 16} r={15.5} fill="none" stroke={c.texto} strokeOpacity={0.2} strokeWidth={1} /> },
        t(String(dia.numero), { tamanho: 13, x, ancora: 'middle', ...numero }),
      ]),
    ]);
  });
  const semana = coluna(10, [
    linha([
      t('ÚLTIMOS 7 DIAS', { tamanho: 11, peso: 700, entreLetras: 0.2, ...apoio(0.75) }),
      ...(d.sequencia ? [
        t(d.sequencia, { tamanho: 12, peso: 700, cor: viva(SEQUENCIA), x: LARGURA - MARGEM, ancora: 'end' }),
        // Sem a folga da estimativa (7%), o raio fica junto do texto.
        icone(RAIO_DA_SEQUENCIA, LARGURA - MARGEM - larguraDoTexto(d.sequencia, 12, 700) * 0.93 - 17, 12, viva(SEQUENCIA), 2.2),
      ] : []),
    ]),
    linha(dias),
  ]);
  return compor(coluna(14, [tituloCurto, semana]), [rodape], 14);
}

/** Ocupa sempre os 32 do dia: o anel de hoje passa para fora, como a sombra da referência. */
const disco = (x: number, r: number, cor: string): Bloco => ({ altura: 32, desenhar: (y) => <Circle cx={x} cy={y + 16} r={r} fill={cor} /> });

/** Altura do desenho (360 de largura) na proporção escolhida: 640 no Stories, 450 no Feed. */
const alturaDoDesenho = (proporcao: Proporcao) => {
  const { largura, altura } = dimensoesDoCartao(proporcao);
  return (LARGURA * altura) / largura;
};

/** Onde os textos de baixo começam, de 0 a 1 da altura: o "Ajustar foto" mostra o lugar deles. */
export const inicioDosTextosNaFoto = (dados: DadosDoCartao, layout: LayoutDoCartao, proporcao: Proporcao): number =>
  desenhar(dados, layout, 'foto', alturaDoDesenho(proporcao)).inicioDosTextos / alturaDoDesenho(proporcao);

/**
 * O que o leitor de tela ouve do cartão: layout, fundo, proporção e o que a imagem mostra. Na lista, os exercícios que
 * aparecem, com as séries feitas por tipo ("Cadeira flexora: 1 Aquecimento, 2 FS, 3 WS"), e "e mais N exercícios".
 */
export function rotuloDoCartao(dados: DadosDoCartao, layout: LayoutDoCartao, fundo: FundoDoCartao, proporcao: Proporcao): string {
  const partes = [`${dados.titulo}, ${dados.linhaDoTreino}`];
  const numeros = dados.numeros.filter((n) => layout === 'classico' || layout === 'lista' || n.rotulo === 'Duração' || (layout === 'semana' && n.rotulo === 'Volume'));
  if (numeros.length) partes.push(numeros.map((n) => n.falado).join(', '));
  if (layout === 'lista') {
    const { exercicios } = desenhar(dados, layout, fundo, alturaDoDesenho(proporcao));
    const lista = dados.exercicios.slice(0, exercicios).map(textoDoExercicio);
    const sobram = dados.exercicios.length - exercicios;
    if (sobram) lista.push(`e mais ${sobram} ${sobram === 1 ? 'exercício' : 'exercícios'}`);
    partes.push(`Exercícios: ${lista.join('; ')}`);
  }
  if (layout === 'melhores') partes.push(`Melhores séries: ${dados.melhores.map((m) => `${m.nome} ${m.serie}${m.recorde ? ' (recorde)' : ''}`).join('; ')}`);
  if (layout === 'semana') partes.push(`Treinos em ${dados.dias.filter((d) => d.treinou).length} dos últimos 7 dias${dados.sequencia ? `, ${dados.sequencia}` : ''}`);
  const nome = LAYOUTS_DO_CARTAO.find((l) => l.id === layout)!.rotulo;
  return `Cartão do treino, layout ${nome}, fundo ${ROTULO_DO_FUNDO[fundo]}, ${ROTULO_DA_PROPORCAO[proporcao]}: ${partes.join('. ')}. ${dados.nomeDaConsultoria}.`;
}

/**
 * O cartão do treino concluído em SVG, 9:16 ou 4:5, nos quatro layouts aprovados em 21/12: a logo e o nome da consultoria
 * em cima, o que o layout mostra embaixo e "Overtraining" no rodapé. O mesmo desenho é a prévia na tela (escalado) e a
 * imagem que sai: no celular por `toDataURL` do `Svg` (`ref`), na web pelo `<svg>` dentro de `ID_DO_CARTAO`. Sem peso
 * corporal, medidas, dieta nem o nome do aluno. Cores e fonte fixas: é uma imagem, não segue o tema.
 */
export const CartaoDoTreino = forwardRef<Svg, { dados: DadosDoCartao; layout: LayoutDoCartao; fundo: FundoDoCartao; proporcao: Proporcao; largura: number }>(
  function CartaoDoTreino({ dados, layout, fundo, proporcao, largura }, ref) {
    const H = alturaDoDesenho(proporcao);
    const { partes, topo, inicioDosTextos } = desenhar(dados, layout, fundo, H);
    const { folga, base } = ESCURECIMENTO[layout];
    const degrades: [string, [number, number][]][] = [['escuro-em-cima', topo], ['escuro-embaixo', [[inicioDosTextos - folga, 0], [H, base]]]];
    return (
      <View nativeID={ID_DO_CARTAO} accessible accessibilityRole="image" accessibilityLabel={rotuloDoCartao(dados, layout, fundo, proporcao)}>
        <Svg ref={ref} width={largura} height={(largura * H) / LARGURA} viewBox={`0 0 ${LARGURA} ${H}`}>
          <Rect x={0} y={0} width={LARGURA} height={H} fill={coresDoFundo(fundo, dados.corPrimaria).fundo} />
          {fundo === 'foto' && dados.foto ? (
            <>
              <Defs>
                {degrades.map(([id, paradas]) => (
                  <LinearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
                    {paradas.map(([y, opacidade]) => <Stop key={y} offset={Math.max(0, y / H)} stopColor="#000000" stopOpacity={opacidade} />)}
                  </LinearGradient>
                ))}
              </Defs>
              <SvgImagem x={0} y={0} width={LARGURA} height={H} href={dados.foto} preserveAspectRatio="xMidYMid slice" />
              {degrades.map(([id]) => <Rect key={id} x={0} y={0} width={LARGURA} height={H} fill={`url(#${id})`} />)}
            </>
          ) : null}
          {partes.map(({ y, bloco }, i) => <Fragment key={i}>{bloco.desenhar(y)}</Fragment>)}
        </Svg>
      </View>
    );
  },
);
