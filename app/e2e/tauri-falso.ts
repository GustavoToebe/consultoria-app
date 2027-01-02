import type { Page } from '@playwright/test';

import { TREINADOR, type RespostasApi } from './api-falsa';

/**
 * O mínimo do Tauri para abrir o treinador como no app de computador (`ehDesktop()`): a sessão, o banco local em memória e a ponte
 * da API, que passa pela API simulada. `desktop-atualizacao.spec.ts` tem o dele, com o estado da atualização. Chame depois de
 * `sessao` e antes de `page.goto`.
 */
export async function simularTauri(page: Page, api: RespostasApi, tema: 'CLARO' | 'ESCURO' = 'CLARO') {
  const login = (api['POST /auth/refresh'] as { corpo: unknown }).corpo;
  await page.addInitScript(({ login: sessaoFalsa, chave, preferencias }) => {
    try { localStorage.setItem(chave, preferencias); } catch { /* quadro de outra origem */ }
    const retornos = new Map<number, (r: unknown) => void>();
    const kv = new Map<string, string>([[chave, preferencias]]);
    const fila = { pendentes: 0, sincronizando: 0, conflitos: 0, erros: 0, estadoGeral: 'sincronizado' };
    let proximo = 1;
    const invocar = async (comando: string, args?: Record<string, unknown>): Promise<unknown> => {
      switch (comando) {
        case 'plugin:event|listen': return proximo++;
        case 'sessao_renovar': return { situacao: 'renovada', sessao: sessaoFalsa };
        case 'sessao_requisicao_api': {
          const e = args?.entrada as { caminho: string; metodo: string; corpoJson?: unknown };
          const r = await fetch(`/api${e.caminho}`, {
            method: e.metodo, headers: { 'Content-Type': 'application/json' }, body: e.corpoJson === undefined ? undefined : JSON.stringify(e.corpoJson),
          }).catch(() => null);
          // Sem rede o Rust responde com status 0, não com exceção.
          if (!r) return { status: 0, ok: false, sessaoEncerrada: false, trocaDeUsuario: false };
          const texto = await r.text();
          return { status: r.status, ok: r.ok, corpoJson: texto ? JSON.parse(texto) : undefined, sessaoEncerrada: false, trocaDeUsuario: false };
        }
        case 'obter_info_ambiente':
          return { versaoApp: '0.1.0', sistemaOperacional: 'windows', arquitetura: 'x86_64', ambiente: 'producao', urlApi: '', emDesenvolvimento: false };
        case 'banco_abrir_conta': return { ambiente: 'producao', computadorCompartilhado: false, versaoEsquema: 1, resumoFila: fila };
        case 'banco_kv_ler': return kv.get(args?.chave as string) ?? null;
        case 'banco_kv_gravar': kv.set(args?.chave as string, args?.valor as string); return null;
        case 'banco_kv_listar_chaves': return [...kv.keys()];
        case 'banco_fila_listar': case 'banco_rascunho_listar': return [];
        case 'banco_fila_resumo': case 'banco_fila_atualizar_estado': return fila;
        case 'adquirir_lock_edicao': return { adquirido: true, janelaDona: 'main' };
        case 'atualizacao_estado': case 'atualizacao_verificar': return { fase: 'ociosa', versaoAtual: '0.1.0', canal: 'estavel', instalarAoSair: false };
        default: return null;
      }
    };
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
        invoke: invocar,
        transformCallback: (f: (r: unknown) => void) => { retornos.set(proximo, f); return proximo++; },
        unregisterCallback: (id: number) => retornos.delete(id),
      },
    });
  }, { login, chave: `treinos:${TREINADOR.id}:preferencias`, preferencias: JSON.stringify({ tema }) });
}
