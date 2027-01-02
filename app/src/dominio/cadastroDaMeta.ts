/**
 * O que a janela do cadastro da Meta (Embedded Signup) avisa por `postMessage`. Só vale o que vem de um endereço https do
 * facebook.com: qualquer página pode mandar mensagem à nossa.
 */
export type AvisoDoCadastro =
  | { tipo: 'pronto'; wabaId: string; phoneNumberId: string | null }
  | { tipo: 'interrompido' };

const ORIGEM_DA_META = /^https:\/\/([a-z0-9-]+\.)*facebook\.com$/;
const NUMERO = /^[0-9]{5,40}$/;

export function lerAvisoDoCadastro(origem: string, dados: unknown): AvisoDoCadastro | null {
  if (!ORIGEM_DA_META.test(origem) || typeof dados !== 'string') return null;
  let aviso: { type?: unknown; event?: unknown; data?: { waba_id?: unknown; phone_number_id?: unknown } } | null;
  try {
    aviso = JSON.parse(dados);
  } catch {
    return null;
  }
  if (aviso?.type !== 'WA_EMBEDDED_SIGNUP') return null;
  const evento = String(aviso.event ?? '');
  // FINISH e FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING (coexistência, que pode não trazer o número).
  if (evento.startsWith('FINISH')) {
    const wabaId = String(aviso.data?.waba_id ?? '');
    const numero = String(aviso.data?.phone_number_id ?? '');
    return NUMERO.test(wabaId) ? { tipo: 'pronto', wabaId, phoneNumberId: NUMERO.test(numero) ? numero : null } : { tipo: 'interrompido' };
  }
  return evento === 'CANCEL' || evento === 'ERROR' ? { tipo: 'interrompido' } : null;
}
