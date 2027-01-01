import { linkParaFalarComOTreinador } from '../dominio/contatoDaConsultoria';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { useAviso } from '../ui/Aviso';
import { IconeBotao } from '../ui/IconeBotao';
import { IconeWhatsApp } from '../ui/IconeWhatsApp';

/**
 * Abre a conversa do aluno no WhatsApp (`wa.me/<DDI e número>`, fora do app, sem token e sem texto pronto; o número é o de
 * `linkParaFalarComOTreinador`). Telefone ausente ou que não vira número de WhatsApp: o botão não aparece.
 */
export function BotaoDoWhatsApp({ telefone, rotulo, dica, compacto }: {
  telefone: string | null | undefined; rotulo: string; dica?: string; compacto?: boolean;
}) {
  const { avisar } = useAviso();
  const link = linkParaFalarComOTreinador(telefone);
  if (!link) return null;
  return (
    <IconeBotao Icone={IconeWhatsApp} moldura compacto={compacto} rotulo={rotulo} dica={dica}
      aoTocar={() => { void abrirLinkExterno(link).then((ok) => { if (!ok) avisar('Não foi possível abrir o WhatsApp. Copie o telefone e chame pelo aplicativo.', 'perigo'); }); }} />
  );
}
