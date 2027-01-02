/**
 * O cadastro do número pela Meta (Embedded Signup), na web. O script da Meta só é carregado quando o Administrador toca para
 * conectar. A CSP do proxy precisa liberar o endereço dele (passo do dono); bloqueado, a tela diz que não abriu.
 */
import { lerAvisoDoCadastro } from '../dominio/cadastroDaMeta';
import { ehDesktop } from '../plataforma/ambiente';
import type { ResultadoDoCadastro } from './cadastroDaMetaTipos';

interface Sdk {
  init: (opcoes: Record<string, unknown>) => void;
  login: (resposta: (r: { authResponse?: { code?: string } | null }) => void, opcoes: Record<string, unknown>) => void;
}

const URL_DO_SDK = 'https://connect.facebook.net/en_US/sdk.js';
/** A mesma versão da Graph API que o servidor usa. */
const VERSAO = 'v23.0';
const NAO_ABRIU = 'Não deu para abrir a janela da Meta. Confira a internet e os bloqueadores do navegador e tente de novo.';

const sdk = () => (window as unknown as { FB?: Sdk }).FB;

export const podeCadastrarAqui = (): boolean => !ehDesktop();

export function prepararCadastro(appId: string): Promise<void> {
  const iniciar = (fb: Sdk) => fb.init({ appId, autoLogAppEvents: false, xfbml: false, version: VERSAO });
  const pronto = sdk();
  if (pronto) {
    iniciar(pronto);
    return Promise.resolve();
  }
  return new Promise((resolver, rejeitar) => {
    const script = document.createElement('script');
    const falhou = () => {
      script.remove();
      rejeitar(new Error(NAO_ABRIU));
    };
    script.src = URL_DO_SDK;
    script.async = true;
    script.onload = () => {
      const fb = sdk();
      if (!fb) return falhou();
      iniciar(fb);
      resolver();
    };
    script.onerror = falhou;
    document.head.appendChild(script);
  });
}

/** Chamar direto no toque, sem nada assíncrono antes: senão o navegador bloqueia a janela. `null` = a pessoa desistiu. */
export function abrirCadastro(configId: string): Promise<ResultadoDoCadastro | null> {
  const fb = sdk();
  if (!fb) return Promise.reject(new Error(NAO_ABRIU));
  return new Promise((resolver) => {
    let codigo: string | null = null;
    let conta: { wabaId: string; phoneNumberId: string | null } | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const ouvir = (e: MessageEvent) => {
      const aviso = lerAvisoDoCadastro(e.origin, e.data);
      if (aviso?.tipo === 'interrompido') return fim(null);
      if (aviso?.tipo !== 'pronto') return;
      conta = { wabaId: aviso.wabaId, phoneNumberId: aviso.phoneNumberId };
      juntar();
    };
    const fim = (r: ResultadoDoCadastro | null) => {
      clearTimeout(espera);
      window.removeEventListener('message', ouvir);
      resolver(r);
    };
    const juntar = () => {
      if (codigo && conta) fim({ codigo, ...conta });
    };
    window.addEventListener('message', ouvir);
    fb.login((r) => {
      codigo = r.authResponse?.code ?? null;
      if (!codigo) return fim(null);
      // O aviso com a conta pode chegar depois do código; sem ele, não há o que concluir.
      if (!conta) espera = setTimeout(() => fim(null), 10_000);
      juntar();
    }, {
      config_id: configId,
      response_type: 'code',
      override_default_response_type: true,
      // Coexistência: o número continua no WhatsApp Business do celular.
      extras: { setup: {}, featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3' },
    });
  });
}
