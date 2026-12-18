import { useState } from 'react';

import type { AlimentoMarcado, ItemDieta, OpcaoRefeicao, Refeicao, SubstitutoDieta } from '../../api/tipos';
import {
  alternarItem, alternarRefeicaoInteira, chaveDoMarcado, diaDaMarcacao, itemMarcado, queFaltou, refeicoesDoDiaMarcado,
  type MarcacaoDaDietaDoAluno, type QueFaltou,
} from '../../dominio/marcacaoDaDieta';
import { useAviso } from '../../ui/Aviso';
import { useAgoraDaMarcacao } from './useAgoraDaMarcacao';

/** De onde vêm as marcações: o `AlunoProvider` (`useAluno().marcacaoDaDieta`), a prévia do treinador (nada grava) ou nada. */
export type FonteDaMarcacao = MarcacaoDaDietaDoAluno | 'previa' | null;

export interface MarcacaoNaTela {
  /** "Ver como o aluno": os controles aparecem desabilitados e nada é gravado. */
  previa: boolean;
  marcados: AlimentoMarcado[];
  /** Marcado com a tela aberta (o único ✓ verde); o que já estava marcado ao abrir, ou chegou do aparelho ou do servidor, fica neutro. */
  marcadoAgora: (refeicao: Refeicao, opcao: OpcaoRefeicao, item: ItemDieta) => boolean;
  /** O que ficou sem marcar nas refeições que já passaram (vazio na prévia). */
  faltas: QueFaltou[];
  alternar: (refeicao: Refeicao, opcao: OpcaoRefeicao, item: ItemDieta) => void;
  comerSubstituto: (refeicao: Refeicao, opcao: OpcaoRefeicao, item: ItemDieta, substituto: SubstitutoDieta) => void;
  alternarRefeicao: (refeicao: Refeicao, opcao: OpcaoRefeicao) => void;
  marcarFaltas: (falta: QueFaltou) => void;
}

const nada = () => undefined;
const nomeDe = (n: string, padrao: string) => n.trim() || padrao;

/**
 * A marcação na Dieta do aluno: os marcados do dia de Brasília (que vira sozinho à meia-noite) e as ações, todas pelas regras
 * de `dominio/marcacaoDaDieta`. Cada toque grava o dia inteiro (`gravarDia`) e mostra um aviso curto com "Desfazer", que
 * regrava o dia como estava (no mesmo dia do toque, mesmo depois da meia-noite). Nulo = sem marcação nesta tela (desligada,
 * dieta de outro dia ou de outra pasta): a tela fica como era.
 */
export function useMarcacaoNaTela(fonte: FonteDaMarcacao, refeicoes: Refeicao[], permitida: boolean): MarcacaoNaTela | null {
  const { avisar } = useAviso();
  const agora = useAgoraDaMarcacao(refeicoes.map((r) => r.horario ?? '').filter(Boolean));
  // Só o toque acende o verde: as marcas que chegam depois (leitura do aparelho, baixa do servidor) não passam por aqui.
  const [deAgora, setDeAgora] = useState<{ data: string; chaves: ReadonlySet<string> }>({ data: '', chaves: new Set() });
  if (!fonte || !permitida) return null;
  if (fonte === 'previa') {
    return { previa: true, marcados: [], marcadoAgora: () => false, faltas: [], alternar: nada, comerSubstituto: nada, alternarRefeicao: nada, marcarFaltas: nada };
  }
  if (!fonte.ativa) return null;

  const data = diaDaMarcacao(agora);
  const marcados = fonte.diaDaMarcacao(data).marcados;
  const gravar = (novos: AlimentoMarcado[], aviso: string) => {
    const antes = marcados;
    const doDia = refeicoesDoDiaMarcado(refeicoes);
    fonte.gravarDia(data, novos, doDia);
    const tinha = new Set(antes.map(chaveDoMarcado));
    const ficou = new Set(novos.map(chaveDoMarcado));
    setDeAgora((d) => {
      const chaves = new Set(d.data === data ? [...d.chaves].filter((c) => ficou.has(c)) : []);
      for (const c of ficou) if (!tinha.has(c)) chaves.add(c);
      return { data, chaves };
    });
    avisar(aviso, 'neutro', { rotulo: 'Desfazer', aoTocar: () => fonte.gravarDia(data, antes, doDia) });
  };

  return {
    previa: false,
    marcados,
    marcadoAgora: (r, o, item) => deAgora.data === data && deAgora.chaves.has(chaveDoMarcado({ refeicaoUid: r.uid, opcaoUid: o.uid, itemUid: item.uid })),
    faltas: queFaltou(refeicoes, marcados, agora),
    alternar: (r, o, item) => {
      const estava = !!itemMarcado(marcados, r.uid, o.uid, item.uid);
      gravar(alternarItem(marcados, r.uid, o.uid, item), `${estava ? 'Desmarcado' : 'Marcado'}: ${nomeDe(item.nome, 'Alimento')}`);
    },
    comerSubstituto: (r, o, item, s) => {
      // Já marcado (com o item ou com outro substituto): sai a marca antiga e entra a do substituto escolhido.
      const sem = itemMarcado(marcados, r.uid, o.uid, item.uid) ? alternarItem(marcados, r.uid, o.uid, item) : marcados;
      gravar(alternarItem(sem, r.uid, o.uid, item, s), `Marcado: ${nomeDe(item.nome, 'Alimento')} com ${nomeDe(s.nome, 'Alimento')}`);
    },
    alternarRefeicao: (r, o) => {
      const desmarca = o.itens.every((i) => itemMarcado(marcados, r.uid, o.uid, i.uid));
      gravar(alternarRefeicaoInteira(marcados, r.uid, o), `${desmarca ? 'Refeição desmarcada' : 'Refeição marcada'}: ${nomeDe(r.nome, 'Refeição')}`);
    },
    marcarFaltas: (f) => {
      const r = refeicoes.find((x) => x.uid === f.refeicaoUid);
      // A opção de onde vieram os itens do lembrete (os uids dos itens são únicos na dieta).
      const o = r?.opcoes.find((x) => x.itens.some((i) => i.uid === f.itens[0]?.uid));
      if (!r || !o) return;
      const novos = f.itens.reduce((m, i) => (itemMarcado(m, r.uid, o.uid, i.uid) ? m : alternarItem(m, r.uid, o.uid, i)), marcados);
      gravar(novos, `Marcado: ${f.itens.map((i) => nomeDe(i.nome, 'Alimento')).join(', ')}`);
    },
  };
}
