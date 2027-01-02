import { forwardRef } from 'react';
import { Circle, Rect, type Svg } from 'react-native-svg';

import {
  corDaBolinha,
  coresDoFundo,
  corLegivel,
  larguraDoTexto,
  ROTULO_DA_PROPORCAO,
  ROTULO_DO_FUNDO,
  textoDoExercicio,
  type ExercicioDaLista,
  type FundoDoCartao,
  type NumeroDoCartao,
  type Proporcao,
} from '../dominio/cartaoDoTreino';
import { conteudoFalado, type ConteudoDoCartao } from '../dominio/conteudoDoCartao';
import { NOME_DA_RARIDADE } from '../dominio/gamificacao';
import { LAYOUTS_DO_CARTAO, listaDoCartao, MAXIMO_NA_LISTA, type DiaDaSemanaNoCartao, type LayoutDoCartao, type ListaDoCartao } from '../dominio/layoutsDoCartao';
import { contraste } from '../tema/tokens';
import {
  alturaDoDesenho, coluna, compor, consultoriaNoCartao, escritor, icone, LARGURA, linha, MARGEM, rodapeOvertraining, UTIL, VERMELHO, type Bloco, type Parada, type Parte,
} from './cartao/blocosDoCartao';
import { EmblemaNoSvg } from './cartao/estilos/EmblemaNoSvg';
import { Destaque } from './cartao/estilos/meio';
import { SvgDoCartao } from './cartao/SvgDoCartao';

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
  /** O que Conquistas e Elo escrevem; sem ele, os dois saem como o clássico. */
  conteudo?: ConteudoDoCartao | null;
}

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
const ESCURECIMENTO: Record<LayoutDoCartao, { topo: Parada[]; folga: number; base: number; sombra: number }> = {
  classico: { topo: [[0, 0.55], [141, 0]], folga: 138, base: 0.88, sombra: 0.6 },
  // As duas últimas paradas da lista acompanham o fim dela (`desenhar`).
  lista: { topo: [[0, 0.72]], folga: 59, base: 0.78, sombra: 0.6 },
  melhores: { topo: [[0, 0.45], [96, 0]], folga: 74, base: 0.8, sombra: 0.65 },
  semana: { topo: [[0, 0.45], [96, 0]], folga: 66, base: 0.8, sombra: 0.65 },
  conquistas: { topo: [[0, 0.55], [141, 0]], folga: 138, base: 0.88, sombra: 0.6 },
  elo: { topo: [[0, 0.55], [141, 0]], folga: 138, base: 0.88, sombra: 0.6 },
};

const TROFEU = 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4';
const RAIO_DA_SEQUENCIA = 'M13 2 4 14h7l-1 8 9-12h-7l1-8z';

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
  partes: Parte[];
  /** Paradas do degradê de cima. */
  topo: Parada[];
  /** Onde começa o texto de baixo. */
  inicioDosTextos: number;
  /** Quantos exercícios a lista mostra. */
  exercicios: number;
}

