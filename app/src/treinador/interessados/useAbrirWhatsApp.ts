import { Linking } from 'react-native';

import type { InscricaoResumo } from '../../api/inscricoesTipos';
import { mensagemPreparada } from '../../api/rotas';
import { estaAberta, linkDoWhatsApp } from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';

/**
 * Abre a conversa no WhatsApp (fila, detalhe, Lista e Kanban). O app não envia nada: só registra no histórico que o WhatsApp foi
 * aberto e chama `perguntar` ("Como foi?"), que já está na tela quando a pessoa volta. Fora do atendimento ou para quem só
 * lê, apenas abre.
 */
export function useAbrirWhatsApp() {
  const { avisar } = useAviso();
  const { pode } = useSessao();
  return (i: Pick<InscricaoResumo, 'id' | 'whatsapp' | 'situacao'>, perguntar: () => void) => {
    const link = linkDoWhatsApp(i.whatsapp);
    if (!link) return;
    Linking.openURL(link).then(() => {
      if (!estaAberta(i.situacao) || !pode('INSCRICAO_ALTERAR')) return;
      void mensagemPreparada(i.id, null, 'WHATSAPP_ABERTO')
        .catch(() => avisar('O WhatsApp foi aberto, mas não deu para registrar no histórico.', 'atencao'))
        .then(perguntar);
    }, () => avisar('Não foi possível abrir o WhatsApp neste aparelho.', 'perigo'));
  };
}
