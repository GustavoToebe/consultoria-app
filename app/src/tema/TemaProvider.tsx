import { Uniwind } from 'uniwind';
import { variaveisDoTema } from './variaveis';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { guardarModoDaAbertura } from '../abertura/visual';
import type { Tema } from '../api/tipos';
import {
  chaveDasPreferencias,
  coresComBordasReforcadas,
  coresComContraste,
  espessurasDasBordas,
  fatorDoTexto,
  normalizarPreferencias,
  PREFERENCIAS_PADRAO,
  type Preferencias,
} from '../dominio/preferencias';
import type { AparenciaDoPainel } from '../dominio/painelFlutuante';
import { criarModoDoEditorDaConta, efeitosDoAparelho } from '../offline/modoDoEditorDaConta';
import { useSessao } from '../sessao/SessaoProvider';
import { definirIntensidadeDaVibracao } from '../ui/vibrar';
import { criarArmazemDePreferencias } from './armazemDePreferencias';
import {
  coresDaAcao,
  coresDeIdentificacao,
  corDaAgua,
  MARCA_NEUTRA,
  marcaAoPassar,
  marcaParaPeca,
  marcaParaTexto,
  paletaDe,
  textoSobre,
  vidroDe,
  type ChaveDeIdentificacao,
  type CorDeIdentificacao,
  type Cores,
  type ModoDoTema,
  type TokensDoVidro,
  type VarianteDoTema,
} from './tokens';

/**
 * Tema e preferências visuais de cada pessoa (tema, contraste, tamanho do texto, animações, vibração). Ficam no
 * aparelho, por usuário, num JSON só: é preferência visual, não dado sensível. Padrão do tema = o da marca do
 * treinador; sem marca conhecida (entrar, cadastro, convite), o do aparelho. A cor da marca é do treinador e não
 * muda por pessoa.
 */
interface ValorTema {
  /** Tema em uso agora (escuro ou claro), já resolvido: consultoria, escolha da pessoa ou aparelho. */
  modo: ModoDoTema;
  /** Variante das cores fixas (agenda, perfil, identificação, destaque): a da paleta em uso. */
  variante: VarianteDoTema;
  cores: Cores;
  /** Vidro (Onda 2) para o modo em uso (ver `tokens.ts`). */
  vidro: TokensDoVidro;
  /** Espessura do contorno do bloco e do item (1 px; 2 px com "Bordas reforçadas"). */
  bordas: { bloco: number; item: number };
  marca: string;
  sobreMarca: string;
  /**
   * A cor da marca para texto e ícone sobre o fundo e as superfícies (≥ 4,5:1): a própria cor quando contrasta,
   * senão a variante mais clara (tema escuro) ou mais escura (tema claro). Fundo de botão e sublinhado de aba
   * continuam com `marca`.
   */
  marcaTexto: string;
  /** Fundo do botão principal com o mouse em cima ou apertado (o `sobreMarca` continua ≥ 4,5:1 sobre ele). */
  marcaHover: string;
  /**
   * A marca como peça: indicador do item ativo (menu, aba, barra inferior) e progresso. ≥ 3:1 sobre o fundo, o painel, o
   * cartão e a seleção neutra (WCAG 1.4.11).
   */
  marcaPeca: string;
  /**
   * Cores de identificação (tipo de série, divisão, refeição) no tema em uso: a chave vem de `dominio/corDaSerie`
   * (`corDoTipoDeSerie`, `corDaDivisao`, `corDaRefeicao`); `cor` para texto, ícone e barra, `fundo` para o selo.
   * A cor HEX que o treinador escolhe para um tipo não passa daqui: `ui/CamadaDaSerie.useCorDaSerie` a deriva para o tema.
   * Nunca dizem status e nunca vêm sem o texto do selo. `AGUA` (27/11) é a categoria da água (`PALETA_DA_AGUA`), fora da
   * lista das cinco (não é cor de tag, série nem refeição).
   */
  identificacao: Record<ChaveDeIdentificacao, CorDeIdentificacao> & { AGUA: CorDeIdentificacao };
  preferencias: Preferencias;
  /** A leitura das preferências gravadas terminou; antes disso `preferencias` é o padrão. */
  preferenciasLidas: boolean;
  /** Multiplicador dos tamanhos de texto (1; 1,12; 1,25; 1,40). */
  fatorTexto: number;
  /** Grava e aplica na hora. */
  escolherPreferencia: (parcial: Partial<Preferencias>) => void;
  restaurarPadrao: () => void;
}

