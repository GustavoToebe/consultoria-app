import { Linking } from 'react-native';

import { linkDoWhatsApp } from '../../dominio/inscricoes';
import { useAviso } from '../../ui/Aviso';

/** Abre a conversa no WhatsApp (detalhe, Lista e Kanban). Só abre: nada é enviado nem registrado. */
export function useAbrirWhatsApp() {
  const { avisar } = useAviso();
  return (whatsapp: string) => {
    const link = linkDoWhatsApp(whatsapp);
    if (link) Linking.openURL(link).catch(() => avisar('Não foi possível abrir o WhatsApp neste aparelho.', 'perigo'));
  };
}
