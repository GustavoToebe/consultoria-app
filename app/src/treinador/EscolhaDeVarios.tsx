import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { coresDoDesabilitado } from '../ui/desabilitado';
import { DesenhoDaCaixa } from '../ui/LinhaDaLista';

/**
 * Marcar vários itens numa folha e adicionar de uma vez (31/12, `docs/planos/menos-cliques.md`, D7): a seleção, a caixa da linha e o
 * rodapé, sem depender da folha em volta (serve à da biblioteca e às folhas simples de suplemento e ergogênico).
 */
export function useMarcados<T extends { id: string }>() {
  // O item inteiro, não só o id (o alimento da TACO não está na lista da folha); o `Map` guarda a ordem da escolha.
  const [marcados, setMarcados] = useState<ReadonlyMap<string, T>>(new Map());
  return {
    lista: [...marcados.values()],
    quantos: marcados.size,
    tem: (id: string) => marcados.has(id),
    alternar: (item: T) => setMarcados((agora) => {
      const novo = new Map(agora);
      if (!novo.delete(item.id)) novo.set(item.id, item);
      return novo;
    }),
  };
}

/** "Cancelar" e "Adicionar N …"; nada entra sem o toque no segundo. */
export function RodapeDeVarios({ quantos, rotulo, motivo, aoCancelar, aoAdicionar }: {
  quantos: number; rotulo: string;
  /** Por que o botão está apagado sem nada marcado ("Marque ao menos um alimento."). */
  motivo: string;
  aoCancelar: () => void; aoAdicionar: () => void;
}) {
  return (
    <>
      <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoCancelar} />
      <Botao rotulo={rotulo} aoTocar={aoAdicionar} desabilitado={quantos === 0} motivo={motivo} />
    </>
  );
}

/**
 * A caixa de marcar à esquerda do ícone: só o desenho (a linha inteira é a opção, ≥ 40 px de toque); desabilitada, o cinza do
 * desabilitado (`ui/desabilitado`), sem opacidade.
 */
export function ComCaixa({ marcado, desabilitado = false, children }: { marcado: boolean; desabilitado?: boolean; children: ReactNode }) {
  const { cores } = useTema();
  const cinza = coresDoDesabilitado(cores);
  return (
    <View style={estilos.linha}>
      {desabilitado ? <View testID="caixa-desabilitada" style={[estilos.desabilitada, { backgroundColor: cinza.fundo, borderColor: cinza.borda }]} /> : <DesenhoDaCaixa marcado={marcado} />}
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  desabilitada: { width: 24, height: 24, borderWidth: 1, borderRadius: 4 },
});
