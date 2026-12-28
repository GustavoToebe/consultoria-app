import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import {
  avaliarTroca, BARRA_APOS_MS, comGatilho, INTERVALO_ENTRE_TROCAS_MS, lerTentativaDeTroca, pacotesDoHtml, proximaTentativa,
  SEGUNDO_PLANO_MS, tentativasEsgotadas, TROCA_AO_ABRIR, versaoDoHtml, type TentativaDeTroca,
} from '../dominio/trocaDeVersao';
import { versaoEmbutidaValida, type SituacaoDaVersao } from '../dominio/versaoDoApp';
import { motivosDeOcupacao } from '../plataforma/ocupado';
import { motivoDaOcupacao, mudouDeTela, ultimoToque, vigiarUso } from './sinaisDeUso';
import { recarregarNaVersaoNova } from './useVersaoNova';

/** Contador das trocas que não pegaram (localStorage: vale para a próxima abertura). Nada de dado da pessoa. */
export const CHAVE_DA_TROCA = 'overtraining:trocaDeVersao';
/** Instante da última troca automática desta aba. */
const CHAVE_DA_HORA = 'overtraining:trocouEm';
const PRAZO_DO_DOWNLOAD_MS = 30_000;
const PASSO_MS = 500;

// Ao carregar o pacote, antes de qualquer efeito: a renovação da sessão da abertura já entra na conta.
if (Platform.OS === 'web') vigiarUso();

const lerMarca = (): TentativaDeTroca | null => {
  try {
    return lerTentativaDeTroca(localStorage.getItem(CHAVE_DA_TROCA));
  } catch {
    return null;
  }
};

const embutida = (): string | null =>
  typeof document === 'undefined' || typeof document.querySelector !== 'function'
    ? null
    : versaoEmbutidaValida(document.querySelector<HTMLMetaElement>('meta[name="overtraining-version"]')?.content);

/** Na abertura: entrou na versão da marca, some a marca; não entrou, o caso fica registrado (marca e console). */
function conferirUltimaTroca() {
  const marca = lerMarca();
  if (!marca) return;
  if (marca.versao === embutida()) localStorage.removeItem(CHAVE_DA_TROCA);
  else console.warn(`[versão] a troca para ${marca.versao} não pegou (${marca.tentativas} vez(es), última em ${marca.em}).`);
}

/**
 * Baixa o `index.html` desta tela e os pacotes que ele cita. Devolve a versão que o servidor entrega, só se for outra e
 * veio inteira; qualquer falha (sem internet, deploy no meio, CDN com o HTML velho) devolve nulo e nada é apagado.
 */
async function baixarVersaoNova(): Promise<string | null> {
  const prazo = new AbortController();
  const relogio = setTimeout(() => prazo.abort(), PRAZO_DO_DOWNLOAD_MS);
  try {
    const pagina = await fetch(window.location.href, { cache: 'reload', credentials: 'same-origin', signal: prazo.signal });
    if (!pagina.ok) return null;
    const html = await pagina.text();
    const versao = versaoDoHtml(html);
    if (!versao || versao === embutida()) return null;
    await Promise.all(pacotesDoHtml(html).map(async (caminho) => {
      const r = await fetch(caminho, { signal: prazo.signal });
      if (!r.ok) throw new Error(caminho);
      await r.arrayBuffer();
    }));
    return versao;
  } catch {
    return null;
  } finally {
    clearTimeout(relogio);
  }
}

/** Grava a marca antes de recarregar; sem conseguir gravar, não troca (sem marca, nada impediria um laço). */
function marcarTroca(versao: string): boolean {
  try {
    const agora = new Date();
    const marca = proximaTentativa(lerMarca(), versao, agora);
    localStorage.setItem(CHAVE_DA_TROCA, JSON.stringify(marca));
    sessionStorage.setItem(CHAVE_DA_HORA, String(agora.getTime()));
    return lerMarca()?.tentativas === marca.tentativas;
  } catch {
    return false;
  }
}

function trocouHaPouco(): boolean {
  try {
    return Date.now() - Number(sessionStorage.getItem(CHAVE_DA_HORA) ?? 0) < INTERVALO_ENTRE_TROCAS_MS;
  } catch {
    return true;
  }
}

