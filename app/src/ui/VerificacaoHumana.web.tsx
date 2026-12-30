import { useEffect, useRef, useState } from 'react';

import {
  ANUNCIO_DO_DESAFIO,
  reagirAoWidget,
  siteKeyValida,
  TEXTO_FALHA_AO_CARREGAR,
  URL_DO_SCRIPT_TURNSTILE,
  type MensagemDoWidget,
} from '../dominio/verificacaoHumana';
import { ehAndroid, oferecerOutroNavegador } from '../dominio/navegadorEmbutido';
import { ehDesktop } from '../plataforma/ambiente';
import { useTema } from '../tema/TemaProvider';
import { AbraNoNavegador } from './AbraNoNavegador';
import { MensagemErro } from './Estados';
import { VerificacaoNaJanela } from './VerificacaoNaJanela';
import type { PropsVerificacaoHumana } from './verificacaoHumanaTipos';

interface TurnstileApi {
  render: (container: HTMLElement, opcoes: Record<string, unknown>) => string | undefined;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
}

const ATRIBUTO_DO_SCRIPT = 'data-turnstile-api';

function api(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
}

let promessaDoScript: Promise<TurnstileApi> | null = null;

/** Carrega o `api.js` do Turnstile uma vez só (a mesma promessa para todos); falha não fica guardada e a tag some, para tentar de novo. */
function carregarScript(): Promise<TurnstileApi> {
  const pronta = api();
  if (pronta) return Promise.resolve(pronta);
  if (promessaDoScript) return promessaDoScript;
  const promessa = new Promise<TurnstileApi>((resolver, rejeitar) => {
    let tag = document.querySelector<HTMLScriptElement>(`script[${ATRIBUTO_DO_SCRIPT}]`);
    if (!tag) {
      tag = document.createElement('script');
      tag.src = URL_DO_SCRIPT_TURNSTILE;
      tag.async = true;
      tag.defer = true;
      tag.setAttribute(ATRIBUTO_DO_SCRIPT, '');
      document.head.appendChild(tag);
    }
    const script = tag;
    script.addEventListener('load', () => {
      const carregada = api();
      if (carregada) {
        resolver(carregada);
      } else {
        script.remove();
        rejeitar(new Error('turnstile indisponível'));
      }
    });
    script.addEventListener('error', () => {
      script.remove();
      rejeitar(new Error('script do turnstile não carregou'));
    });
  });
  promessaDoScript = promessa;
  promessa.catch(() => {
    if (promessaDoScript === promessa) promessaDoScript = null;
  });
  return promessa;
}

/** Na web do navegador, o widget na própria página; no Desktop, numa janela sem borda sobre o cartão (`VerificacaoNaJanela`). */
export function VerificacaoHumana(props: PropsVerificacaoHumana) {
  return ehDesktop() ? <VerificacaoNaJanela {...props} /> : <WidgetNaPagina {...props} />;
}

/**
 * Widget do Turnstile na web: script da Cloudflare injetado uma vez, `render` explícito e `remove` ao desmontar. O tema
 * acompanha o do app (muda o tema, o widget é desenhado de novo). O token vai só a `onToken`, nunca a log. Com
 * `interaction-only` o quadro quase sempre fica escondido: a caixa sai do fluxo (não abre vão no `gap` do cartão) e só volta
 * quando o que a Cloudflare desenhou ganha altura (ResizeObserver), com um anúncio educado ao leitor de tela.
 */
