import { useEffect, useState, type RefObject } from 'react';
import { Platform, type View } from 'react-native';

import { colunaUnica, comMoveisNoLugar, lugarQueEquilibra, PECAS_MOVEIS, type ColunaDaAbaDados, type LugarDasMoveis, type PecaMovel } from '../dominio/colunasDaFicha';

/**
 * Quantos quadros iguais valem como "parou" e até quando espera um carregamento. Por quadro e não por tempo: com 100 ms entre
 * as leituras a escolha saía ~400 ms depois de tudo na tela, e a tabela das lesões, embaixo, pulava à vista (30/12, lote 6).
 */
const QUADROS_IGUAIS = 2;
const LIMITE_MS = 2500;
const CARREGANDO = '[role="progressbar"]:not([aria-valuenow])';

/** Marca a peça que pode trocar de coluna, para a medição achá-la (`data-peca-movel`, só na web). */
export const marcaDaPecaMovel = (peca: PecaMovel) => ({ dataSet: { pecaMovel: peca } }) as object;

/**
 * Enquanto a coluna não foi escolhida, a peça móvel e o que fica embaixo das colunas ocupam o lugar mas não aparecem nem recebem
 * toque (`global.css`): trocar de coluna remonta a peça, e quem já estivesse lendo ou tocando nela a perdia (30/12, lote 6).
 */
export const marcaDeAssentando = (aVista: boolean) => ({ dataSet: aVista ? {} : { assentando: '' } }) as object;
export const MARCA_DO_QUE_FICA_EMBAIXO = { dataSet: { embaixoDasColunas: '' } } as object;

/** A última escolha de cada ficha nesta visita: voltar para a aba já abre no lugar, sem o cartão trocar de lado à vista. */
const lembradas = new Map<string, LugarDasMoveis>();

/** Onde cada coluna acaba e a altura de cada peça móvel; `null` enquanto falta algo na tela. */
function medir(raiz: HTMLElement, colunas: number): { fins: number[]; moveis: Partial<Record<PecaMovel, number>> } | null {
  const linha = raiz.querySelector('[data-colunas-livres]');
  if (!linha || linha.children.length !== colunas) return null;
  const topo = linha.getBoundingClientRect().top;
  const fins = [...linha.children].map((c) => Math.round((c.lastElementChild?.getBoundingClientRect().bottom ?? topo) - topo));
  const moveis = Object.fromEntries(PECAS_MOVEIS.map((p) => [p, Math.round(linha.querySelector(`[data-peca-movel="${p}"]`)?.getBoundingClientRect().height ?? 0)]));
  return { fins, moveis };
}

/**
 * As colunas da aba Ficha terminando perto uma da outra (30/12): lê as alturas com os dados já na tela e escolhe, uma vez por
 * largura, a coluna das peças móveis (`lugarQueEquilibra`). Depois disso ninguém troca de lado: abrir um "Ver mais" ou editar
 * só empurra o que está embaixo. `parado` (editando): mantém o que já foi escolhido, sem medir (as seções saem das colunas);
 * se o arranjo de sempre fica numa coluna só na edição (`colunaUnica`), vale ele. Só na web: no aplicativo, o arranjo de sempre.
 */
export function useColunasEquilibradas(raiz: RefObject<View | null>, arranjo: ColunaDaAbaDados[] | null, { alunoId, largura, vao, parado, medido, aoAssentar }: {
  alunoId: string; largura: number; vao: number; parado: boolean;
  /** A aba já foi medida: separa o `arranjo` nulo de "ainda não sei" do de "é uma coluna só". */
  medido: boolean;
  /** Avisa quando nenhuma peça vai mais trocar de coluna (quem rola até um bloco espera por isto). */
  aoAssentar?: (assentado: boolean) => void;
}): { arranjo: ColunaDaAbaDados[] | null; aVista: boolean } {
  const quantas = arranjo?.length ?? 0;
  const chave = `${alunoId}|${quantas}|${Math.round(largura)}`;
  const [escolhido, setEscolhido] = useState<{ chave: string; colunas: number; lugar: LugarDasMoveis } | null>(null);
  // Só a largura mudou: fica onde está até a nova escolha. Mudou o número de colunas: o arranjo de sempre (ou o lembrado).
  const lugar = escolhido?.colunas === quantas ? escolhido.lugar : lembradas.get(chave) ?? {};
  const decidido = escolhido?.chave === chave;
  useEffect(() => {
    if (Platform.OS !== 'web' || parado || decidido || quantas < 2 || !arranjo) return;
    let antes = '';
    let iguais = 0;
    let quadro = 0;
    const limite = performance.now() + LIMITE_MS;
    const conferir = () => {
      const no = raiz.current as unknown as HTMLElement | null;
      const esperando = !no || (no.querySelector(CARREGANDO) && performance.now() < limite);
      const medida = esperando ? null : medir(no, quantas);
      const agora = JSON.stringify(medida);
      iguais = medida && agora === antes ? iguais + 1 : 0;
      antes = agora;
      if (!medida || iguais < QUADROS_IGUAIS) {
        quadro = requestAnimationFrame(conferir);
        return;
      }
      const novo = lugarQueEquilibra(arranjo, lugar, medida.fins, medida.moveis, vao);
      lembradas.set(chave, novo);
      setEscolhido({ chave, colunas: quantas, lugar: novo });
    };
    quadro = requestAnimationFrame(conferir);
    return () => cancelAnimationFrame(quadro);
    // `arranjo` e `lugar` são refeitos a cada desenho; o que muda neles está na `chave` e em `decidido`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parado, decidido, chave, quantas, vao, raiz]);
  const assentado = medido && (Platform.OS !== 'web' || parado || quantas < 2 || decidido);
  // Ao sair da aba volta a `false`: a próxima visita não pode herdar o "assentado" da anterior.
  useEffect(() => { aoAssentar?.(assentado); return () => aoAssentar?.(false); }, [assentado, aoAssentar]);
  // Só a primeira escolha espera escondida: ao mudar a largura da janela, as peças já têm lugar e não piscam.
  const aVista = assentado || escolhido?.colunas === quantas || lembradas.has(chave);
  return { arranjo: arranjo ? comMoveisNoLugar(arranjo, parado && colunaUnica(arranjo, true) ? {} : lugar) : null, aVista };
}
