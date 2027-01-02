import { linkParaFalarComOTreinador } from '../dominio/contatoDaConsultoria';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { useAviso } from '../ui/Aviso';
import { IconeBotao } from '../ui/IconeBotao';
import { IconeWhatsApp } from '../ui/IconeWhatsApp';
import { useAbrirNasMensagens } from './mensagens/abrirPeloCadastro';

/**
 * Abre a conversa do aluno no WhatsApp (`wa.me/<DDI e número>`, fora do app, sem token e sem texto pronto; o número é o de
 * `linkParaFalarComOTreinador`). Telefone ausente ou que não vira número de WhatsApp: o botão não aparece. Com `alunoId` e as
 * Mensagens ligadas, abre a conversa dentro do app.
 */
export function BotaoDoWhatsApp({ telefone, rotulo, dica, compacto, alunoId }: {
  telefone: string | null | undefined; rotulo: string; dica?: string; compacto?: boolean; alunoId?: string;
}) {
  const { avisar } = useAviso();
  const nasMensagens = useAbrirNasMensagens();
  const link = linkParaFalarComOTreinador(telefone);
  if (!link) return null;
  const fora = () => { void abrirLinkExterno(link).then((ok) => { if (!ok) avisar('Não foi possível abrir o WhatsApp. Copie o telefone e chame pelo aplicativo.', 'perigo'); }); };
  return (
    <IconeBotao Icone={IconeWhatsApp} moldura compacto={compacto} rotulo={rotulo} dica={dica}
      aoTocar={alunoId && nasMensagens ? () => nasMensagens({ cadastro: { alunoId }, fora }) : fora} />
  );
}
