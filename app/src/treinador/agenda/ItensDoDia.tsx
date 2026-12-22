import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { dataComDiaDaSemana, type ItemDoCalendario, type RetanguloNaJanela } from '../../dominio/agendaCalendario';
import { resumoDoDia } from '../../dominio/agendaPresencial';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { CartaoAncorado } from './BalaoDoItem';
import { type AoAbrirItem, BlocoDaAgenda } from './itemDaAgenda';
import type { ErroDaFonte } from './useCalendario';

/** "2 compromissos · 7 atualizações" (a contagem por tipo; o número não se separa do nome na quebra). */
export function resumoDosItens(itens: readonly ItemDoCalendario[]): string {
  const conta = (origem: ItemDoCalendario['origem']) => itens.filter((i) => i.origem === origem).length;
  return resumoDoDia(conta('COMPROMISSO'), conta('ATUALIZACAO'), conta('EVENTO')).replace(/(\d) /g, '$1\u00a0');
}

interface Props {
  data: string;
  /** Os itens a mostrar, em ordem; `undefined` = ainda chegando. */
  itens: readonly ItemDoCalendario[] | undefined;
  /** Falhas da busca destes itens (o Ano os pede só no toque); o que chegou das outras fontes continua na lista. */
  erros: readonly ErroDaFonte[];
  hoje: string;
  meus: boolean;
  /** O que foi tocado (PC); sem âncora (celular), a lista abre numa folha. */
  ancora: RetanguloNaJanela | null;
  aoFechar: () => void;
  aoAbrir: AoAbrirItem;
  aoAbrirDia: () => void;
  /** A atualização é link para a ficha: a lista fecha antes de ir. */
  aoNavegar: (ir: () => void) => void;
}

/**
 * Tudo o que há num dia, por cima do calendário (22/12): o "+8" e as "11 atualizações" do Mês, o "+3" da Semana e o dia do
 * Ano. A data, a contagem por tipo e "Abrir o dia" ficam parados em cima; a lista rola. Cada item é o bloco da agenda, com a
 * hora antes do nome e o status escrito, e abre o que abriria no calendário.
 */
export function ItensDoDia({ data, itens, erros, hoje, meus, ancora, aoFechar, aoAbrir, aoAbrirDia, aoNavegar }: Props) {
  const { cores } = useTema();
  const porExtenso = dataComDiaDaSemana(data);
  const titulo = `${porExtenso.charAt(0).toUpperCase()}${porExtenso.slice(1)}`;
  const resumo = itens?.length ? <Texto variante="suave" style={estilos.cresce}>{resumoDosItens(itens)}</Texto> : <View style={estilos.cresce} />;
  const abrirDia = <Botao rotulo="Abrir o dia" tipo="secundario" tamanho="pequeno" aoTocar={aoAbrirDia} />;
  const lista = <>
    {erros.map((e) => <MensagemErro key={e.chave} texto={textoDoErro(e.erro)} erro={e.erro} tentarDeNovo={e.tentarDeNovo} />)}
    {itens === undefined ? <Esqueleto texto="Carregando o dia" cartoes={1} />
      : itens.length ? (
        <View style={estilos.lista}>
          {itens.map((item) => <BlocoDaAgenda key={item.chave} item={item} hoje={hoje} meus={meus} aoAbrir={aoAbrir} aoNavegar={aoNavegar} statusEmbaixo />)}
        </View>
      ) : erros.length ? null : <Texto variante="suave">Nada marcado neste dia.</Texto>}
  </>;
  if (!ancora) return (
    <Folha visivel titulo={titulo} aoFechar={aoFechar}>
      <View style={estilos.resumo}>{resumo}{abrirDia}</View>
      {lista}
    </Folha>
  );
  return (
    <CartaoAncorado ancora={ancora} titulo={titulo} aoFechar={aoFechar} testID="itens-do-dia" topo={(
      <View style={[estilos.topo, { borderBottomColor: cores.divisor }]}>
        <View style={estilos.resumo}>
          <Texto variante="bloco" nivel={2} style={estilos.cresce}>{titulo}</Texto>
          <IconeBotao Icone={X} rotulo="Fechar" aoTocar={aoFechar} />
        </View>
        <View style={estilos.resumo}>{resumo}{abrirDia}</View>
      </View>
    )}>
      {lista}
    </CartaoAncorado>
  );
}

const estilos = StyleSheet.create({
  topo: { paddingHorizontal: espaco(2), paddingVertical: espaco(1), borderBottomWidth: 1 },
  resumo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  cresce: { flex: 1, minWidth: 0 },
  lista: { gap: espaco(0.75) },
});
