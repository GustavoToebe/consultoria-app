import * as WebBrowser from 'expo-web-browser';
import { Linking, Platform } from 'react-native';

import { linkParaAbrir } from '../dominio/links';
import type { BuscarLinkDePagamento, ResultadoDoPagamento, TextosDaEspera } from './abrirPagamentoTipos';

/**
 * Fecha a página de pagamento aberta por cima, com o pagamento já confirmado pela API. Só o iOS deixa; no Android a pessoa já
 * saiu dela para voltar ao app, então não há o que avisar.
 */
export async function fecharPagamento(): Promise<boolean> {
  if (Platform.OS === 'ios') await Promise.resolve(WebBrowser.dismissBrowser()).catch(() => undefined);
  return true;
}

/**
 * Celular (Android e iOS): só é chamada quando a chave da plataforma está ligada (`pagarPermitidoNaPlataforma`); sem ela
 * a tela nem mostra o botão. Pede o link à API, confere que é `https` seguro (`linkParaAbrir`, a mesma regra da web) e o
 * abre no navegador do aparelho, fora do app e sem token. A baixa vem do servidor; a lista recarrega quando o app volta
 * ao primeiro plano. A web tem o `abrirPagamento.web.ts`.
 *
 * `porCima` (fatura do Asaas) usa o navegador do sistema por cima do app (`expo-web-browser`); se ele não abrir, vale o
 * navegador do aparelho. No iOS a promessa só termina quando a pessoa fecha.
 */
export async function abrirPagamento(buscar: BuscarLinkDePagamento, _espera?: TextosDaEspera, porCima = false): Promise<ResultadoDoPagamento> {
  const { url } = await buscar();
  const seguro = linkParaAbrir(url);
  if (!seguro) return 'link-invalido';
  if (porCima) {
    try {
      await WebBrowser.openBrowserAsync(seguro);
      return 'aberta';
    } catch {
      // Sem o navegador por cima, segue o caminho de sempre.
    }
  }
  try {
    await Linking.openURL(seguro);
    return 'aberta';
  } catch {
    return 'indisponivel';
  }
}