const Contexto = createContext<ValorTema | null>(null);

/** As cores e medidas que saem das preferências, da marca e do aparelho. */
function aparenciaDoTema(preferencias: Preferencias, daMarca: { temaPadrao?: Tema | null; corPrimaria?: string | null } | null | undefined, esquemaDoAparelho: ReturnType<typeof useColorScheme>) {
  const doAparelho: Tema = esquemaDoAparelho === 'light' ? 'CLARO' : 'ESCURO';
  // Tela pública (sem consultoria conhecida) segue o aparelho; logado, o padrão é o da marca do treinador.
  const doTreinador: Tema = daMarca?.temaPadrao ?? doAparelho;
  // A preferência da pessoa (Escuro, Claro, variações de tom ou Sistema) vence a paleta da consultoria; o modo sai da paleta.
  const codigo: Tema =
    preferencias.tema === 'SISTEMA'
      ? doAparelho
      : preferencias.tema === 'CONSULTORIA'
        ? doTreinador
        : (preferencias.tema as Tema);
  const { cores: base, modo, variante } = paletaDe(codigo);
  const marca = daMarca?.corPrimaria ?? MARCA_NEUTRA;
  const semAcao = coresComBordasReforcadas(coresComContraste(base, preferencias.contraste, modo !== 'CLARO'), preferencias.bordasReforcadas);
  // Cor de ação escolhida em Ajustes (índigo por padrão), ajustada para 4,5:1 no cartão deste tema.
  const cores = { ...semAcao, ...coresDaAcao(preferencias.corDeAcao, semAcao, variante, marca, preferencias.corDeAcaoPersonalizada) };
  return {
    modo,
    variante,
    cores,
    vidro: vidroDe(modo),
    bordas: espessurasDasBordas(preferencias.bordasReforcadas),
    marca,
    sobreMarca: textoSobre(marca),
    // Contra a superfície de pior contraste: `superficie3` é a mais clara no escuro e a mais escura no claro.
    marcaTexto: marcaParaTexto(marca, cores.superficie3),
    marcaHover: marcaAoPassar(marca),
    marcaPeca: marcaParaPeca(marca, [cores.superficie3, cores.fundo, cores.painel, cores.superficie]),
    identificacao: { ...coresDeIdentificacao(cores, variante), AGUA: corDaAgua(cores, variante) },
    fatorTexto: fatorDoTexto(preferencias.tamanhoTexto),
  };
}

function useTemaNoCss({ modo, cores, marca }: Pick<ValorTema, 'modo' | 'cores' | 'marca'>) {
  useEffect(() => {
    const tema = modo === 'CLARO' ? 'light' : 'dark';
    Uniwind.setTheme(tema);
    Uniwind.updateCSSVariables(tema, variaveisDoTema(cores, marca));
  }, [modo, cores, marca]);
}

const NADA = () => undefined;

