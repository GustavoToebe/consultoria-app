import type { ContatoDoPdf } from '../pdf/secoes';
import { useSessao } from '../sessao/SessaoProvider';

/** WhatsApp e redes da consultoria para o rodapé dos PDFs que o aluno baixa: o que a sessão dele já traz, também sem internet. */
export function useContatoDoPdf(): ContatoDoPdf {
  const { whatsappDaConsultoria, redesSociaisDaConsultoria } = useSessao();
  return { whatsapp: whatsappDaConsultoria, redes: redesSociaisDaConsultoria };
}
