/**
 * "Instalar o app" na web (plano 14/12, D8 / W1-A): decide o que oferecer neste navegador, sem tocar no DOM (quem chama lê
 * `navigator`, o `localStorage` e o estado do PWA e passa aqui). Instalar em um clique só existe com o `beforeinstallprompt`
 * (Chrome e Edge); o Safari não tem o evento e ganha os passos do próprio menu. O aluno no Android, com o APK configurado na
 * plataforma (`androidApkUrl` de `GET /publico/configuracao`), é levado ao APK e não vê o PWA.
 */

export type PublicoDaInstalacao = 'treinador' | 'aluno';

export type ComoInstalar =
  | { tipo: 'nada' }
  /** Chrome/Edge com o `beforeinstallprompt` guardado: o botão abre o diálogo do navegador. */
  | { tipo: 'prompt' }
  /** Safari no iPhone/iPad: Compartilhar → Adicionar à Tela de Início. */
  | { tipo: 'ios' }
  /** Safari 17+ no Mac: Arquivo → Adicionar ao Dock. */
  | { tipo: 'mac' }
  /** Aluno no Android com o APK configurado. */
  | { tipo: 'apk'; url: string };

export interface AmbienteDaInstalacao {
  userAgent: string;
  /** `navigator.maxTouchPoints`: o iPad (iPadOS 13+) se apresenta como Mac e só se distingue pelo toque. */
  toquesMaximos: number;
  /** `display-mode: standalone` ou `navigator.standalone`: já é o app instalado. */
  instalado: boolean;
  /** O navegador entregou o `beforeinstallprompt` e ele ainda não foi usado. */
  temPrompt: boolean;
  publico: PublicoDaInstalacao;
  /** URL do APK; `undefined` = a configuração ainda não chegou (o aluno no Android espera para não trocar o cartão na cara dele). */
  apk: string | null | undefined;
}

/** Outros navegadores no iOS e nos Macs (todos levam "Safari" no texto do navegador). */
const NAO_E_SAFARI = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Chrome|Chromium|Edg\/|OPR\/|Firefox/i;

const ehSafari = (ua: string) => /Safari/i.test(ua) && /AppleWebKit/i.test(ua) && !NAO_E_SAFARI.test(ua);
const ehIos = (ua: string, toques: number) => /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && toques > 1);
export const ehAndroid = (ua: string) => /Android/i.test(ua);

/** O aplicativo de computador (`site/baixar.html`) só se oferece a quem está num Windows ou Mac, não no celular ou tablet. */
export const ofereceBaixarNoComputador = (ua: string, toques: number) => /Windows NT|Macintosh/i.test(ua) && !ehIos(ua, toques);
/** Página pública dos instaladores (Cloudflare Pages, fora do app). */
export const PAGINA_DE_DOWNLOAD = 'https://www.overtraining.app/baixar';

/** "Adicionar ao Dock" chegou no Safari 17 (macOS Sonoma); antes dele o menu não tem a opção. */
function versaoDoSafari(ua: string): number | null {
  const m = /Version\/(\d+)/.exec(ua);
  return m ? Number(m[1]) : null;
}

/** O aluno no Android precisa da configuração pública para saber se há APK; ninguém mais a busca. */
export const precisaDaConfiguracao = (a: Pick<AmbienteDaInstalacao, 'userAgent' | 'instalado' | 'publico'>) =>
  a.publico === 'aluno' && !a.instalado && ehAndroid(a.userAgent);

export function comoInstalar(a: AmbienteDaInstalacao): ComoInstalar {
  if (a.instalado) return { tipo: 'nada' };
  if (precisaDaConfiguracao(a)) {
    if (a.apk === undefined) return { tipo: 'nada' };
    if (a.apk) return { tipo: 'apk', url: a.apk };
  }
  if (a.temPrompt) return { tipo: 'prompt' };
  if (!ehSafari(a.userAgent)) return { tipo: 'nada' };
  if (ehIos(a.userAgent, a.toquesMaximos)) return { tipo: 'ios' };
  if (/Macintosh/i.test(a.userAgent) && (versaoDoSafari(a.userAgent) ?? 0) >= 17) return { tipo: 'mac' };
  return { tipo: 'nada' };
}

/**
 * `androidApkUrl` da configuração pública (só vem com `TREINOS_ANDROID_APK_URL` na API; sem ele, PWA). Só `https:`: o endereço abre fora do
 * app e vem do servidor, então nada de `javascript:` nem `http:`.
 */
export function apkDaConfiguracao(config: unknown): string | null {
  if (typeof config !== 'object' || config === null || !('androidApkUrl' in config)) return null;
  const url = config.androidApkUrl;
  if (typeof url !== 'string') return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

// ---- "Agora não": 30 dias no aparelho (não é dado pessoal; não precisa sair no logout) ----

export const CHAVE_DA_DISPENSA = 'treinos:instalarApp:dispensadoEm';
export const DIAS_DA_DISPENSA = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

/** `gravado` é o `Date.now()` do "Agora não" em texto; valor ilegível ou no futuro não vale (o cartão volta). */
export function dispensaValendo(gravado: string | null, agora: number): boolean {
  if (!gravado) return false;
  const em = Number(gravado);
  if (!Number.isFinite(em) || em > agora) return false;
  return agora - em < DIAS_DA_DISPENSA * DIA_MS;
}
