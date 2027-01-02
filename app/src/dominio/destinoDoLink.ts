import type { Papel } from '../api/tipos';

/**
 * O "Escolher plano" do e-mail do fim do teste abre `/treinador/minha-conta?de=aviso`. Quem ainda não entrou passa pela entrada e,
 * depois do login, vai aos planos em vez do Início. Só esta rota, nunca um endereço livre vindo do link.
 */
export const ROTA_DOS_PLANOS = '/treinador/minha-conta';

export const ehLinkDosPlanos = (endereco: { pathname?: string; search?: string } | undefined): boolean =>
  endereco?.pathname === ROTA_DOS_PLANOS && new URLSearchParams(endereco.search).get('de') === 'aviso';

// Lido ao carregar o módulo (o layout raiz o importa): o endereço com que o app abriu, antes de a guarda mandar para a entrada.
let pendente = ehLinkDosPlanos(typeof window === 'undefined' ? undefined : window.location);

export const destinoDoLink = (papel: Papel): typeof ROTA_DOS_PLANOS | null =>
  pendente && papel === 'TREINADOR' ? ROTA_DOS_PLANOS : null;

/** A área do treinador abriu com sessão: o link já cumpriu o papel. */
export const esquecerDestinoDoLink = (): void => {
  pendente = false;
};
