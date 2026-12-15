import { ESCURO } from '../../../tema/tokens';

/** Cor da tarja nos pixels e na prévia: o fundo do tema escuro, opaco (não depende do tema da pessoa). */
export const COR_DA_TARJA = ESCURO.fundo;

export type RespostaDoPintor =
  | { tipo: 'pronto' }
  | { tipo: 'pintada'; id: string; base64: string }
  | { tipo: 'falhou'; id: string };

/**
 * Página do WebView que pinta as tarjas (celular). Sem rede: a CSP só deixa o script da própria página e imagens
 * `data:`; a foto chega e volta pela mensagem. `window.pintar({id, base64, retangulos, cor})` desenha a foto num canvas do
 * tamanho dela, pinta os retângulos (px inteiros, opacos) e devolve o JPEG (o canvas não grava EXIF).
 */
export function htmlDoPintor(): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'">
</head><body><canvas id="c" width="1" height="1"></canvas><script>
(function () {
  var enviar = function (m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); };
  window.pintar = function (p) {
    var img = new Image();
    img.onload = function () {
      try {
        var c = document.getElementById('c');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        ctx.fillStyle = p.cor;
        for (var i = 0; i < p.retangulos.length; i++) {
          var r = p.retangulos[i];
          ctx.fillRect(r.x, r.y, r.largura, r.altura);
        }
        var url = c.toDataURL('image/jpeg', 0.95);
        c.width = 1;
        c.height = 1;
        enviar({ tipo: 'pintada', id: p.id, base64: url.slice(url.indexOf(',') + 1) });
      } catch (e) {
        enviar({ tipo: 'falhou', id: p.id });
      }
    };
    img.onerror = function () { enviar({ tipo: 'falhou', id: p.id }); };
    img.src = 'data:image/jpeg;base64,' + p.base64;
  };
  enviar({ tipo: 'pronto' });
})();
</script></body></html>`;
}

/** Lê a mensagem da página; qualquer outra coisa é ignorada. */
export function lerRespostaDoPintor(dados: string): RespostaDoPintor | null {
  try {
    const m: unknown = JSON.parse(dados);
    if (!m || typeof m !== 'object' || !('tipo' in m)) return null;
    if (m.tipo === 'pronto') return { tipo: 'pronto' };
    if (!('id' in m) || typeof m.id !== 'string') return null;
    if (m.tipo === 'falhou') return { tipo: 'falhou', id: m.id };
    if (m.tipo === 'pintada' && 'base64' in m && typeof m.base64 === 'string' && m.base64) return { tipo: 'pintada', id: m.id, base64: m.base64 };
    return null;
  } catch {
    return null;
  }
}
