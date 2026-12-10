import { listarLayoutsAtivos, type LayoutDeEnvio } from '../../api/layouts';
import type { TipoEnvio, TipoLayout } from '../../dominio/tagsDeLayout';
import { useCarregar } from '../../ui/useCarregar';

export interface EstadoLayoutsAtivos {
  layouts: readonly LayoutDeEnvio[];
  padrao: LayoutDeEnvio | null;
  /**
   * A lista ainda não chegou: `padrao` nulo aqui não quer dizer "sem layout". Quem monta a mensagem espera (ou desabilita a
   * ação) enquanto for `true`. Opcional para não quebrar quem simula o hook nos testes.
   */
  carregando?: boolean;
}

/**
 * Busca os layouts ativos de um `(tipoLayout, tipoEnvio)` com falha silenciosa (offline, teste sem rede): erro = lista
 * vazia, sem travar o ponto de envio. `ativo` falso não busca.
 */
export function useLayoutsAtivos(
  tipoLayout: TipoLayout,
  tipoEnvio: TipoEnvio = 'WHATSAPP',
  ativo = true,
): EstadoLayoutsAtivos {
  const carga = useCarregar<readonly LayoutDeEnvio[]>(
    ativo ? `layouts-ativos:${tipoLayout}:${tipoEnvio}` : null,
    // `Promise.resolve().then`: um erro síncrono da chamada (API simulada sem a função) vira rejeição, não derruba quem usa.
    () => Promise.resolve().then(() => listarLayoutsAtivos(tipoLayout, tipoEnvio)).then((l) => (Array.isArray(l) ? l : [])),
  );
  // Dados de outro tipo (a chave acabou de mudar) não servem: o "Dar parabéns" mandaria o texto do tipo anterior.
  const layouts = carga.dadosDeOutraChave || carga.erro ? [] : (carga.dados ?? []);
  const padrao = layouts.find((l) => l.padrao) ?? layouts[0] ?? null;
  return { layouts, padrao, carregando: carga.carregando };
}
