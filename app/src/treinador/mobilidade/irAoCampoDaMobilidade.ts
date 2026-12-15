import { Platform } from 'react-native';

import { ESPERA_DA_SELECAO } from '../treino/ContadoresDoTreino';
import { mostrarAbaixoDaBarra } from '../plano/TelaDoEditor';

const CAMINHO = /^secoes\[(\d+)\](?:\.itens(?:\[(\d+)\]\.(\w+))?|\.(\w+))?$/;

/**
 * O campo de um problema da mobilidade pelo caminho do validador (`secoes[0].itens[1].prescricao`), pelo nome acessível que o
 * editor dá a ele (`ItemDeMobilidade` e o título do `PainelDaSecao`); a seção sem item vai ao "Novo item" dela. Nulo: o
 * caminho não aponta campo (o período, o identificador), e a tela só rola até a seção.
 */
export function seletorDoCampo(caminho: string): { secao: number; seletor: string | null } | null {
  const m = CAMINHO.exec(caminho);
  if (!m) return null;
  const secao = Number(m[1]);
  const [, , item, campoDoItem, campoDaSecao] = m;
  if (item !== undefined) {
    const n = Number(item) + 1;
    const rotulo: Record<string, string> = {
      nome: `Nome do item ${n}`,
      prescricao: `Prescrição do item ${n}`,
      videoUrl: `Vídeo do item ${n} (link do YouTube, opcional)`,
      observacao: `Observação do item ${n} (opcional)`,
    };
    return { secao, seletor: rotulo[campoDoItem] ? `[aria-label="${rotulo[campoDoItem]}"]` : null };
  }
  if (campoDaSecao === 'titulo') return { secao, seletor: `[aria-label="Título da seção ${secao + 1}"]` };
  if (caminho.endsWith('.itens')) return { secao, seletor: '[data-testid="novo-item"] [role="button"], [data-testid="novo-item"] button' };
  return { secao, seletor: null };
}

/**
 * Leva o foco ao campo do problema (web), depois de a seção ser escolhida e a linha do item aberta pelo `irPara` de
 * `EditorDaMobilidade` (o mesmo caminho da pendência do Resumo): foca sem rolar e põe o campo no meio da tela, como o "ir à
 * pendência" do treino. Sem o campo na tela, rola até o item ou a seção.
 * shortcut: no celular nativo só a rolagem do `irPara`, sem foco no campo (como no treino); trocar por ref por campo se pedirem.
 */
export function focarCampoDaMobilidade(secoes: readonly { uid: string; itens: readonly { uid: string }[] }[], caminho: string): void {
  if (Platform.OS !== 'web') return;
  const alvo = seletorDoCampo(caminho);
  const secao = alvo ? secoes[alvo.secao] : undefined;
  if (!alvo || !secao) return;
  const indiceDoItem = /\.itens\[(\d+)\]/.exec(caminho);
  const item = indiceDoItem ? secao.itens[Number(indiceDoItem[1])] : undefined;
  setTimeout(() => {
    const campo = alvo.seletor ? document.getElementById(`secao-${secao.uid}`)?.querySelector<HTMLElement>(alvo.seletor) : null;
    if (!campo) { mostrarAbaixoDaBarra(item ? `item-${item.uid}` : `secao-${secao.uid}`, true); return; }
    campo.focus({ preventScroll: true });
    campo.scrollIntoView({ block: 'center' });
  }, ESPERA_DA_SELECAO);
}
