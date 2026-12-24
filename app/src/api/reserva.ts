/** Reserva online (E6b): as rotas públicas (sem conta) e as do próprio membro. */
import { requisicao } from './cliente';
import type { Marca } from './tipos';

export interface JanelaDeAtendimento {
  /** 1 = segunda … 7 = domingo. */
  dia: number;
  /** `HH:MM` ou `HH:MM:SS`, no fuso da disponibilidade. */
  inicio: string;
  fim: string;
}

export interface ExcecaoDeAtendimento {
  de: string;
  ate: string;
}

export interface Disponibilidade {
  fuso: string;
  janelas: JanelaDeAtendimento[];
  excecoes: ExcecaoDeAtendimento[];
  versao: number | null;
}

export interface LinkDeReservaCorpo {
  nome: string;
  duracaoMinutos: number;
  intervaloMinutos: number;
  antecedenciaHoras: number;
  diasAFrente: number;
  local: string | null;
  /** Só ao alterar. */
  versao?: number;
}

export interface LinkDeReserva extends Omit<LinkDeReservaCorpo, 'versao'> {
  id: string;
  codigo: string;
  revogado: boolean;
  versao: number;
}

export interface ConfiguracaoDaReserva {
  envioDisponivel: boolean;
  disponibilidade: Disponibilidade;
  links: LinkDeReserva[];
}

export interface PaginaDaReserva {
  marca: Marca;
  profissional: string;
  tipo: string;
  duracaoMinutos: number;
  local: string | null;
  fuso: string;
  /** Só os inícios livres (instantes ISO), sem dizer por que os outros faltam. */
  horarios: string[];
  /** O aviso de privacidade, escrito pelo servidor e gravado com a reserva. */
  ciencia: string;
}

export interface MinhaReserva {
  marca: Marca;
  profissional: string;
  tipo: string;
  local: string | null;
  fuso: string;
  inicio: string;
  fim: string;
  cancelada: boolean;
  podeCancelar: boolean;
  remarcacoesRestantes: number;
  horarios: string[];
  /** Código do link de inscrição da consultoria, quando há um único aberto. */
  inscricao: string | null;
}

const seg = (valor: string) => encodeURIComponent(valor);
const publico = <T>(caminho: string, corpo?: unknown) =>
  requisicao<T>(`/publico/agenda/${caminho}`, { ...(corpo ? { metodo: 'POST', corpo } : {}), semRenovar: true });

// ---- Público ----

export const paginaDaReserva = (codigo: string) => publico<PaginaDaReserva>(seg(codigo));

/** 202: o horário fica separado e o código vai ao e-mail. 409 `HORARIO_INDISPONIVEL`. */
export const pedirReserva = (codigo: string, corpo: {
  inicio: string; nome: string; whatsapp: string; email: string; turnstileToken?: string;
  /** A retenção que este pedido substitui. */
  anterior?: string;
}) => publico<{ reserva: string; validadeMinutos: number }>(seg(codigo), corpo);

/** 400 `CODIGO_INVALIDO`; 409 `HORARIO_INDISPONIVEL` ou `RESERVA_LIMITE`. */
export const confirmarReserva = (codigo: string, corpo: { reserva: string; codigo: string }) =>
  publico<{ credencial: string }>(`${seg(codigo)}/confirmar`, corpo);

export const minhaReserva = (credencial: string) => publico<MinhaReserva>('gerenciar', { credencial });
export const remarcarReserva = (credencial: string, inicio: string) => publico<MinhaReserva>('gerenciar/remarcar', { credencial, inicio });
export const cancelarReserva = (credencial: string) => publico<MinhaReserva>('gerenciar/cancelar', { credencial });

// ---- Membro ----

export const configuracaoDaReserva = () => requisicao<ConfiguracaoDaReserva>('/agenda/reservas');
export const salvarDisponibilidade = (corpo: Disponibilidade) =>
  requisicao<Disponibilidade>('/agenda/reservas/disponibilidade', { metodo: 'PUT', corpo });
export const criarLinkDeReserva = (corpo: LinkDeReservaCorpo) =>
  requisicao<LinkDeReserva>('/agenda/reservas/links', { metodo: 'POST', corpo });
export const alterarLinkDeReserva = (id: string, corpo: LinkDeReservaCorpo) =>
  requisicao<LinkDeReserva>(`/agenda/reservas/links/${seg(id)}`, { metodo: 'PUT', corpo });
export const revogarLinkDeReserva = (id: string) =>
  requisicao<LinkDeReserva>(`/agenda/reservas/links/${seg(id)}/revogar`, { metodo: 'POST' });
