import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { rotuloDeMostrar } from '../dominio/atalhosDePeriodo';
import { espaco } from '../tema/tokens';
import { useContagemDoRascunho, type ResultadoDoRascunho } from './BarraDeFiltros';
import { Botao } from './Botao';

/**
 * Filtros como uma etapa da folha que já está aberta (escolher exercícios no editor de treino e no Progresso por exercício;
 * `docs/planos/filtros-laterais.md`, passo 7A): a folha não empilha um painel por cima. O botão "Filtros" da
 * `BarraDeFiltros naFolha` chama `abrir`; a folha troca o título, o corpo (`corpo`) e o rodapé (`rodape`) pelos da etapa e,
 * no fim, volta à lista com a seleção e a busca como estavam. É o mesmo fluxo do painel lateral (D4 e D5): abrir copia o
 * aplicado para o rascunho; "Limpar filtros" só mexe no rascunho; "Aplicar filtros" aplica e volta; Cancelar volta sem
 * aplicar. A folha passa `aoFechar` da etapa como o dela enquanto a etapa está aberta: o X, o Esc, o fundo e o voltar
 * voltam à lista em vez de fechar a folha (nada marcado se perde).
 *
 * Foco (web): ao abrir vai ao primeiro campo ou caixa de marcar, senão à opção marcada (ou ao primeiro controle) da etapa; ao voltar, ao botão "Filtros" (dentro de
 * `barra`). Os seletores da etapa não abrem outra folha: com muitas opções, `Escolha` em chips que quebram linha.
 */
export function useEtapaDeFiltros<T>({ valor, limpo, aoAplicar, rotuloDoAplicar, resultado, abertaNoInicio = false }: {
  valor: T; limpo: T; aoAplicar: (filtros: T) => void;
  /** Já nasce aberta, sem levar o foco (o painel lembrado aberto da folha "Escolher exercício" com espaço ao lado). */
  abertaNoInicio?: boolean;
  /** Texto do botão principal a partir do rascunho ("Mostrar 18 exercícios"); vale mais que `resultado`. */
  rotuloDoAplicar?: (rascunho: T) => string;
  /** "Mostrar N <itens>" pela contagem do rascunho (o mesmo da `BarraDeFiltros`); sem ele nem `rotuloDoAplicar`, "Aplicar filtros". */
  resultado?: ResultadoDoRascunho<T>;
}) {
  const [rascunho, setRascunho] = useState<{ filtros: T } | null>(() => (abertaNoInicio ? { filtros: valor } : null));
  const quantos = useContagemDoRascunho(rascunho ? rascunho.filtros : null, resultado, valor);
  const aberta = rascunho !== null;
  // Já abriu nesta folha: quem tem `autoFocus` (a busca) não pega o foco de volta ao remontar.
  const [jaAbriu, setJaAbriu] = useState(false);
  const gatilho = useRef<View>(null);
  const corpoRef = useRef<View>(null);
  // Para onde o foco vai quando a etapa abre ou fecha: abrir leva ao corpo, fechar ao botão "Filtros"; abrir sem foco e
  // reiniciar (a folha fechou de vez) não mexem.
  const focar = useRef<'corpo' | 'gatilho' | null>(null);
  useEffect(() => {
    const destino = focar.current;
    focar.current = null;
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !destino) return;
    const raiz = (destino === 'corpo' ? corpoRef.current : gatilho.current) as unknown as HTMLElement | null;
    // Busca ou chips de várias escolhas no topo (os grupos da folha de exercícios) vêm antes da opção marcada de um segmento abaixo.
    const alvo = destino === 'corpo'
      ? raiz?.querySelector<HTMLElement>('input, textarea, [role="checkbox"], [aria-pressed]') ?? raiz?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
        ?? raiz?.querySelector<HTMLElement>('button, [role="radio"], [tabindex="0"]')
      : raiz?.querySelector<HTMLElement>('button, [role="button"]');
    alvo?.focus();
  }, [aberta]);

  const fechar = () => {
    if (!rascunho) return;
    focar.current = 'gatilho';
    setJaAbriu(true);
    setRascunho(null);
  };
  const aplicar = () => {
    if (!rascunho) return;
    aoAplicar(rascunho.filtros);
    fechar();
  };
  return {
    aberta,
    jaAbriu,
    rascunho: rascunho?.filtros ?? valor,
    mudar: (filtros: T) => setRascunho({ filtros }),
    abrir: () => { focar.current = 'corpo'; setJaAbriu(true); setRascunho({ filtros: valor }); },
    /** Abre sem tirar o foco de onde está (o painel lembrado aberto, que reaparece ao abrir a folha). */
    abrirSemFoco: () => { focar.current = null; setRascunho({ filtros: valor }); },
    /** Cancelar, X, Esc, fundo e voltar: volta à lista, sem aplicar, com o foco no botão "Filtros". */
    fechar,
    /** A folha fechou de vez: a próxima abertura começa na lista, sem rascunho, e a busca volta a pegar o foco. */
    reiniciar: () => { focar.current = null; setRascunho(null); setJaAbriu(false); },
    /** Envolve a `BarraDeFiltros naFolha` para o foco voltar ao botão "Filtros". */
    barra: (filtros: ReactNode) => <View ref={gatilho} collapsable={false}>{filtros}</View>,
    corpo: (seletores: ReactNode) => <View ref={corpoRef} collapsable={false} style={estilos.corpo}>{seletores}</View>,
    rodape: (
      <>
        <Botao rotulo="Limpar filtros" tipo="fantasma" aoTocar={() => setRascunho({ filtros: limpo })} />
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
        <Botao rotulo={(rascunho && rotuloDoAplicar?.(rascunho.filtros)) || (resultado ? rotuloDeMostrar(quantos, resultado.itens) : 'Aplicar filtros')} aoTocar={aplicar} />
      </>
    ),
  };
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
});
