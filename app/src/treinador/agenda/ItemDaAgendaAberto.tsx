import { useState } from 'react';
import { Platform } from 'react-native';

import type { AgendaPessoal } from '../../api/agendaTipos';
import type { RetanguloNaJanela } from '../../dominio/agendaCalendario';
import type { RascunhoDaCriacao } from '../../dominio/agendaCriacao';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { BalaoDoItem } from './BalaoDoItem';
import { FolhaDosDetalhes } from './DetalhesDoItem';
import type { ItemDaAgenda } from './itemDaAgenda';
import { useItemAberto } from './useItemAberto';

export interface PropsDoItemAberto {
  /** O item tocado; `null` = nada aberto. */
  item: ItemDaAgenda | null;
  /** O bloco tocado no PC (`ancoraDoToque`): o balão abre ao lado dele. Sem âncora (celular), o balão vira folha. */
  ancora?: RetanguloNaJanela | null;
  aoFechar: () => void;
  /** "Editar": quem abre mostra o editor (o `EditorDaAgenda`). Só aparece com `AGENDA_ALTERAR`. */
  aoEditar: (item: ItemDaAgenda) => void;
  /** "Duplicar": quem abre mostra a janela "Criar" com a cópia. */
  aoDuplicar?: (copia: RascunhoDaCriacao) => void;
  /** "Só os meus", que segue para a tela da atualização. */
  meus?: boolean;
  /** Depois de qualquer mudança (presença, cancelar, excluir, 409): quem abre recarrega a lista. */
  aoAlterado: () => void;
  /** Dia de hoje em Brasília (padrão: agora). */
  hoje?: string;
  /** As agendas pessoais, se quem abre já as tem (dão o nome da agenda do evento sem outra busca). */
  agendas?: readonly AgendaPessoal[] | null;
  /**
   * Só a Agenda larga com "Detalhes abrem: Na lateral": "Abrir detalhes" passa o item para ela desenhar o painel ao lado do
   * calendário (`PainelDoItemNaPagina`). Sem isto, os detalhes abrem numa `Folha` de detalhe (lateral ou centro pela preferência).
   */
  aoAbrirDetalhesNaPagina?: (item: ItemDaAgenda) => void;
}

/**
 * O item aberto da agenda, igual para compromisso, evento, atualização (22/12), retorno de interessado e aniversário: balão → detalhes → excluir/cancelar → presença, sem
 * depender do estado da tela da Agenda (o Início usa o mesmo). Cada item aberto é um estado novo (a `key` é a chave).
 */
export function ItemDaAgendaAberto(props: PropsDoItemAberto) {
  if (!props.item) return null;
  return <Aberto key={props.item.chave} {...props} item={props.item} />;
}

function Aberto({ item, ancora = null, aoFechar, aoEditar, aoDuplicar, meus = false, aoAlterado, hoje: hojeDado, agendas, aoAbrirDetalhesNaPagina }: PropsDoItemAberto & { item: ItemDaAgenda }) {
  const hojeDoRelogio = useHojeEmBrasilia();
  const hoje = hojeDado ?? hojeDoRelogio;
  const [fase, setFase] = useState<'balao' | 'trocando' | 'detalhes'>('balao');
  // Quem tinha o foco ao abrir (o bloco tocado): o balão ancorado é um `Modal` sem volta de foco própria (a `Folha` tem).
  const [quemAbriu] = useState(() => (Platform.OS === 'web' && typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null));
  const fechar = () => {
    aoFechar();
    if (ancora && quemAbriu?.isConnected) setTimeout(() => quemAbriu.focus(), 0);
  };
  const aberto = useItemAberto(item, { hoje, agendas, aoAlterado, aoFechar: fechar });
  const editavel = aberto.podeAlterar && (item.origem === 'COMPROMISSO' || item.origem === 'EVENTO');
  // Ao passar para outra camada (editor, painel): no PC o foco volta ao bloco antes (é a ele que a próxima devolve o foco);
  // no celular a folha do balão sai do histórico antes de a próxima entrar.
  const seguir = (depois: () => void) => {
    if (!ancora) { depoisDeFecharAsFolhas(depois); return; }
    setTimeout(() => { if (quemAbriu?.isConnected) quemAbriu.focus(); depois(); }, 0);
  };
  const editar = editavel ? () => { aoFechar(); seguir(() => aoEditar(item)); } : undefined;
  const { copia } = aberto;
  const duplicar = !aoDuplicar || copia === null ? undefined : () => { if (copia) { aoFechar(); seguir(() => aoDuplicar(copia)); } };
  const abrirDetalhes = item.origem !== 'COMPROMISSO' && item.origem !== 'EVENTO' ? undefined
    : aoAbrirDetalhesNaPagina ? () => { aoFechar(); seguir(() => aoAbrirDetalhesNaPagina(item)); }
      // O balão sai antes (no PC, o foco volta ao bloco, a quem a folha dos detalhes o devolve depois).
      : () => { setFase('trocando'); seguir(() => setFase('detalhes')); };
  if (fase === 'trocando') return null;
  if (fase === 'detalhes') return <FolhaDosDetalhes aberto={aberto} aoFechar={fechar} aoEditar={editar} />;
  return <BalaoDoItem aberto={aberto} ancora={ancora} aoFechar={fechar} aoEditar={editar} aoDuplicar={duplicar} meus={meus} aoAbrirDetalhes={abrirDetalhes} />;
}