function desenhar(d: DadosDoCartao, layout: LayoutDoCartao, fundo: FundoDoCartao, altura: number): Desenho {
  const naFoto = fundo === 'foto';
  const c = coresDoFundo(fundo, d.corPrimaria);
  const { sombra, topo } = ESCURECIMENTO[layout];
  const { base, t, apoio, cabendo, numeros: emColunas } = escritor(c, naFoto, sombra);
  const viva = (cor: string) => corLegivel(cor, c.fundo, 4.5);
  /** No transparente, o traço que separa as formas (bolinha, fio, dia) da foto de quem baixou, como o do texto. */
  const contornoDaForma = c.contorno ? { stroke: c.contorno, strokeWidth: 1.5 } : null;

  const grande = layout === 'classico';
  const lado = grande ? 36 : 32;
  const consultoria = consultoriaNoCartao({ nome: d.nomeDaConsultoria, logo: d.logo, corPrimaria: d.corPrimaria, borda: fundo === 'claro', grande, ...base });

  const vermelho = contraste(VERMELHO, c.fundo) >= 3 ? VERMELHO : c.texto;
  const rodape = d.via ? rodapeOvertraining({ ...base, corDoSimbolo: vermelho }) : null;

  const tituloCheio = (tamanho: number, tamanhoDaLinha: number, opacidade: number) => coluna(4, [
    d.titulo === 'Treino concluído' ? null : t('Treino concluído', { tamanho: 13, ...apoio(opacidade) }),
    cabendo(d.titulo, UTIL, { tamanho, peso: 800, linha: 1 }, 2),
    cabendo(d.linhaDoTreino, UTIL, { tamanho: tamanhoDaLinha, ...apoio(opacidade) }),
  ]);
  const numeros = (rotulo: number) => emColunas(d.numeros, rotulo);
  const tituloCurto = coluna(4, [cabendo(d.titulo, UTIL, { tamanho: 30, peso: 800, linha: 1 }, 2), cabendo(d.resumoComVolume, UTIL, { tamanho: 12, ...apoio(0.9) })]);

  const montar = (meio: Bloco, pe: (Bloco | null)[], vao: number): Desenho => ({ ...compor({ consultoria, meio, pe, vao, altura, naFoto }), topo, exercicios: 0 });

  if ((layout === 'conquistas' || layout === 'elo') && d.conteudo) {
    const { titulo, descricao, meio, rodape: linhaDeBaixo } = d.conteudo;
    const alto = altura > 500;
    const mostrados = meio?.tipo === 'emblemas' ? meio.emblemas : [];
    const mais = meio?.tipo === 'emblemas' ? meio.mais : null;
    // Na foto, os emblemas (ou o elo) ficam ao lado do texto, embaixo: no meio, cobririam o rosto.
    const aoLado = naFoto && !!meio;
    const lado = aoLado ? (mostrados.length > 1 ? 44 : 88) : mostrados.length > 1 ? (alto ? 84 : 64) : alto ? 196 : 124;
    const daFigura = lado * Math.max(1, mostrados.length) + 6 * Math.max(0, mostrados.length - 1);
    const lugar = naFoto ? {} : { x: LARGURA / 2, ancora: 'middle' as const };
    const util = aoLado ? UTIL - daFigura - 12 : UTIL;
    let figura: Bloco | null = null;
    if (mostrados.length > 1 && aoLado) {
      figura = { altura: lado, desenhar: (y) => mostrados.map((e, i) => <EmblemaNoSvg key={e.tipo} face={e} x={LARGURA - MARGEM - daFigura + i * (lado + 6)} y={y} lado={lado} />) };
    } else if (mostrados.length > 1) {
      const passo = (UTIL - (mais ? 40 : 0)) / mostrados.length;
      const nomes = mostrados.map((e, i) => cabendo(e.titulo, passo - 8, { tamanho: 12, peso: 600, x: MARGEM + passo * (i + 0.5), ancora: 'middle' }, 2));
      figura = coluna(8, [
        linha([
          { altura: lado, desenhar: (y) => mostrados.map((e, i) => <EmblemaNoSvg key={e.tipo} face={e} x={MARGEM + passo * (i + 0.5) - lado / 2} y={y} lado={lado} />) },
          ...(mais ? [t(mais, { tamanho: 15, peso: 700, x: LARGURA - MARGEM, ancora: 'end' })] : []),
        ]),
        // Pelo topo: um nome de duas linhas não desce os vizinhos.
        { altura: Math.max(...nomes.map((n) => n.altura)), desenhar: (y) => nomes.map((n) => n.desenhar(y)) },
      ]);
    } else if (meio?.tipo === 'emblemas' || meio?.tipo === 'elo') {
      const cx = aoLado ? LARGURA - MARGEM - lado / 2 : LARGURA / 2;
      figura = { altura: lado, desenhar: (y) => <Destaque meio={meio} cx={cx} cy={y + lado / 2} lado={lado} folga={1} fundo={fundo === 'claro' ? 'CLARO' : 'ESCURO'} /> };
    }
    const etiqueta = layout === 'elo' ? 'ELO ATUAL' : mostrados.length === 1 ? `EMBLEMA · ${NOME_DA_RARIDADE[mostrados[0]!.raridade].toLocaleUpperCase('pt-BR')}` : null;
    const textos = coluna(6, [
      etiqueta ? t(etiqueta, { tamanho: 11, peso: 700, entreLetras: 0.2, ...lugar, ...apoio(0.85) }) : null,
      cabendo(titulo, util, { tamanho: 40, peso: 800, linha: 1.05, ...lugar }, mostrados.length > 1 ? 1 : 2),
      descricao ? cabendo(descricao, util, { tamanho: 14, linha: 1.35, ...lugar, ...apoio(0.9) }, 2) : null,
    ]);
    const nomesNaFoto = aoLado && mostrados.length > 1 ? cabendo([...mostrados.map((e) => e.titulo), ...(mais ? [mais] : [])].join(' · '), UTIL, { tamanho: 14, linha: 1.35, ...apoio(0.9) }, 2) : null;
    const centro = aoLado && figura ? coluna(8, [linha([textos, figura]), nomesNaFoto]) : coluna(22, [figura, textos]);
    return montar(centro, [cabendo(linhaDeBaixo, UTIL, { tamanho: 13, ...lugar, ...apoio(0.85) }), rodape], 16);
  }

  if (layout === 'classico' || layout === 'conquistas' || layout === 'elo') return montar(tituloCheio(44, 14, 0.85), [numeros(12), rodape], 16);

  if (layout === 'lista') {
    const inicio = TOPO + lado + 18;
    const cheio = coluna(14, [tituloCheio(40, 13, 0.8), numeros(11), rodape]);
    const curto = coluna(14, [tituloCurto, rodape]);
    const livre = (pe: Bloco) => altura - MARGEM - pe.altura - RESPIRO - inicio;
    const tiposDoExercicio = (tipos: ListaDoCartao['exercicios'][number]['tipos']) => coluna(4, emLinhas(tipos).map((l) => linha(l.flatMap((tipo) => [
      { altura: 7, desenhar: (y: number) => <Circle cx={tipo.x + 3.5} cy={y + 3.5} r={3.5} fill={corDaBolinha(tipo.cor, c)} {...contornoDaForma} /> },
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
        ...(m.recorde ? [icone(TROFEU, MARGEM, 13, viva(DOURADO), 2, c.contorno)] : []),
      ]);
      return {
        altura: conteudo.altura + 17,
        desenhar: (y) => (
          <>
            {/* O contorno vai por baixo: um traço no próprio fio de 1 cobriria o fio. */}
            {c.contorno ? <Rect x={MARGEM} y={y - 1} width={UTIL} height={3} fill={c.contorno} /> : null}
            <Rect x={MARGEM} y={y} width={UTIL} height={1} fill={c.texto} fillOpacity={c.contorno ? 1 : 0.22} />
            {conteudo.desenhar(y + 9)}
          </>
        ),
      };
    });
    return montar(coluna(12, [cabecalho, coluna(0, linhas)]), [rodape], 12);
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
          : {
            altura: 32,
            desenhar: (y: number) => (
              <>
                {c.contorno ? <Circle cx={x} cy={y + 16} r={15.5} fill="none" stroke={c.contorno} strokeWidth={3} /> : null}
                <Circle cx={x} cy={y + 16} r={15.5} fill="none" stroke={c.texto} strokeOpacity={c.contorno ? 1 : 0.2} strokeWidth={1} />
              </>
            ),
          },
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
        icone(RAIO_DA_SEQUENCIA, LARGURA - MARGEM - larguraDoTexto(d.sequencia, 12, 700) * 0.93 - 17, 12, viva(SEQUENCIA), 2.2, c.contorno),
      ] : []),
    ]),
    linha(dias),
  ]);
  return montar(coluna(14, [tituloCurto, semana]), [rodape], 14);
}

