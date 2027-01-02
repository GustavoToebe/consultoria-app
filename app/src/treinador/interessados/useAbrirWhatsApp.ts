import { Linking } from 'react-native';

import type { InscricaoResumo } from '../../api/inscricoesTipos';
import { mensagemPreparada } from '../../api/rotas';
import { estaAberta, linkDoWhatsApp } from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { useAbrirNasMensagens } from '../mensagens/abrirPeloCadastro';

/**
 * Abre a conversa no WhatsApp (fila, detalhe, Lista e Kanban). O app não envia nada: só registra no histórico que o WhatsApp foi
 * aberto e chama `perguntar` ("Como foi?"), que já está na tela quando a pessoa volta. Fora do atendimento ou para quem só
 * lê, apenas abre. Com as Mensagens ligadas, a conversa abre dentro do app (sem "Como foi?": a resposta fica na própria
 * conversa); sem conversa lá, as Mensagens oferecem o WhatsApp, com o registro no histórico e sem "Como foi?". `aoSair` fecha a folha de quem chama.
 */
export function useAbrirWhatsApp() {
  const { avisar } = useAviso();
  const { pode } = useSessao();
  const nasMensagens = useAbrirNasMensagens();
  return (i: Pick<InscricaoResumo, 'id' | 'whatsapp' | 'situacao'>, perguntar: () => void, aoSair?: () => void) => {
    const link = linkDoWhatsApp(i.whatsapp);
    if (!link) return;
    const registra = estaAberta(i.situacao) && pode('INSCRICAO_ALTERAR');
    const registrar = (aviso: string) => mensagemPreparada(i.id, null, 'WHATSAPP_ABERTO').then(() => {}, () => avisar(aviso, 'atencao'));
    const fora = (depois?: () => void) => {
      Linking.openURL(link).then(() => {
        if (registra) void registrar('O WhatsApp foi aberto, mas não deu para registrar no histórico.').then(depois);
      }, () => avisar('Não foi possível abrir o WhatsApp neste aparelho.', 'perigo'));
    };
    if (!nasMensagens) { fora(perguntar); return; }
    aoSair?.();
    nasMensagens({
      // Daqui em diante quem chamou ficou para trás: a folha do "Como foi?" não aparece por cima das Mensagens.
      cadastro: { inscricaoId: i.id }, fora: () => fora(),
      aoAbrirAqui: registra ? () => { void registrar('A conversa abriu, mas não deu para registrar no histórico.'); } : undefined,
    });
  };
}
