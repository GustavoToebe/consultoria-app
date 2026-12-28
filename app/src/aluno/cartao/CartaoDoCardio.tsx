import { forwardRef } from 'react';
import type Svg from 'react-native-svg';

import { recorteDoHoje, MAXIMO_NO_HOJE, type ImagemDoCardio, type LinhaDoHoje } from '../../dominio/cartaoDoCardio';
import { coresDoFundo, larguraDoTexto, ROTULO_DA_PROPORCAO, ROTULO_DO_FUNDO, textoQueCabe, type FundoDoCartao, type Proporcao } from '../../dominio/cartaoDoTreino';
import { LAYOUTS_DO_CARDIO, type LayoutDoCardio } from '../../dominio/layoutsDoCartao';
import { contraste } from '../../tema/tokens';
import {
  alturaDoDesenho, coluna, compor, consultoriaNoCartao, escritor, icone, linha, MARGEM, rodapeOvertraining, UTIL, VERMELHO, type Bloco, type Parada, type Parte,
} from './blocosDoCartao';
import { SvgDoCartao } from './SvgDoCartao';

export const ID_DO_CARTAO_DO_CARDIO = 'imagem-do-cardio';

/** Sem batimento, calorias nem esforço: os tipos de `dominio/cartaoDoCardio` não os têm (D11). */
export interface DadosDoCartaoDoCardio {
  nomeDaConsultoria: string;
  corPrimaria: string | null;
  logo: string | null;
  foto: string | null;
  via: boolean;
  /** Layout "Cardio"; nulo = o registro não existe mais. */
  cardio: ImagemDoCardio | null;
  /** Layout "Hoje teve". */
  hoje: LinhaDoHoje[];
  tituloDoHoje: string;
  /** "Segunda · 21/12". */
  linhaDoDia: string;
}

/** Ícones em 24 × 24, num traço só. Bike, caminhada, remo, natação, força e "outro" são do Lucide; os aparelhos sem ícone lá foram desenhados aqui. */
const ICONES: Record<LinhaDoHoje['tipo'], string> = {
  FORCA: 'M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829zM2.5 21.5l1.4-1.4M20.1 3.9l1.4-1.4M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829zM9.6 14.4l4.8-4.8',
  BIKE: 'M15 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M2 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M14 5a1 1 0 1 0 2 0a1 1 0 1 0-2 0M12 17.5V14l-3-3 4-3 2 3h2',
  CAMINHADA: 'M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0ZM20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0ZM16 17h4M4 13h4',
  REMO: 'M18 17a1 1 0 0 0-1 1v1a2 2 0 1 0 2-2zM20.97 3.61a.45.45 0 0 0-.58-.58C10.2 6.6 6.6 10.2 3.03 20.39a.45.45 0 0 0 .58.58C13.8 17.4 17.4 13.8 20.97 3.61M6.707 6.707l10.586 10.586M7 5a2 2 0 1 0-2 2h1a1 1 0 0 0 1-1z',
  NATACAO: 'M2 12q2.5 2 5 0t5 0 5 0 5 0M2 19q2.5 2 5 0t5 0 5 0 5 0M2 5q2.5 2 5 0t5 0 5 0 5 0',
  OUTRO: 'M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2',
  // Quem corre.
  CORRIDA_AO_AR_LIVRE: 'M13.5 4a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M6 11l2.5-3.5L13 8l-3 6 4 3-1 5M10 14l-1.5 3.5L4 18M13 8l2.5 3.5L19 12',
  // Quem corre sobre a esteira.
  ESTEIRA: 'M10.5 3a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0M5 9l2-2.5 3.8.5-2.3 4.5 3 2.2-.8 3.3M8.5 11.5L7.3 14 4 14.4M10.8 7l1.9 2.4 2.3.1M2 21h17l2.5-13H18',
  ESCADA: 'M2 21h5v-4.5h5V12h5V7.5h5M2 14.5l9-9M7 5h4.5v4.5',
  ELIPTICO: 'M3 18a9 3.2 0 1 0 18 0a9 3.2 0 1 0-18 0M7 17L9.5 4M9.5 4H7M17 17L14.5 4M14.5 4H17M12 9v5.5',
};

/** Vão mínimo entre a consultoria, a lista e o rodapé. */
const RESPIRO = 20;
const EM_CIMA: Parada[] = [[0, 0.55], [141, 0]];
const SOMBRA = 0.6;

