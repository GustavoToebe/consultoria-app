import { createContext, useContext, type ReactNode } from 'react';

import { useTema } from '../tema/TemaProvider';
import { marcaParaPeca, textoSobre, type Cores } from '../tema/tokens';

/**
 * Formulário público de inscrição e a prévia dele (23/12, decisão do Gustavo; `docs/design-e-front.md` 4.5): o escolhido, o foco dos
 * campos, a barra de etapas e o botão principal vão na cor da marca da consultoria. Vale só dentro de `ComCorDoFormulario`; fora
 * dele (`null`) as peças seguem com a seleção neutra do app.
 */
const Contexto = createContext<{ peca: string | null } | null>(null);

type CoresDaPeca = Pick<Cores, 'superficie' | 'campo' | 'sobre'>;

/**
 * A marca como fundo cheio: a própria cor quando passa 3:1 sobre o cartão, senão o tom mais próximo que passa (amarelo claro no tema
 * claro, quase preto no escuro). `null` = consultoria sem cor (ou cor fora do formato): fica a seleção neutra.
 */
export function pecaDoFormulario(marca: string | null | undefined, cores: CoresDaPeca): string | null {
  const cor = marca?.trim() ?? '';
  return /^#[0-9a-f]{6}$/i.test(cor) ? marcaParaPeca(cor, [cores.superficie, cores.campo, cores.sobre]) : null;
}

export function ComCorDoFormulario({ marca, children }: { marca: string | null | undefined; children: ReactNode }) {
  const { cores } = useTema();
  return <Contexto.Provider value={{ peca: pecaDoFormulario(marca, cores) }}>{children}</Contexto.Provider>;
}

/** `null` fora do formulário de inscrição; dentro, a cor da marca já pronta (`peca`), ou `peca: null` sem cor definida. */
export const useCorDoFormulario = () => useContext(Contexto);

/** Cores de uma opção: a escolhida é cheia na marca (texto e ✓ a 4,5:1) ou, sem marca, a seleção neutra do app. */
export function coresDaOpcao(cores: Pick<Cores, 'superficie' | 'superficie2' | 'sobre' | 'bordaCampo' | 'texto' | 'perigo'>, peca: string | null,
  { marcada, realce = false, erro = false }: { marcada: boolean; realce?: boolean; erro?: boolean }): { fundo: string; borda: string; texto: string } {
  if (marcada) return peca ? { fundo: peca, borda: peca, texto: textoSobre(peca) } : { fundo: cores.sobre, borda: cores.bordaCampo, texto: cores.texto };
  return { fundo: realce ? cores.superficie2 : cores.superficie, borda: erro ? cores.perigo : cores.bordaCampo, texto: cores.texto };
}
