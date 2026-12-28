import { useCallback, useEffect, useRef, useState } from 'react';

import { TEXTO_FALHA_AO_CARREGAR } from '../dominio/verificacaoHumana';
import { ErroPonteDesktop, invocarComandoDesktop } from '../plataforma/ponteDesktop';
import { useTema } from '../tema/TemaProvider';
import { MensagemErro } from './Estados';
import { Texto } from './Texto';
import type { PropsVerificacaoHumana } from './verificacaoHumanaTipos';

/**
 * Turnstile no Desktop: a origem `tauri.localhost` não é aceita pelo widget, então o desafio abre numa janela própria, numa
 * página do site (`desktop/src-tauri/src/verificacao.rs`). A janela só abre quando `chave` muda depois de montado, o que
 * `useVerificacaoHumana` faz no Desktop quando um envio está esperando o token: nunca sozinha ao abrir a tela ou depois de
 * entrar, e o token é usado assim que chega. O token vai só a `onToken`, nunca a log.
 */
export function VerificacaoNaJanela({ onToken, chave, aoReconferir, aoFalhar }: PropsVerificacaoHumana) {
  const { modo } = useTema();
  const [aberta, setAberta] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const chaveAplicada = useRef(chave);
  const esperando = useRef(false);
  const montado = useRef(true);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  const abrir = useCallback(() => {
    // Enter repetido enquanto a janela está aberta não abre outra.
    if (esperando.current) return;
    esperando.current = true;
    setErro(null);
    setAberta(true);
    invocarComandoDesktop<string>('verificacao_humana_resolver', { tema: modo === 'CLARO' ? 'claro' : 'escuro' }).then(
      (token) => {
        esperando.current = false;
        if (!montado.current) return;
        setAberta(false);
        onToken(token);
      },
      (falha: unknown) => {
        esperando.current = false;
        if (!montado.current) return;
        setAberta(false);
        setErro(falha instanceof ErroPonteDesktop && falha.codigo === 'VERIFICACAO_NAO_CONCLUIDA' ? falha.mensagem : TEXTO_FALHA_AO_CARREGAR);
        onToken(null);
        aoReconferir?.();
        aoFalhar?.(true);
      },
    );
  }, [modo, onToken, aoReconferir, aoFalhar]);

  useEffect(() => {
    if (chave === chaveAplicada.current) return;
    chaveAplicada.current = chave;
    abrir();
  }, [chave, abrir]);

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
  return aberta ? (
    <Texto variante="suave" accessibilityLiveRegion="polite">
      Confirme que você é uma pessoa na janela que abriu.
    </Texto>
  ) : null;
}
