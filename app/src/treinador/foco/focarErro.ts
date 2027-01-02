import { Platform } from 'react-native';

/** Leva o foco ao primeiro alvo (padrão: campo com erro) do formulário marcado com `data-formulario-do-foco`, depois de o erro aparecer. */
export function focarErro(alvo = '[aria-invalid="true"]') {
  if (Platform.OS === 'web') setTimeout(() => document.querySelector<HTMLElement>(`[data-formulario-do-foco] ${alvo}`)?.focus(), 0);
}
export const FORMULARIO = { dataSet: { formularioDoFoco: '' } } as object;