/** Ocupa sempre os 32 do dia: o anel de hoje passa para fora, como a sombra da referência. */
const disco = (x: number, r: number, cor: string): Bloco => ({ altura: 32, desenhar: (y) => <Circle cx={x} cy={y + 16} r={r} fill={cor} /> });

/** Onde os textos de baixo começam, de 0 a 1 da altura: o "Ajustar foto" mostra o lugar deles. */
export const inicioDosTextosNaFoto = (dados: DadosDoCartao, layout: LayoutDoCartao, proporcao: Proporcao): number =>
  desenhar(dados, layout, 'foto', alturaDoDesenho(proporcao)).inicioDosTextos / alturaDoDesenho(proporcao);

/**
 * O que o leitor de tela ouve do cartão: layout, fundo, proporção e o que a imagem mostra. Na lista, os exercícios que
 * aparecem, com as séries feitas por tipo ("Cadeira flexora: 1 Aquecimento, 2 FS, 3 WS"), e "e mais N exercícios".
 */
export function rotuloDoCartao(dados: DadosDoCartao, layout: LayoutDoCartao, fundo: FundoDoCartao, proporcao: Proporcao): string {
  const nome = LAYOUTS_DO_CARTAO.find((l) => l.id === layout)!.rotulo;
  const comeco = `Cartão do treino, layout ${nome}, fundo ${ROTULO_DO_FUNDO[fundo]}, ${ROTULO_DA_PROPORCAO[proporcao]}`;
  if ((layout === 'conquistas' || layout === 'elo') && dados.conteudo) return `${comeco}: ${conteudoFalado(dados.conteudo)}.`;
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
  return `${comeco}: ${partes.join('. ')}. ${dados.nomeDaConsultoria}.`;
}

/**
 * O cartão do treino concluído em SVG, 9:16 ou 4:5, nos quatro layouts aprovados em 21/12 e em Conquistas e Elo (31/12): a logo e o nome da consultoria
 * em cima, o que o layout mostra embaixo e "Overtraining" no rodapé. O mesmo desenho é a prévia na tela (escalado) e a
 * imagem que sai: no celular por `toDataURL` do `Svg` (`ref`), na web pelo `<svg>` dentro de `ID_DO_CARTAO`. Sem peso
 * corporal, medidas, dieta nem o nome do aluno. Cores e fonte fixas: é uma imagem, não segue o tema.
 */
export const CartaoDoTreino = forwardRef<Svg, { dados: DadosDoCartao; layout: LayoutDoCartao; fundo: FundoDoCartao; proporcao: Proporcao; largura: number }>(
  function CartaoDoTreino({ dados, layout, fundo, proporcao, largura }, ref) {
    const H = alturaDoDesenho(proporcao);
    const { partes, topo, inicioDosTextos } = desenhar(dados, layout, fundo, H);
    const { folga, base } = ESCURECIMENTO[layout];
    return (
      <SvgDoCartao ref={ref} id={ID_DO_CARTAO} rotulo={rotuloDoCartao(dados, layout, fundo, proporcao)} fundo={fundo} corPrimaria={dados.corPrimaria} foto={dados.foto}
        largura={largura} proporcao={proporcao} partes={partes} emCima={topo} embaixo={[[inicioDosTextos - folga, 0], [H, base]]} />
    );
  },
);