function desenhar(d: DadosDoCartaoDoCardio, layout: LayoutDoCardio, fundo: FundoDoCartao, altura: number): { partes: Parte[]; inicioDosTextos: number; linhas: number } {
  const naFoto = fundo === 'foto';
  const c = coresDoFundo(fundo, d.corPrimaria);
  const { base, t, apoio, cabendo, numeros } = escritor(c, naFoto, SOMBRA);
  const consultoria = consultoriaNoCartao({ nome: d.nomeDaConsultoria, logo: d.logo, corPrimaria: d.corPrimaria, borda: fundo === 'claro', grande: true, ...base });
  const rodape = d.via ? rodapeOvertraining({ ...base, corDoSimbolo: contraste(VERMELHO, c.fundo) >= 3 ? VERMELHO : c.texto }) : null;
  const montar = (meio: Bloco) => compor({ consultoria, meio, pe: [rodape], vao: RESPIRO, altura, naFoto });

  if (layout === 'cardio' && d.cardio) {
    const { tipo, nome, destaque, detalhes } = d.cardio;
    // "5,23 km": o número enche a largura e a unidade fica pequena, na mesma linha de base. Sem unidade (o tempo), só o número.
    const [valor = '', unidade] = destaque.valor.split(' ');
    const daUnidade = unidade ? larguraDoTexto(unidade, 32, 700) + 8 : 0;
    const { fonte } = textoQueCabe(valor, UTIL - daUnidade, 96, 800, 1);
    const numero = t(valor, { tamanho: fonte, peso: 800, linha: 0.86, ...(unidade ? { unidade: { texto: unidade, tamanho: 32 } } : null) });
    return {
      ...montar(coluna(22, [
        coluna(14, [
          linha([icone(ICONES[tipo], MARGEM, 32, c.texto, 2, c.contorno), cabendo(nome, UTIL - 44, { tamanho: 20, peso: 700, x: MARGEM + 44 })]),
          numero,
          t(d.cardio.linhaDoDia, { tamanho: 14, ...apoio(0.85) }),
        ]),
        numeros(detalhes, 12),
      ])),
      linhas: 0,
    };
  }

  const lista = (maximo: number) => {
    const { linhas, mais } = recorteDoHoje(d.hoje, maximo);
    return coluna(16, [
      coluna(4, [cabendo(d.tituloDoHoje, UTIL, { tamanho: 40, peso: 800, linha: 1 }), t(d.linhaDoDia, { tamanho: 14, ...apoio(0.85) })]),
      coluna(14, [
        ...linhas.map((l) => linha([
          icone(ICONES[l.tipo], MARGEM, 26, c.texto, 2, c.contorno),
          coluna(2, [
            cabendo(l.nome, UTIL - 40, { tamanho: 17, peso: 700, linha: 1.2, x: MARGEM + 40 }, 2),
            cabendo(l.texto, UTIL - 40, { tamanho: 13, x: MARGEM + 40, ...apoio(0.85) }),
          ]),
        ])),
        mais ? t(mais, { tamanho: 13, peso: 600, x: MARGEM + 40, ...apoio(0.85) }) : null,
      ]),
    ]);
  };
  const livre = altura - 2 * MARGEM - consultoria.altura - RESPIRO - (rodape ? rodape.altura + RESPIRO : 0);
  let mostradas = Math.min(MAXIMO_NO_HOJE, d.hoje.length);
  while (mostradas > 1 && lista(mostradas).altura > livre) mostradas--;
  return { ...montar(lista(mostradas)), linhas: mostradas };
}

/** Onde os textos de baixo começam, de 0 a 1 da altura: o "Ajustar foto" mostra o lugar deles. */
export const inicioDosTextosDoCardio = (dados: DadosDoCartaoDoCardio, layout: LayoutDoCardio, proporcao: Proporcao): number =>
  desenhar(dados, layout, 'foto', alturaDoDesenho(proporcao)).inicioDosTextos / alturaDoDesenho(proporcao);

/** O que o leitor de tela ouve: layout, fundo, proporção e o que a imagem mostra (o que não coube vira "e mais N"). */
export function rotuloDoCartaoDoCardio(d: DadosDoCartaoDoCardio, layout: LayoutDoCardio, fundo: FundoDoCartao, proporcao: Proporcao): string {
  let conteudo: string;
  if (layout === 'cardio' && d.cardio) {
    conteudo = `${d.cardio.nome}, ${d.cardio.linhaDoDia}. ${[d.cardio.destaque, ...d.cardio.detalhes].map((n) => `${n.rotulo} ${n.valor}`).join(', ')}`;
  } else {
    const { linhas, mais } = recorteDoHoje(d.hoje, desenhar(d, layout, fundo, alturaDoDesenho(proporcao)).linhas);
    conteudo = `${d.tituloDoHoje}, ${d.linhaDoDia}. ${linhas.map((l) => `${l.nome}: ${l.texto}`).concat(mais ? [mais.replace('+', 'e mais')] : []).join('; ')}`;
  }
  const nome = LAYOUTS_DO_CARDIO.find((l) => l.id === layout)!.rotulo;
  return `Imagem do cardio, layout ${nome}, fundo ${ROTULO_DO_FUNDO[fundo]}, ${ROTULO_DA_PROPORCAO[proporcao]}: ${conteudo}. ${d.nomeDaConsultoria}.`;
}

/**
 * A imagem do cardio em SVG, 9:16 ou 4:5: "Cardio" (um registro, a distância grande) e "Hoje teve" (o treino e os cardios do
 * dia). Mesmas peças, margens e fundos do `CartaoDoTreino`, mais o transparente (texto com contorno e nada atrás).
 */
export const CartaoDoCardio = forwardRef<Svg, { dados: DadosDoCartaoDoCardio; layout: LayoutDoCardio; fundo: FundoDoCartao; proporcao: Proporcao; largura: number }>(
  function CartaoDoCardio({ dados, layout, fundo, proporcao, largura }, ref) {
    const H = alturaDoDesenho(proporcao);
    const { partes, inicioDosTextos } = desenhar(dados, layout, fundo, H);
    return (
      <SvgDoCartao ref={ref} id={ID_DO_CARTAO_DO_CARDIO} rotulo={rotuloDoCartaoDoCardio(dados, layout, fundo, proporcao)} fundo={fundo} corPrimaria={dados.corPrimaria} foto={dados.foto}
        largura={largura} proporcao={proporcao} partes={partes} emCima={EM_CIMA} embaixo={[[inicioDosTextos - 90, 0], [inicioDosTextos, 0.45], [H, 0.88]]} />
    );
  },
);
