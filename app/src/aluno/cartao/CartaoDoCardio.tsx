import { forwardRef } from 'react';
import type Svg from 'react-native-svg';

import { recorteDoHoje, MAXIMO_NO_HOJE, type ImagemDoCardio, type LinhaDoHoje } from '../../dominio/cartaoDoCardio';
import { coresDoFundo, larguraDoTexto, ROTULO_DA_PROPORCAO, ROTULO_DO_FUNDO, textoQueCabe, type FundoDoCartao, type Proporcao } from '../../dominio/cartaoDoTreino';
import { LAYOUTS_DO_CARDIO, type LayoutDoCardio } from '../../dominio/layoutsDoCartao';
import { contraste } from '../../tema/tokens';
import {
  alturaDoDesenho, coluna, compor, consultoriaNoCartao, escritor, icone, linha, MARGEM, rodapeOvertraining, UTIL, VERMELHO, type Bloco, type Parada, type Parte,
} from './blocosDoCartao';
import { ICONES_DO_CARDIO } from './iconesDoCardio';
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
          linha([icone(ICONES_DO_CARDIO[tipo], MARGEM, 32, c.texto, 2, c.contorno), cabendo(nome, UTIL - 44, { tamanho: 20, peso: 700, x: MARGEM + 44 })]),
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
          icone(ICONES_DO_CARDIO[l.tipo], MARGEM, 26, c.texto, 2, c.contorno),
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