/** O painel flutuante do app de computador não tem sessão: a aparência vem no resumo que a janela principal publica. */
export function TemaDoPainel({ aparencia, children }: { aparencia: AparenciaDoPainel | null; children: ReactNode }) {
  const esquemaDoAparelho = useColorScheme();
  const valor = useMemo<ValorTema>(() => {
    const preferencias: Preferencias = { ...PREFERENCIAS_PADRAO, ...aparencia?.preferencias };
    return {
      ...aparenciaDoTema(preferencias, aparencia, esquemaDoAparelho),
      preferencias,
      preferenciasLidas: true,
      escolherPreferencia: NADA,
      restaurarPadrao: NADA,
    };
  }, [aparencia, esquemaDoAparelho]);
  useTemaNoCss(valor);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function TemaProvider({ children }: { children: ReactNode }) {
  const sessao = useSessao();
  const usuarioId = sessao.usuario?.id ?? null;
  const esquemaDoAparelho = useColorScheme();
  // A escolha vale só para o usuário que a fez: um armazém por conta, e trocar de conta volta ao padrão até ler a do novo
  // usuário. Escolha feita enquanto a leitura corre não se perde (ver `armazemDePreferencias`).
  const armazem = useMemo(
    () =>
      usuarioId
        ? criarArmazemDePreferencias(
            () => lerPreferencias(usuarioId),
            (preferencias) => AsyncStorage.setItem(chaveDasPreferencias(usuarioId), JSON.stringify(preferencias)),
          )
        : criarArmazemDePreferencias(
            async () => ({ ...PREFERENCIAS_PADRAO }),
            async () => undefined,
          ),
    [usuarioId],
  );
  useEffect(() => {
    armazem?.iniciar();
    return () => armazem?.parar();
  }, [armazem]);
  const preferencias = useSyncExternalStore(
    useCallback((aviso: () => void) => armazem?.assinar(aviso) ?? (() => undefined), [armazem]),
    () => armazem?.obter() ?? PREFERENCIAS_PADRAO,
    () => PREFERENCIAS_PADRAO,
  );
  const preferenciasLidas = useSyncExternalStore(
    useCallback((aviso: () => void) => armazem?.assinar(aviso) ?? (() => undefined), [armazem]),
    () => (usuarioId ? (armazem?.lidas() ?? true) : true),
    () => false,
  );
  // Modo do editor na conta (só treinador; `docs/planos/modo-simples-padrao-e-conta.md`, 3.2): a cópia local é a das
  // preferências; o servidor só entra por `aplicarLocal`, direto no armazém (pelo `gravar` viraria escolha e PUT de volta).
  const papel = sessao.usuario?.papel;
  const sync = useMemo(
    () =>
      usuarioId && papel === 'TREINADOR'
        ? criarModoDoEditorDaConta(efeitosDoAparelho(usuarioId, {
            modoLocal: () => armazem.obter().modoDoEditor,
            aplicarLocal: (modoDoEditor) => armazem.escolher({ modoDoEditor }),
          }))
        : null,
    [usuarioId, papel, armazem],
  );
  const gravar = useCallback(
    (parcial: Partial<Preferencias>) => {
      // Sem mudança, nada a enviar: a pendência sempre é igual ao local (o "Restaurar" de quem já segue o padrão não faz PUT).
      const mudouOModo = 'modoDoEditor' in parcial && (parcial.modoDoEditor ?? null) !== armazem.obter().modoDoEditor;
      armazem.escolher(parcial);
      if (sync && mudouOModo) void sync.escolher(parcial.modoDoEditor ?? null);
    },
    [armazem, sync],
  );
  // Ao entrar e a cada `/eu` novo, com a sessão confirmada no servidor (offline o perfil salvo é velho) e a cópia local já
  // lida: a pendência sai antes, e só sem ela o valor do servidor entra.
  const modoDaConta = sessao.modoDoEditorDaConta;
  const offline = sessao.offline;
  useEffect(() => {
    if (sync && preferenciasLidas && !offline) void sync.sincronizar(modoDaConta);
  }, [sync, preferenciasLidas, offline, modoDaConta]);
  // Rede de volta: só reenvia a pendência (nunca aplica o servidor aqui; o `/eu` novo chega pela sessão). Aberta offline,
  // quem tenta é a renovação da sessão, que traz o `/eu` e cai no efeito de cima.
  useEffect(() => {
    if (!sync || offline) return;
    return NetInfo.addEventListener((estado) => {
      if (estado.isConnected) void sync.enviarPendente();
    });
  }, [sync, offline]);

  const valor = useMemo<ValorTema>(() => ({
    ...aparenciaDoTema(preferencias, sessao.marca, esquemaDoAparelho),
    preferencias,
    preferenciasLidas,
    escolherPreferencia: gravar,
    // A academia e o tipo de equipamento são cadastro do aluno, não aparência: "Restaurar padrão" não os apaga.
    restaurarPadrao: () => gravar({ ...PREFERENCIAS_PADRAO, academia: preferencias.academia, tipoDeEquipamentoPorExercicio: preferencias.tipoDeEquipamentoPorExercicio, academiaNaConta: preferencias.academiaNaConta }),
  }), [preferencias, preferenciasLidas, sessao.marca, esquemaDoAparelho, gravar]);

  useTemaNoCss(valor);

  // A próxima abertura (tela de carregamento) nasce no mesmo claro ou escuro. Quem segue o aparelho, e quem não
  // entrou, não grava nada.
  const segueOAparelho = !usuarioId || preferencias.tema === 'SISTEMA' || (preferencias.tema === 'CONSULTORIA' && !sessao.marca);
  const temaDecidido = preferenciasLidas && sessao.situacao !== 'carregando';
  useEffect(() => {
    if (temaDecidido) void guardarModoDaAbertura(segueOAparelho ? null : valor.modo);
  }, [temaDecidido, segueOAparelho, valor.modo]);

  useEffect(() => {
    definirIntensidadeDaVibracao(preferencias.vibracao);
  }, [preferencias.vibracao]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/**
 * O papel do documento (contrato, prévia do modelo): sempre a paleta clara, também no tema escuro, como a folha impressa
 * (14/12). Só para o conteúdo da folha; quem está em volta segue o tema da pessoa.
 */
export function PapelClaro({ children }: { children: ReactNode }) {
  return <ComPaleta nome="CLARO">{children}</ComPaleta>;
}

/** A tela cheia da patente nova (23/12): fundo escuro nos dois temas, com os textos e botões da paleta escura. */
export function PalcoEscuro({ children }: { children: ReactNode }) {
  return <ComPaleta nome="ESCURO">{children}</ComPaleta>;
}

function ComPaleta({ nome, children }: { nome: 'CLARO' | 'ESCURO'; children: ReactNode }) {
  const valor = useTema();
  const paleta = paletaDe(nome);
  const trocado = useMemo<ValorTema>(() => ({
    ...valor, modo: paleta.modo, variante: paleta.variante, cores: paleta.cores, vidro: vidroDe(paleta.modo),
    marcaTexto: marcaParaTexto(valor.marca, paleta.cores.superficie3),
    identificacao: { ...coresDeIdentificacao(paleta.cores, paleta.variante), AGUA: corDaAgua(paleta.cores, paleta.variante) },
  }), [valor, paleta]);
  return <Contexto.Provider value={trocado}>{children}</Contexto.Provider>;
}

/** Pinta o que está dentro com outra cor de ação (`null` = a da pessoa): a prévia enquanto se escolhe a "Personalizada". */
export function ComCorDeAcao({ hex, children }: { hex: string | null; children: ReactNode }) {
  const valor = useTema();
  const { cores, variante, marca } = valor;
  const comACor = hex ? { ...valor, cores: { ...cores, ...coresDaAcao('INDIGO', cores, variante, marca, hex) } } : valor;
  return <Contexto.Provider value={comACor}>{children}</Contexto.Provider>;
}

export function useTema(): ValorTema {
  const valor = useContext(Contexto);
  if (!valor) {
    throw new Error('useTema fora do TemaProvider');
  }
  return valor;
}

/** Variante segura para componentes que podem montar antes do `TemaProvider` (ex.: carregamento inicial ou ErrorBoundary). */
export function useTemaOpcional(): ValorTema | null {
  return useContext(Contexto);
}

async function lerPreferencias(usuarioId: string): Promise<Preferencias> {
  const atual = await AsyncStorage.getItem(chaveDasPreferencias(usuarioId));
  return atual === null ? { ...PREFERENCIAS_PADRAO } : normalizarPreferencias(atual);
}
