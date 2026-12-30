import { useCallback, useEffect, useRef, useState } from 'react';

import { ANUNCIO_DO_DESAFIO, TEXTO_FALHA_AO_CARREGAR } from '../dominio/verificacaoHumana';
import { ErroPonteDesktop, invocarComandoDesktop, ouvirEventoDesktop } from '../plataforma/ponteDesktop';
import { useTema } from '../tema/TemaProvider';
import { MensagemErro } from './Estados';
import type { PropsVerificacaoHumana } from './verificacaoHumanaTipos';

const EVENTO_INTERACAO = 'overtraining:verificacao-interacao';
/** Altura da caixa do Turnstile. */
const ALTURA = 65;

/** Onde a janela deve ficar, em px CSS, ou `null` se o espaço não está inteiro à mostra (rolado, coberto, outra tela). */
function medir(caixa: HTMLElement) {
  const r = caixa.getBoundingClientRect();
  const aMostra =
    r.width > 2 &&
    r.height > 2 &&
    [
      [r.left + 1, r.top + 1],
      [r.right - 1, r.top + 1],
      [r.left + 1, r.bottom - 1],
      [r.right - 1, r.bottom - 1],
    ].every(([x, y]) => caixa.contains(document.elementFromPoint(x, y)));
  return aMostra ? { x: r.left, y: r.top, largura: r.width, altura: r.height, larguraDaTela: window.innerWidth } : null;
}

/** Comando sem resposta que interesse: falhar aqui não muda a tela (o `resolver` é quem responde). */
function mandar(comando: string, args?: Record<string, unknown>) {
  invocarComandoDesktop(comando, args).catch(() => {});
}

/**
 * Turnstile no Desktop: a origem `tauri.localhost` não é aceita pelo widget, então o desafio roda numa janela sem borda, numa
 * página do site (`desktop/src-tauri/src/verificacao.rs`). Ela fica escondida e nada aparece aqui; só quando a Cloudflare
 * pede interação o espaço abre no cartão e a janela vai para cima dele. O desafio só começa quando
 * `chave` muda depois de montado, o que `useVerificacaoHumana` faz no Desktop quando um envio está esperando o token: nunca
 * sozinha ao abrir a tela ou depois de entrar, e o token é usado assim que chega. Esc desiste. O token vai só a `onToken`,
 * nunca a log.
 */
export function VerificacaoNaJanela({ onToken, chave, aoReconferir, aoFalhar }: PropsVerificacaoHumana) {
  const { modo, cores } = useTema();
  const [aberta, setAberta] = useState(false);
  const [interacao, setInteracao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const chaveAplicada = useRef(chave);
  const espaco = useRef<HTMLDivElement>(null);
  // Lidos na hora de usar: trocar de tema ou de callback com o desafio aberto não o reinicia.
  const atual = useRef({ modo, cores, onToken, aoReconferir, aoFalhar });

  useEffect(() => {
    atual.current = { modo, cores, onToken, aoReconferir, aoFalhar };
  });

  const abrir = useCallback(() => {
    // Enter repetido enquanto o desafio está aberto não muda nada.
    setErro(null);
    setAberta(true);
  }, []);

  useEffect(() => {
    if (chave === chaveAplicada.current) return;
    chaveAplicada.current = chave;
    abrir();
  }, [chave, abrir]);

  useEffect(() => {
    if (!aberta) return;
    let vivo = true;
    let pedido = false;
    let pararDeOuvir = () => {};

    const encerrar = () => {
      setAberta(false);
      setInteracao(false);
    };
    const falhar = (texto: string) => {
      encerrar();
      setErro(texto);
      atual.current.onToken(null);
      atual.current.aoReconferir?.();
      atual.current.aoFalhar?.(true);
    };
    // A pessoa desistiu: solta o botão, sem erro.
    const desistir = () => {
      encerrar();
      atual.current.onToken(null);
      atual.current.aoFalhar?.(true);
      atual.current.aoFalhar?.(false);
      atual.current.aoReconferir?.();
    };
    const aoTeclar = (tecla: KeyboardEvent) => {
      if (tecla.key !== 'Escape') return;
      tecla.preventDefault();
      desistir();
    };
    document.addEventListener('keydown', aoTeclar, true);
    // Recarregar a página não roda a limpeza abaixo: a janela fecha por aqui.
    const aoSairDaPagina = () => mandar('verificacao_humana_cancelar');
    window.addEventListener?.('pagehide', aoSairDaPagina);

    ouvirEventoDesktop(EVENTO_INTERACAO, () => {
      if (vivo) setInteracao(true);
    })
      .then(async (parar) => {
        if (!vivo) {
          parar();
          return;
        }
        pararDeOuvir = parar;
        pedido = true;
        const { modo: tema, cores: paleta } = atual.current;
        const token = await invocarComandoDesktop<string | null>('verificacao_humana_resolver', {
          tema: tema === 'CLARO' ? 'claro' : 'escuro',
          fundo: paleta.superficie,
        });
        pedido = false;
        if (!vivo) return;
        if (token === null) {
          desistir();
          return;
        }
        encerrar();
        atual.current.onToken(token);
      })
      .catch((falha: unknown) => {
        pedido = false;
        if (!vivo) return;
        falhar(falha instanceof ErroPonteDesktop && falha.codigo === 'VERIFICACAO_NAO_CONCLUIDA' ? falha.mensagem : TEXTO_FALHA_AO_CARREGAR);
      });

    return () => {
      vivo = false;
      pararDeOuvir();
      document.removeEventListener('keydown', aoTeclar, true);
      window.removeEventListener?.('pagehide', aoSairDaPagina);
      // Ainda esperando (desmontou ou desistiu): a janela fecha.
      if (pedido) mandar('verificacao_humana_cancelar');
    };
  }, [aberta]);

  // A janela segue o espaço: rolagem, redimensionar, zoom e animação, um quadro por vez, e só avisa quando muda.
  useEffect(() => {
    const caixa = espaco.current;
    if (!interacao || !caixa) return;
    caixa.scrollIntoView({ block: 'nearest' });
    let anterior = '';
    let quadro = 0;
    const acompanhar = () => {
      quadro = requestAnimationFrame(acompanhar);
      const area = medir(caixa);
      const agora = JSON.stringify(area);
      if (agora === anterior) return;
      anterior = agora;
      mandar('verificacao_humana_posicionar', { area });
    };
    acompanhar();
    return () => cancelAnimationFrame(quadro);
  }, [interacao]);

  if (erro) {
    return (
      <MensagemErro
        texto={erro}
        tentarDeNovo={() => {
          aoFalhar?.(false);
          abrir();
        }}
      />
    );
  }
  return (
    <>
      {/* Fora do fluxo (não abre vão no cartão) e sempre montada, para o anúncio ser lido quando a caixa pede interação. */}
      <div aria-live="polite" style={SO_PARA_LEITOR}>{interacao ? ANUNCIO_DO_DESAFIO : ''}</div>
      {interacao ? <div ref={espaco} style={ESPACO} /> : null}
    </>
  );
}

const ESPACO = { width: '100%', height: ALTURA, flexShrink: 0 } as const;
const SO_PARA_LEITOR = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 } as const;