const livre = () => motivoDaOcupacao() === null;
const semInternet = () => typeof navigator !== 'undefined' && navigator.onLine === false;
const treinando = () => motivosDeOcupacao().some((m) => m === 'treino' || m === 'descanso' || m === 'cardio');

/**
 * Troca a web de versão sem perguntar, num momento seguro (28/12): na abertura, na volta de um tempo em segundo plano,
 * na próxima tela da área logada, ou assim que quem estava ocupado termina. `liberarBarra`: a troca não foi possível por
 * muito tempo (ou já falhou duas vezes) e o aviso com "Atualizar" pode aparecer. Desligado fora do export com a meta.
 */
export function useTrocaAutomatica(rota: string, situacao: SituacaoDaVersao, versao: string | null): { liberarBarra: boolean; treinando: boolean } {
  const [ligado] = useState(() => Platform.OS === 'web' && embutida() !== null);
  const [aviso, setAviso] = useState({ liberarBarra: false, treinando: false });
  const estado = useRef(TROCA_AO_ABRIR);
  const rotaAnterior = useRef(rota);
  const pendenteDesde = useRef<number | null>(null);
  const trocando = useRef(false);

  useEffect(() => {
    if (!ligado) return;
    vigiarUso();
    conferirUltimaTroca();
    let escondidoEm: number | null = document.hidden ? Date.now() : null;
    const aoMudarVisibilidade = () => {
      if (document.hidden) {
        escondidoEm = Date.now();
        return;
      }
      if (escondidoEm !== null && Date.now() - escondidoEm >= SEGUNDO_PLANO_MS) estado.current = comGatilho(estado.current, Date.now());
      escondidoEm = null;
    };
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    return () => document.removeEventListener('visibilitychange', aoMudarVisibilidade);
  }, [ligado]);

  useEffect(() => {
    if (!ligado || rotaAnterior.current === rota) return;
    rotaAnterior.current = rota;
    mudouDeTela();
    estado.current = comGatilho(estado.current, Date.now());
  }, [ligado, rota]);

  useEffect(() => {
    if (!ligado || situacao === 'atual' || !versao) return;
    pendenteDesde.current ??= Date.now();
    let vivo = true;

    const trocar = async () => {
      if (trocando.current || semInternet() || trocouHaPouco() || tentativasEsgotadas(lerMarca(), versao)) return;
      trocando.current = true;
      const toqueAntes = ultimoToque();
      const nova = await baixarVersaoNova();
      // Baixar leva tempo: confere de novo se continua seguro (a pessoa pode ter voltado a usar).
      const seguro = vivo && ultimoToque() === toqueAntes && livre() && !semInternet();
      if (nova && seguro && !tentativasEsgotadas(lerMarca(), nova) && marcarTroca(nova)) {
        await recarregarNaVersaoNova(nova, { jaBuscado: true });
        return;
      }
      // Não veio a versão nova (sem internet, HTML velho, deploy no meio): espera o próximo gatilho, sem repetir a cada
      // passo. Só a pessoa ter ficado ocupada não desarma: troca quando ela terminar.
      if (!nova || seguro) estado.current = { ...estado.current, gatilhoEm: null, adiada: false };
      trocando.current = false;
    };

    const passo = () => {
      // Sem internet o "Atualizar" também não serve: a barra espera a volta.
      const liberarBarra = !semInternet() && (tentativasEsgotadas(lerMarca(), versao) || Date.now() - (pendenteDesde.current ?? Date.now()) >= BARRA_APOS_MS);
      const agora = { liberarBarra, treinando: treinando() };
      setAviso((a) => (a.liberarBarra === agora.liberarBarra && a.treinando === agora.treinando ? a : agora));
      if (document.hidden) return;
      const r = avaliarTroca(estado.current, { agora: Date.now(), toqueEm: ultimoToque(), ocupado: !livre() });
      estado.current = r.estado;
      // Só na área logada: cadastro, inscrição e link público guardam o código em memória (o endereço é limpo).
      if (r.trocar && /^\/(aluno|treinador)(\/|$)/.test(window.location.pathname)) void trocar();
    };
    passo();
    const relogio = setInterval(passo, PASSO_MS);
    return () => {
      vivo = false;
      clearInterval(relogio);
    };
  }, [ligado, situacao, versao]);

  return aviso;
}
