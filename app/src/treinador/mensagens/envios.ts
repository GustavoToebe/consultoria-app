import { useSyncExternalStore } from 'react';

import { ErroApi } from '../../api/cliente';
import { enviarMensagemDoWhatsApp } from '../../api/rotas';
import type { MensagemDaConversa } from '../../api/tipos';
import { devolverAoRascunho, type EnvioNoAparelho } from '../../dominio/mensagens';
import { aoConfirmarNaSessao, gravarNaSessao, lerDaSessao, lerNaVersao, marcaDaSessao, useVersaoDaSessao } from '../../ui/cacheDaSessao';

/**
 * Rascunho e envios sem resposta de cada conversa, só na memória da sessão (somem ao sair da conta e ao recarregar): trocar de
 * conversa ou de tela não perde o que foi digitado nem o que ainda não saiu.
 */
const CHAVE_DOS_RASCUNHOS = 'mensagens:rascunhos';
const chaveDosEnvios = (conversaId: string) => `mensagens:envios:${conversaId}`;

const ouvintes = new Set<() => void>();
const inscrever = (ouvir: () => void) => {
  ouvintes.add(ouvir);
  return () => { ouvintes.delete(ouvir); };
};
const lerRascunho = (conversaId: string) => lerDaSessao<Map<string, string>>(CHAVE_DOS_RASCUNHOS)?.get(conversaId) ?? '';

/**
 * O texto digitado tem um dono só, aqui: a conversa pode remontar (desarquivar, girar o tablet) sem perdê-lo. O mapa mora no cache
 * da sessão para sumir com ela, mas avisa por conta própria: digitar não redesenha quem lê o resto do cache (menu, contadores).
 */
export const useRascunho = (conversaId: string) => {
  const ler = () => lerRascunho(conversaId);
  return useSyncExternalStore(inscrever, ler, ler);
};
export function guardarRascunho(conversaId: string, texto: string): void {
  let rascunhos = lerDaSessao<Map<string, string>>(CHAVE_DOS_RASCUNHOS);
  if (!rascunhos) gravarNaSessao(CHAVE_DOS_RASCUNHOS, rascunhos = new Map());
  if (texto) rascunhos.set(conversaId, texto);
  else rascunhos.delete(conversaId);
  for (const ouvir of ouvintes) ouvir();
}

const NENHUM: EnvioNoAparelho[] = [];
export function useEnvios(conversaId: string): EnvioNoAparelho[] {
  return lerNaVersao<EnvioNoAparelho[]>(chaveDosEnvios(conversaId), useVersaoDaSessao()) ?? NENHUM;
}

/** O servidor recusou esta mensagem: repetir igual não adianta. Sem resposta, demora e falha dele (5xx) valem nova tentativa. */
const recusada = (e: unknown) => e instanceof ErroApi && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;

export type FimDoEnvio = { mensagem: MensagemDaConversa } | { recusa: unknown };

/** Uma mensagem de cada vez: duas seguidas chegam na ordem em que foram escritas. */
let fila: Promise<void> = Promise.resolve();

/** Envia (ou tenta de novo, com o mesmo `idDoAparelho`: a API não duplica). Recusado, o texto volta ao campo; sem resposta, o envio fica guardado como falho. */
export function enviarNaFila(conversaId: string, envio: EnvioNoAparelho, aoTerminar: (fim: FimDoEnvio) => void): void {
  const mudar = aoConfirmarNaSessao((trocar: (envios: EnvioNoAparelho[]) => EnvioNoAparelho[]) => {
    gravarNaSessao(chaveDosEnvios(conversaId), trocar(lerDaSessao<EnvioNoAparelho[]>(chaveDosEnvios(conversaId)) ?? []));
  });
  // A recusa que chega depois de sair da conta não devolve o texto para a memória da próxima.
  const devolver = aoConfirmarNaSessao((texto: string) => guardarRascunho(conversaId, devolverAoRascunho(texto, lerRascunho(conversaId))));
  const semEste = (envios: EnvioNoAparelho[]) => envios.filter((e) => e.idDoAparelho !== envio.idDoAparelho);
  mudar((envios) => [...semEste(envios), { ...envio, falhou: false }]);
  const mesmaSessao = marcaDaSessao();
  fila = fila.then(async () => {
    // Saiu da conta enquanto esperava a vez: o POST sairia com o token de quem entrou depois.
    if (!mesmaSessao()) return;
    try {
      const mensagem = await enviarMensagemDoWhatsApp(conversaId, { idDoAparelho: envio.idDoAparelho, texto: envio.texto });
      aoTerminar({ mensagem });
      mudar(semEste);
    } catch (e) {
      if (recusada(e)) {
        mudar(semEste);
        devolver(envio.texto);
        aoTerminar({ recusa: e });
      } else mudar((envios) => envios.map((x) => (x.idDoAparelho === envio.idDoAparelho ? { ...x, falhou: true } : x)));
    }
  });
}
