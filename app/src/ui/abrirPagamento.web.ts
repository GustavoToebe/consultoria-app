import { entreAbas } from '../api/cliente';
import { ehFaturaDoAsaas, janelaPorCima } from '../dominio/checkoutTransparente';
import { linkParaAbrir } from '../dominio/links';
import type { BuscarLinkDePagamento, ResultadoDoPagamento, TextosDaEspera } from './abrirPagamentoTipos';

/** A janela da fatura aberta por cima, para o app fechar quando a API confirmar o pagamento. */
let janelaDaFatura: Window | null = null;

/**
 * Fecha a janela da fatura. Só chamar com o pagamento confirmado pela nossa API. Na trava da renovação da sessão: se a janela
 * voltou ao app e está renovando, fechar no meio perderia o cookie novo e derrubaria a sessão. `false` = o navegador não
 * deixou fechar.
 */
export async function fecharPagamento(): Promise<boolean> {
  const janela = janelaDaFatura;
  janelaDaFatura = null;
  if (!janela || janela.closed) return true;
  await entreAbas(async () => janela.close());
  return janela.closed;
}

/**
 * Web: abre o pagamento em outra aba, sem token nem cookie. Tem de ser chamada **dentro do clique**: a aba é aberta na
 * primeira linha, antes de qualquer `await`, senão o navegador bloqueia o pop-up. A aba espera em branco; quando a API
 * devolve o link (só `https`, por `linkParaAbrir`) ela navega para lá. Se a API falhar, a aba é fechada e o erro volta
 * para a tela mostrar.
 *
 * Sem `noopener` (com ele `window.open` devolve `null` e não dá para navegar a aba depois): o `opener` é zerado à mão
 * antes de sair do nosso site, para a página de pagamento não alcançar o app.
 *
 * `porCima` (fatura do Asaas) pede uma janela menor sobre o app; se ela não abrir, vale a aba de sempre. A fatura do Asaas é
 * a única que fica com o `opener`: sem ele o navegador não deixa o app fechar uma janela que está em outro site.
 */
export async function abrirPagamento(buscar: BuscarLinkDePagamento, espera: TextosDaEspera = { titulo: 'Pagamento', texto: 'Abrindo o pagamento...' }, porCima = false): Promise<ResultadoDoPagamento> {
  const janela = porCima
    ? window.open('about:blank', '_blank', janelaPorCima({ x: window.screenX, y: window.screenY, largura: window.outerWidth, altura: window.outerHeight }))
    : null;
  const aba = janela ?? window.open('about:blank', '_blank');
  if (!aba) return 'bloqueada';
  try {
    if (!porCima) aba.opener = null;
    aba.document.title = espera.titulo;
    aba.document.body.textContent = espera.texto;
  } catch {
    // A aba em branco é nossa; se o navegador não deixar escrever nela, ela só fica vazia até a navegação.
  }
  try {
    const { url } = await buscar();
    const seguro = linkParaAbrir(url);
    if (!seguro) {
      aba.close();
      return 'link-invalido';
    }
    if (porCima) {
      if (!ehFaturaDoAsaas(seguro)) aba.opener = null;
      janelaDaFatura = aba;
    }
    aba.location.href = seguro;
    return 'aberta';
  } catch (erro) {
    aba.close();
    throw erro;
  }
}
