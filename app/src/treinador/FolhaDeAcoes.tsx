import type { LucideIcon } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';

import { Folha } from '../ui/Folha';
import { ItemDeLista } from '../ui/ItemDeLista';

export interface AcaoDoMenu {
  rotulo: string;
  /** Linha suave abaixo do rótulo: o que a ação faz, em poucas palavras. */
  detalhe?: string;
  Icone?: LucideIcon;
  /** Destrutiva: vermelha, sem seta (a confirmação vem num `PainelConfirmacao`). */
  perigo?: boolean;
  /** Apagada e sem toque; o `detalhe` deve dizer o motivo. */
  desabilitado?: boolean;
  aoTocar: () => void;
  /** Escolha dentro da ação ("Mover para…"): tocar troca a folha por estas, com o rótulo no título. */
  opcoes?: AcaoDoMenu[];
}

/**
 * Menu ⋯ como folha: uma ação por linha (o cartão inteiro é o toque), todas da mesma largura. Serve para as ações que
 * não são do dia a dia (PDF, replicar, copiar, excluir; inativar, exportar). Tocar fecha o menu antes de agir, para a
 * confirmação ou a folha seguinte não abrir por baixo dele. `children` fica depois das ações (peça com estado próprio,
 * como as ações de privacidade).
 */
export function FolhaDeAcoes({ titulo, acoes, aoFechar, children }: { titulo: string; acoes: (AcaoDoMenu | null | false)[]; aoFechar: () => void; children?: ReactNode }) {
  const [dentro, setDentro] = useState<AcaoDoMenu | null>(null);
  return (
    // A chave abre outra folha (e não troca o miolo): o foco entra nela e, ao fechar, volta a quem abriu o menu.
    <Folha key={dentro?.rotulo ?? ''} visivel titulo={dentro ? dentro.rotulo : titulo} aoFechar={aoFechar}>
      {(dentro?.opcoes ?? acoes).filter((a): a is AcaoDoMenu => !!a).map((a) => (
        <ItemDeLista key={a.rotulo} titulo={a.rotulo} detalhe={a.detalhe} Icone={a.Icone} perigo={a.perigo} desabilitado={a.desabilitado}
          aoTocar={() => { if (a.opcoes) { setDentro(a); return; } aoFechar(); a.aoTocar(); }} />
      ))}
      {dentro ? null : children}
    </Folha>
  );
}