function WidgetNaPagina({ siteKey, onToken, chave, aoReconferir, aoFalhar }: PropsVerificacaoHumana) {
  const { modo } = useTema();
  const tema = modo === 'CLARO' ? 'light' : 'dark';
  const chaveValida = siteKeyValida(siteKey);
  const container = useRef<HTMLDivElement>(null);
  const aoToken = useRef(onToken);
  const widget = useRef<string | null>(null);
  const falhasSeguidas = useRef(0);
  const chaveAplicada = useRef(chave);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [visivel, setVisivel] = useState(false);

  const aoReconferirAtual = useRef(aoReconferir);
  const aoFalharAtual = useRef(aoFalhar);

  useEffect(() => {
    aoToken.current = onToken;
    aoReconferirAtual.current = aoReconferir;
    aoFalharAtual.current = aoFalhar;
  });

  // Desistiu: confere a configuração de novo (se a verificação foi desligada, a tela solta o botão).
  useEffect(() => {
    aoFalharAtual.current?.(falhou || !chaveValida);
    if (falhou) aoReconferirAtual.current?.();
  }, [falhou, chaveValida]);

  // O quadro só ocupa espaço quando a Cloudflare desenha algo com altura (desafio, ou erro antes de renovar).
  useEffect(() => {
    const caixa = container.current;
    if (!caixa || typeof ResizeObserver === 'undefined') return undefined;
    const medir = () => setVisivel(caixa.getBoundingClientRect().height > 0);
    const observador = new ResizeObserver(medir);
    observador.observe(caixa);
    medir();
    return () => observador.disconnect();
  }, [falhou, chaveValida]);

  useEffect(() => {
    if (!chaveValida) {
      aoToken.current(null);
      return;
    }
    if (falhou) return;
    let cancelado = false;
    let id: string | null = null;
    let espera: ReturnType<typeof setTimeout> | null = null;

    const tratar = (mensagem: MensagemDoWidget) => {
      // Callback atrasado de um widget que já saiu da tela não mexe no token da tela.
      if (cancelado) return;
      const reacao = reagirAoWidget(mensagem, falhasSeguidas.current);
      falhasSeguidas.current = reacao.falhas;
      if (reacao.token !== undefined) aoToken.current(reacao.token);
      if (reacao.falhou) setFalhou(true);
      if (reacao.renovar) {
        espera = setTimeout(() => {
          espera = null;
          if (!cancelado && id !== null) api()?.reset(id);
        }, reacao.atrasoMs);
      }
    };

    carregarScript().then(
      (turnstile) => {
        if (cancelado || !container.current) return;
        aoToken.current(null);
        id =
          turnstile.render(container.current, {
            sitekey: siteKey,
            theme: tema,
            size: 'flexible',
            // O quadro só aparece quando a Cloudflare pede interação; no resto, o token chega sem nada na tela.
            appearance: 'interaction-only',
            language: 'pt-br',
            retry: 'never',
            'refresh-expired': 'manual',
            'refresh-timeout': 'manual',
            callback: (token: unknown) => {
              if (typeof token === 'string' && token.length > 0) tratar({ tipo: 'token', token });
            },
            'expired-callback': () => tratar({ tipo: 'expirou' }),
            'timeout-callback': () => tratar({ tipo: 'expirou' }),
            'error-callback': () => {
              tratar({ tipo: 'erro' });
              return true;
            },
          }) ?? null;
        widget.current = id;
        if (id === null) {
          aoToken.current(null);
          setFalhou(true);
        }
      },
      () => {
        if (cancelado) return;
        aoToken.current(null);
        setFalhou(true);
      },
    );

    return () => {
      cancelado = true;
      if (espera !== null) clearTimeout(espera);
      if (id !== null) {
        try {
          api()?.remove(id);
        } catch {
          // O widget já tinha saído da página.
        }
        if (widget.current === id) widget.current = null;
      }
    };
  }, [chaveValida, siteKey, tema, tentativa, falhou]);

  // Depois de cada envio a tela muda `chave`: o token foi gasto, desafio novo.
  useEffect(() => {
    if (chave === chaveAplicada.current) return;
    chaveAplicada.current = chave;
    falhasSeguidas.current = 0;
    if (widget.current !== null) api()?.reset(widget.current);
  }, [chave]);

  const tentarDeNovo = () => {
    aoReconferir?.();
    falhasSeguidas.current = 0;
    setFalhou(false);
    setTentativa((n) => n + 1);
  };

  if (!chaveValida) {
    return <MensagemErro texto={TEXTO_FALHA_AO_CARREGAR} />;
  }
  if (falhou) {
    // Navegador de dentro de outro app (ou Android): o Turnstile costuma falhar ali; oferece copiar o link e abrir no Chrome.
    const userAgent = navigator.userAgent;
    if (oferecerOutroNavegador(userAgent)) return <AbraNoNavegador android={ehAndroid(userAgent)} tentarDeNovo={tentarDeNovo} />;
    return <MensagemErro texto={TEXTO_FALHA_AO_CARREGAR} tentarDeNovo={tentarDeNovo} />;
  }
  // A região viva fica fora da caixa escondida (aria-hidden), sempre montada, para o anúncio ser lido quando o quadro aparece.
  return (
    <>
      <div aria-live="polite" style={SO_PARA_LEITOR}>{visivel ? ANUNCIO_DO_DESAFIO : ''}</div>
      {/* `inert`: escondido, o iframe sai também do Tab (o script continua rodando). */}
      <div style={visivel ? ESTILO_VISIVEL : ESTILO_ESCONDIDO} aria-hidden={visivel ? undefined : true} inert={!visivel}>
        <div ref={container} style={{ width: '100%' }} />
      </div>
    </>
  );
}

const ESTILO_VISIVEL = { width: '100%', position: 'relative' } as const;
const ESTILO_ESCONDIDO = { position: 'absolute', left: 0, right: 0, top: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' } as const;
const SO_PARA_LEITOR = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 } as const;
