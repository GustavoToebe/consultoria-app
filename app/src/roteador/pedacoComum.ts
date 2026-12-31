import type { Area } from './areaDaRota';

/** `<meta name="overtraining-pedacos">`, escrita por `scripts/pos-export-pwa.mjs`. Sem ela, o comum já veio no HTML. */
function lerPedacos(): Partial<Record<Area | 'comum', string>> {
  const conteudo = document.querySelector('meta[name="overtraining-pedacos"]')?.getAttribute('content');
  try {
    return conteudo ? (JSON.parse(conteudo) as Partial<Record<Area | 'comum', string>>) : {};
  } catch {
    return {};
  }
}

let comum: Promise<void> | undefined;

function carregarScript(endereco: string): Promise<void> {
  return new Promise((resolver, rejeitar) => {
    const script = document.createElement('script');
    script.src = endereco;
    script.onload = () => resolver();
    script.onerror = () => {
      script.remove();
      rejeitar(new Error('Pedaço comum indisponível.'));
    };
    document.head.appendChild(script);
  });
}

/** O que duas áreas usam. A área só pode rodar depois dele, mas os dois downloads começam juntos. */
export function buscarComum(area: Area): Promise<void> {
  const pedacos = lerPedacos();
  if (!pedacos.comum) return Promise.resolve();
  const daArea = pedacos[area];
  if (daArea) {
    const adiantar = document.createElement('link');
    adiantar.rel = 'preload';
    adiantar.as = 'script';
    adiantar.href = daArea;
    document.head.appendChild(adiantar);
  }
  comum ??= carregarScript(pedacos.comum).catch((erro: unknown) => {
    comum = undefined;
    throw erro;
  });
  return comum;
}
