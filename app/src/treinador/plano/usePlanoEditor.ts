import { useCallback, useEffect, useRef, useState } from 'react';

import { ErroApi } from '../../api/cliente';
import { publicarPlano, salvarRascunho, validarPlano, receita, salvarConteudoReceita } from '../../api/rotas';
import type { CorpoDaLiberacao } from '../../api/liberacaoDePlano';
import type { PlanoDetalhe, PlanoResumo, Problema, TipoPlano, VersaoResumo } from '../../api/tipos';
import {
  adquirirLockDeEdicao,
  focarJanela,
  liberarLockDeEdicao,
  propagarAtualizacaoDeDados,
} from '../../desktop/gerenciadorDeJanelas';
import { separarAssinatura } from '../../dominio/alergenos';
import { destinoDoErro } from '../../dominio/liberacaoDePlano';
import { detalheDoModelo } from '../../dominio/modelos';
import { TEXTO_DO_CONFLITO_DO_PLANO, type ResultadoDoItem } from '../../dominio/editorDaPasta';
import { dataDaTelaNaFaixa } from '../../dominio/datasValidas';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { desfazer as desfazerNoHistorico, historicoVazio, refazer as refazerNoHistorico, registrar, rotuloDoDesfazer, rotuloDoRefazer, type Historico } from '../../dominio/historicoDoEditor';
import { bancoSoNaMemoria, lerRascunhoDesktop, salvarRascunhoDesktop } from '../../offline/repositorioDesktop';
import { ehDesktop } from '../../plataforma/ambiente';
import { textoDoErro } from '../../ui/erros';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { buscarPlanoNaSessao, guardarPlanoSalvo, planoNaSessao, revalidacaoEntra } from './cacheDosPlanos';
import { chaveDoItem, gravarItem, lerItem, mudarItem, operacoesVivas, registrarVivo, useAlgumPendenteNaSessao } from './sessaoDaPasta';

export type SituacaoRascunho = 'salvo' | 'pendente' | 'salvando' | 'erro' | 'conflito' | 'dataInvalida';

const ATRASO_AUTOSAVE_DESKTOP_MS = 1200;

function chaveRecursoPlano(tipo: TipoPlano, id: string, modelo: boolean): string {
  return `${modelo ? 'modelo' : 'plano'}:${tipo}:${id}`;
}

/**
 * Desktop: o que o autosave guardou já está no servidor (ou foi descartado), então a linha deixa de contar como dado que só
 * existe neste computador. Sem isto, o computador compartilhado (banco só na memória) nunca aceitava atualizar.
 */
function encerrarRascunhoDoDesktop(chaveDoRecurso: string, editouDeNovo: () => boolean): void {
  if (!ehDesktop()) return;
  void lerRascunhoDesktop(chaveDoRecurso)
    .then((r) => {
      // Editou de novo no meio: a linha é do autosave, e o próximo salvar a encerra.
      if (!r || r.estado === 'sincronizado' || editouDeNovo()) return undefined;
      const { id, tipo, recursoId, revisaoOriginal, payloadJson } = r;
      return salvarRascunhoDesktop({ id, tipo, recursoId, revisaoOriginal, payloadJson, estado: 'sincronizado' });
    })
    .catch(() => undefined);
}

export interface RascunhoLocalDesktop<C> {
  titulo: string;
  inicio: string;
  fim: string;
  conteudo: C;
  versaoBase: number;
  salvoEm: string;
}

interface Estado<C> {
  plano: PlanoResumo;
  versoes: VersaoResumo[];
  titulo: string;
  /** Só o modelo tem; no plano do aluno fica vazia. */
  descricao: string;
  inicio: string;
  fim: string;
  conteudo: C;
  /** Cada alteração soma 1; `salvoEm` é a revisão que o servidor já tem. */
  revisao: number;
  salvoEm: number;
  /** O que o servidor tem (lido ou o último salvamento): desfazer até ele deixa a tela sem alteração pendente. */
  salvo: Salvo<C>;
  /** Desfazer e refazer do conteúdo (`dominio/historicoDoEditor`), só em memória. */
  historico: Historico<C>;
}

interface Salvo<C> {
  titulo: string;
  descricao: string;
  inicio: string;
  fim: string;
  conteudo: C;
}

/** A tela difere do que o servidor tem? (o conteúdo é imutável: comparar a referência basta) */
const difereDoSalvo = <C,>(e: Estado<C>) =>
  e.conteudo !== e.salvo.conteudo || e.titulo !== e.salvo.titulo || e.descricao !== e.salvo.descricao || e.inicio !== e.salvo.inicio || e.fim !== e.salvo.fim;

/** Nome e chave de uma alteração para o "Desfazer: <rótulo>"; sem chave, cada alteração é uma entrada. */
export interface OpcoesDaAlteracao {
  rotulo?: string;
  chave?: string;
}

export type ResultadoPublicacao =
  /** `liberarEm` não nulo = a versão ficou agendada (o aluno ainda vê a anterior). */
  | { tipo: 'publicado'; numero: number; liberarEm: string | null }
  | { tipo: 'erros'; erros: Problema[] }
  /** 422 `LIBERACAO_INVALIDA`: a mensagem vai ao campo da data. */
  | { tipo: 'liberacaoInvalida'; mensagem: string }
  | { tipo: 'avisos'; avisos: Problema[] }
  /** `conflito`: outro membro salvou antes (409 `CONFLITO_EDICAO`). */
  | { tipo: 'falha'; mensagem: string; conflito?: boolean };

/**
 * O período do plano na tela. O da pasta já vem pronto (a API ignora o do corpo e a pessoa não o edita aqui), então vale
 * como está; plano fora de pasta é editável e segue a faixa do planejamento.
 */
function datasDoPlano(e: { plano: PlanoResumo; inicio: string; fim: string }) {
  if (e.plano.pastaId) return { inicio: dataDaTela(e.inicio), fim: dataDaTela(e.fim) };
  return { inicio: dataDaTelaNaFaixa(e.inicio, 'PLANEJAMENTO'), fim: dataDaTelaNaFaixa(e.fim, 'PLANEJAMENTO') };
}

function estadoDoDetalhe<C>(d: PlanoDetalhe<unknown>, normalizar: (c: unknown) => C): Estado<C> {
  const salvo = { titulo: d.plano.titulo, descricao: d.descricao ?? '', inicio: dataParaTela(d.plano.inicio), fim: dataParaTela(d.plano.fim), conteudo: normalizar(d.rascunho) };
  return { plano: d.plano, versoes: d.versoes, ...salvo, revisao: 0, salvoEm: 0, salvo, historico: historicoVazio<C>() };
}

function problemas(erro: ErroApi): Problema[] {
  return separarAssinatura(erro.campos).campos.map((c) => ({ caminho: c.field, mensagem: c.message }));
}

/** O resumo dos alertas do último 422 de cada plano: "Publicar mesmo assim" devolve o que a pessoa viu. */
const assinaturasVistas = new Map<string, string>();
function guardarAssinatura(chave: string, erro: ErroApi) {
  const { assinatura } = separarAssinatura(erro.campos);
  if (assinatura) assinaturasVistas.set(chave, assinatura);
  else assinaturasVistas.delete(chave);
}

/** O corpo do PUT do rascunho; nulo com título vazio ou data inválida (nada vai ao servidor). */
function corpoDoRascunho<C>(e: Estado<C>, versao: number) {
  const { inicio, fim } = datasDoPlano(e);
  if (inicio === undefined || fim === undefined || !e.titulo.trim()) return null;
  return { titulo: e.titulo.trim(), inicio, fim, conteudo: e.conteudo, versao };
}

const salvoDe = <C,>(e: Estado<C>): Salvo<C> => ({ titulo: e.titulo, descricao: e.descricao, inicio: e.inicio, fim: e.fim, conteudo: e.conteudo });

/** O estado depois de o servidor guardar `enviado` (a revisão `enviada`). */
function depoisDeSalvar<C>(s: Estado<C>, d: PlanoDetalhe<unknown>, enviada: number, enviado: Salvo<C>): Estado<C> {
  // Em pasta o servidor ignora o período enviado e usa o da pasta: a tela passa a mostrar o que ele guardou.
  const daPasta = d.plano.pastaId ? { inicio: dataParaTela(d.plano.inicio), fim: dataParaTela(d.plano.fim) } : {};
  // O que acabou de ir é o que o servidor tem (e, se nada mudou no meio, a tela também: o selo volta a "Salvo").
  return { ...s, ...daPasta, plano: d.plano, versoes: d.versoes, salvoEm: Math.max(s.salvoEm, enviada), salvo: { ...enviado, ...daPasta } };
}

const ehConflito = (erro: unknown) => erro instanceof ErroApi && erro.codigo === 'CONFLITO_EDICAO';

/**
 * Rascunho de um plano (treino, dieta ou mobilidade) ou de um modelo: carrega, salva **só quando a pessoa pede** (botão
 * "Salvar rascunho"/"Salvar modelo"; Validar e Publicar salvam antes), trata a edição em outra aba (409 `CONFLITO_EDICAO`
 * → "recarregar") e publica com erros/avisos do validador da API. Com alteração pendente, sair da tela passa pela
 * `GuardaDeSaida` ("Sair sem salvar?"). O publicado nunca muda: publicar cria a versão seguinte.
 */
export function usePlanoEditor<C>(
  tipo: TipoPlano,
  id: string | undefined,
  normalizar: (c: unknown) => C,
  modelo = false,
  /** Dá nome à alteração pelo antes e depois (`dominio/rotuloDaMudanca` no treino); sem ela, "Alteração". */
  rotular?: (antes: C, depois: C) => OpcoesDaAlteracao | null,
) {
  // Plano desta pasta já aberto nesta sessão (trocou de aba e voltou): volta exatamente como estava, com o desfazer.
  const chave = !modelo && id ? chaveDoItem(tipo, id) : null;
  const [guardado] = useState(() => (chave ? lerItem(chave) : undefined));
  // Plano do aluno já guardado na sessão (aberto antes ou pré-carregado pelo seletor): abre na hora e revalida embaixo.
  const [inicial] = useState(() => (modelo ? undefined : planoNaSessao<unknown>(tipo, id)));
  // shortcut: a sessão guarda o `Estado` sem o tipo do conteúdo; só este hook grava e lê, com o mesmo `tipo:id`.
  const [estado, setEstado] = useState<Estado<C> | null>(() => (guardado?.estado ? guardado.estado as Estado<C> : inicial ? estadoDoDetalhe(inicial, normalizar) : null));
  const [erroCarga, setErroCarga] = useState<unknown>(null);
  const [rodada, setRodada] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<'erro' | 'conflito' | null>(() => (guardado?.conflito ? 'conflito' : guardado?.falha ? 'erro' : null));
  /** Texto do último erro ao salvar (da API, ou "Confira a internet…" sem conexão). */
  const [mensagemDeErro, setMensagemDeErro] = useState<string | null>(guardado?.falha ?? null);
  /** Quando o último salvamento desta tela terminou; nulo = ainda não salvou aqui. */
  const [salvoAs, setSalvoAs] = useState<Date | null>(guardado?.estado ? guardado.salvoAs : null);
  /** Somente no desktop: outra janela já detém o lock exclusivo deste rascunho. */
  const [bloqueioEstado, setBloqueioEstado] = useState<{ chave: string; janelaDona: string } | null>(null);
  const chaveDesktop = id ? chaveRecursoPlano(tipo, id, modelo) : null;
  const janelaDona = ehDesktop() && chaveDesktop && bloqueioEstado?.chave === chaveDesktop ? bloqueioEstado.janelaDona : null;
  const bloqueadoPorJanela = janelaDona ? { janelaDona } : null;
  /** Somente no desktop: rascunho local mais recente recuperado do SQLite criptografado. */
  const [rascunhoLocal, setRascunhoLocal] = useState<RascunhoLocalDesktop<C> | null>(null);

  const atual = useRef<Estado<C> | null>(null);
  const versao = useRef(guardado?.estado ? guardado.versao : inicial?.plano.versao ?? 0);
  /** A última falha ao salvar foi conflito de versão (lido logo depois de `await salvar()`). */
  const conflitoAoSalvar = useRef(false);
  const emVoo = useRef<Promise<boolean> | null>(null);
  /** Texto da última falha ao salvar, lido logo depois de `await salvar()` (o estado ainda não chegou). */
  const falhaAoSalvar = useRef<string | null>(null);
  const normalizarAtual = useRef(normalizar);
  const rotularAtual = useRef(rotular);

  useEffect(() => {
    atual.current = estado;
    normalizarAtual.current = normalizar;
    rotularAtual.current = rotular;
  });

  /** `true` só depois de o lock ser desta janela: antes da resposta, `janelaDona` ainda é nulo. */
  const lockNosso = useRef<Promise<boolean>>(Promise.resolve(false));
  const timerDoAutosave = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Desktop: lock exclusivo de edição por rascunho/modelo.
  useEffect(() => {
    if (!ehDesktop() || !chaveDesktop) return;
    let ativo = true;
    let adquirido = false;
    const pedido = adquirirLockDeEdicao(chaveDesktop);
    lockNosso.current = pedido.then((res) => res.adquirido, () => false);
    void pedido
      .then((res) => {
        if (!ativo) {
          if (res.adquirido) void liberarLockDeEdicao(chaveDesktop).catch(() => undefined);
          return;
        }
        if (res.adquirido) {
          adquirido = true;
          setBloqueioEstado(null);
        } else {
          setBloqueioEstado({ chave: chaveDesktop, janelaDona: res.janelaDona });
        }
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
      if (adquirido) {
        void liberarLockDeEdicao(chaveDesktop).catch(() => undefined);
      }
    };
  }, [chaveDesktop]);

  const encerrarRascunhoLocal = useCallback(() => {
    // Sem o lock, a linha é da janela que edita.
    if (!chaveDesktop || janelaDona) return;
    encerrarRascunhoDoDesktop(chaveDesktop, () => {
      const e = atual.current;
      return !!e && e.revisao !== e.salvoEm && difereDoSalvo(e);
    });
  }, [chaveDesktop, janelaDona]);

  /** Descartado no computador compartilhado: ninguém volta a este banco, e a linha recusaria toda atualização. */
  const abandonarRascunho = useCallback(() => {
    if (!chaveDesktop || janelaDona) return;
    void bancoSoNaMemoria().then((soNaMemoria) => {
      if (!soNaMemoria) return;
      clearTimeout(timerDoAutosave.current);
      encerrarRascunhoDoDesktop(chaveDesktop, () => false);
    });
  }, [chaveDesktop, janelaDona]);

  // Desktop: verificar se há rascunho local recuperável no SQLite ao carregar.
  useEffect(() => {
    if (!ehDesktop() || !chaveDesktop || !estado) return;
    let ativo = true;
    void lerRascunhoDesktop(chaveDesktop)
      .then(async (registro) => {
        if (!ativo || !registro?.payloadJson || registro.estado === 'sincronizado') return;
        const salvoLocal = JSON.parse(registro.payloadJson) as RascunhoLocalDesktop<C>;
        if (salvoLocal.versaoBase === estado.plano.versao && salvoLocal.titulo) {
          setRascunhoLocal(salvoLocal);
        } else if (salvoLocal.versaoBase < estado.plano.versao && (await lockNosso.current)) {
          // De versão que já passou: nunca mais é oferecido. Maior que a da tela é o plano do cache ainda por revalidar.
          encerrarRascunhoLocal();
        }
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
    // Só verifica quando a versão base do plano carregado muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveDesktop, estado?.plano.versao]);

  const aplicarDetalhe = useCallback((d: PlanoDetalhe<unknown>) => {
    versao.current = d.plano.versao;
    setEstado(estadoDoDetalhe(d, normalizarAtual.current));
  }, []);

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    (modelo ? receita(id).then(detalheDoModelo) : buscarPlanoNaSessao<unknown>(tipo, id, rodada > 0)).then(
      (d) => {
        if (!vivo) return;
        // Revalidação do plano que já está na tela (aberto do cache): `revalidacaoEntra` nunca passa por cima do que a tela
        // tem por salvar. O "Recarregar" (rodada > 0) sempre aplica.
        const naTela = atual.current;
        if (rodada === 0 && naTela && naTela.plano.id === d.plano.id && !revalidacaoEntra({
          versaoNaTela: versao.current, versaoDoServidor: d.plano.versao,
          temAlteracao: naTela.revisao !== naTela.salvoEm && difereDoSalvo(naTela), salvando: !!emVoo.current,
        })) return;
        setErroCarga(null);
        setErroSalvar(null);
        setSalvoAs(null);
        aplicarDetalhe(d);
      },
      (e: unknown) => vivo && setErroCarga(e),
    );
    return () => {
      vivo = false;
    };
  }, [tipo, id, rodada, aplicarDetalhe, modelo]);

  /** Envia o que está na tela. Devolve `true` se o servidor ficou com a última revisão. */
  const salvar = useCallback((): Promise<boolean> => {
    const tentar = (): Promise<boolean> => {
      if (emVoo.current) {
        // Espera o envio em andamento e manda de novo se mudou algo no meio.
        return emVoo.current.then((ok) => (ok ? tentar() : false));
      }
      const e = atual.current;
      if (!e || !id) return Promise.resolve(false);
      if (e.revisao === e.salvoEm || !difereDoSalvo(e)) return Promise.resolve(true);
      const corpo = corpoDoRascunho(e, versao.current);
      if (!corpo) {
        falhaAoSalvar.current = null;
        conflitoAoSalvar.current = false;
        return Promise.resolve(false);
      }
      const enviada = e.revisao;
      const enviado = salvoDe(e);
      setSalvando(true);
      // Só quando mudou: a descrição antiga pode passar do limite de hoje e travaria o salvar do resto.
      const descricao = e.descricao !== e.salvo.descricao ? { descricao: e.descricao.trim() } : {};
      const envio = (modelo ? salvarConteudoReceita(id, { nome: corpo.titulo, conteudo: e.conteudo, versao: versao.current, ...descricao }).then(detalheDoModelo) : salvarRascunho<C>(tipo, id, corpo)).then(
        (d) => {
          versao.current = d.plano.versao;
          setErroSalvar(null);
          falhaAoSalvar.current = null;
          conflitoAoSalvar.current = false;
          setMensagemDeErro(null);
          setSalvoAs(new Date());
          setEstado((s) => (s ? depoisDeSalvar(s, d, enviada, enviado) : s));
          // O `tentar` encadeado roda antes do próximo render: precisa do salvo novo para comparar.
          if (atual.current) atual.current = { ...atual.current, salvoEm: enviada, salvo: enviado };
          if (!modelo) guardarPlanoSalvo(tipo, { plano: d.plano, versoes: d.versoes, rascunho: enviado.conteudo });
          if (ehDesktop()) {
            setRascunhoLocal(null);
            encerrarRascunhoLocal();
            const escopo = tipo === 'dieta' ? 'dieta' : 'treino';
            void propagarAtualizacaoDeDados(escopo, id).catch(() => undefined);
          }
          return true;
        },
        (erro: unknown) => {
          conflitoAoSalvar.current = ehConflito(erro);
          setErroSalvar(conflitoAoSalvar.current ? 'conflito' : 'erro');
          falhaAoSalvar.current = conflitoAoSalvar.current ? TEXTO_DO_CONFLITO_DO_PLANO : textoDoErro(erro);
          setMensagemDeErro(falhaAoSalvar.current);
          return false;
        },
      );
      emVoo.current = envio.finally(() => {
        emVoo.current = null;
        setSalvando(false);
      });
      return emVoo.current;
    };
    return tentar();
  }, [tipo, id, modelo, encerrarRascunhoLocal]);

  // Nada é salvo sozinho: com alteração pendente, sair da tela pergunta antes ("Salvar e sair", "Sair sem salvar" ou
  // "Continuar editando"). Desfazer até o que o servidor tem não deixa nada pendente.
  const pendente = !!estado && estado.revisao !== estado.salvoEm && difereDoSalvo(estado);

  // Desktop: autosave local criptografado (SQLite) com debounce quando há alterações não salvas.
  useEffect(() => {
    if (!ehDesktop() || !chaveDesktop || !id || !estado || !pendente || janelaDona) return;
    const timer = setTimeout(() => {
      const e = atual.current;
      if (!e || !chaveDesktop || !id) return;
      const payload: RascunhoLocalDesktop<C> = {
        titulo: e.titulo,
        inicio: e.inicio,
        fim: e.fim,
        conteudo: e.conteudo,
        versaoBase: versao.current,
        salvoEm: new Date().toISOString(),
      };
      void salvarRascunhoDesktop({
        id: chaveDesktop,
        tipo: modelo ? `modelo_${tipo}` : `plano_${tipo}`,
        recursoId: id,
        revisaoOriginal: String(versao.current),
        payloadJson: JSON.stringify(payload),
      }).catch(() => undefined);
    }, ATRASO_AUTOSAVE_DESKTOP_MS);
    timerDoAutosave.current = timer;
    return () => clearTimeout(timer);
  }, [chaveDesktop, id, modelo, tipo, estado, pendente, janelaDona]);

  // Desktop: informa a barra de abas se a tela atual tem alterações não salvas.
  useEffect(() => {
    if (!ehDesktop() || typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('overtraining:aba-alteracoes', { detail: { suja: pendente } }));
    return () => {
      window.dispatchEvent(new CustomEvent('overtraining:aba-alteracoes', { detail: { suja: false } }));
    };
  }, [pendente]);

  const focarJanelaEmEdicao = useCallback(() => {
    if (janelaDona) {
      void focarJanela(janelaDona).catch(() => undefined);
    }
  }, [janelaDona]);

  // Versão nova chegou (assistente, revalidação, publicação): o rascunho de antes passaria por cima dela sem 409.
  const rascunhoOferecido = rascunhoLocal && rascunhoLocal.versaoBase === estado?.plano.versao ? rascunhoLocal : null;

  const restaurarRascunhoLocal = useCallback(() => {
    if (!rascunhoOferecido) return;
    setEstado((e) =>
      e
        ? {
            ...e,
            titulo: rascunhoOferecido.titulo,
            inicio: rascunhoOferecido.inicio,
            fim: rascunhoOferecido.fim,
            conteudo: normalizarAtual.current(rascunhoOferecido.conteudo),
            revisao: e.revisao + 1,
          }
        : e,
    );
    setRascunhoLocal(null);
  }, [rascunhoOferecido]);

  const descartarRascunhoLocal = useCallback(() => {
    setRascunhoLocal(null);
    encerrarRascunhoLocal();
  }, [encerrarRascunhoLocal]);

  // Desktop: desfez até o que o servidor tem, ou descartou a edição.
  const estavaPendente = useRef(false);
  useEffect(() => {
    if (estavaPendente.current && !pendente) encerrarRascunhoLocal();
    estavaPendente.current = pendente;
  }, [pendente, encerrarRascunhoLocal]);
  // Plano de pasta: cada pendente da sessão (este e os das outras abas) já está na guarda pela moldura, com uma linha na
  // pergunta; aqui só se segura o voltar enquanto houver algum.
  const naPasta = !!chave && !!estado?.plano.pastaId;
  const algumNaPasta = useAlgumPendenteNaSessao();
  useGuardaDeSaida(naPasta ? pendente || algumNaPasta : pendente, salvar, { nome: estado?.titulo }, {
    semRegistro: naPasta,
    descartar: ehDesktop() ? abandonarRascunho : undefined,
  });

  /** Volta ao que o servidor tem (o "Descartar" da pergunta de saída). */
  const descartar = useCallback(() => {
    setErroSalvar(null);
    setMensagemDeErro(null);
    setEstado((e) => (e ? { ...e, ...e.salvo, salvoEm: e.revisao, historico: historicoVazio<C>() } : e));
    // O "Descartar tudo" da pasta sai da tela antes de o efeito do "desfez" rodar.
    if (ehDesktop()) abandonarRascunho();
  }, [abandonarRascunho]);

  const receberDoServidor = useCallback((d: PlanoDetalhe<unknown>): boolean => {
    const e = atual.current;
    if (emVoo.current || (e && e.revisao !== e.salvoEm && difereDoSalvo(e))) return false;
    setErroSalvar(null);
    setMensagemDeErro(null);
    aplicarDetalhe(d);
    return true;
  }, [aplicarDetalhe]);

  // A sessão da pasta acompanha a tela: trocar de aba e voltar abre daqui.
  useEffect(() => {
    if (!chave || !id || !estado?.plano.pastaId) return;
    gravarItem(chave, {
      tipo, id, plano: estado.plano, estado, versao: versao.current, pendente, alteracoes: pendente ? Math.max(1, estado.revisao - estado.salvoEm) : 0, salvoAs, falha: mensagemDeErro, conflito: erroSalvar === 'conflito',
    });
  }, [chave, tipo, id, estado, pendente, salvoAs, mensagemDeErro, erroSalvar]);
  useEffect(() => (chave ? registrarVivo(chave, { salvar, descartar, falhaAoSalvar: () => falhaAoSalvar.current, receberDoServidor }) : undefined), [chave, salvar, descartar, receberDoServidor]);

  const alterar = useCallback((mudanca: (e: Estado<C>) => Partial<Estado<C>>) => {
    setEstado((e) => (e ? { ...e, ...mudanca(e), revisao: e.revisao + 1 } : e));
  }, []);

  /** Muda o conteúdo e guarda o de antes para o "Desfazer". Mudança que devolve o mesmo conteúdo não conta. */
  const alterarConteudo = useCallback((mudanca: (c: C) => C, opcoes?: OpcoesDaAlteracao) => {
    setEstado((e) => {
      if (!e) return e;
      const conteudo = mudanca(e.conteudo);
      if (conteudo === e.conteudo) return e;
      const nome = opcoes?.rotulo ? opcoes : (rotularAtual.current?.(e.conteudo, conteudo) ?? { rotulo: 'Alteração', chave: 'alteracao' });
      return { ...e, conteudo, revisao: e.revisao + 1, historico: registrar(e.historico, e.conteudo, nome.rotulo ?? 'Alteração', Date.now(), nome.chave) };
    });
  }, []);

  /** Volta a última alteração do conteúdo. Com `seFor`, só se ela ainda é essa (o "Desfazer" do aviso de uma receita). */
  const desfazer = useCallback((seFor?: string) => {
    setEstado((e) => {
      if (!e || (seFor !== undefined && rotuloDoDesfazer(e.historico) !== seFor)) return e;
      const r = desfazerNoHistorico(e.historico, e.conteudo);
      return r ? { ...e, conteudo: r.conteudo, historico: r.historico, revisao: e.revisao + 1 } : e;
    });
  }, []);

  const refazer = useCallback(() => {
    setEstado((e) => {
      const r = e ? refazerNoHistorico(e.historico, e.conteudo) : null;
      return e && r ? { ...e, conteudo: r.conteudo, historico: r.historico, revisao: e.revisao + 1 } : e;
    });
  }, []);

  const validar = useCallback(async () => {
    if (modelo || !id || !(await salvar())) return null;
    return validarPlano(tipo, id);
  }, [tipo, id, salvar, modelo]);

  const publicar = useCallback(
    /** `liberacao` (bloco E): ausente = libera na hora e avisa, como antes. */
    async (confirmarAvisos: boolean, liberacao?: CorpoDaLiberacao): Promise<ResultadoPublicacao> => {
      if (modelo || !id) return { tipo: 'falha', mensagem: 'Plano não encontrado.' };
      if (!(await salvar())) {
        return { tipo: 'falha', mensagem: falhaAoSalvar.current ?? 'Corrija o título e as datas antes de publicar.', conflito: conflitoAoSalvar.current };
      }
      try {
        const d = await publicarPlano<unknown>(tipo, id, versao.current, confirmarAvisos, liberacao,
          confirmarAvisos ? assinaturasVistas.get(chaveDoItem(tipo, id)) : undefined);
        versao.current = d.plano.versao;
        setEstado((s) => (s ? { ...s, plano: d.plano, versoes: d.versoes } : s));
        // O publicado é o rascunho salvo: o cache fica com ele e o selo do plano nas listas muda junto.
        const salvoAgora = atual.current?.salvo.conteudo;
        if (salvoAgora !== undefined) guardarPlanoSalvo(tipo, { plano: d.plano, versoes: d.versoes, rascunho: salvoAgora });
        return { tipo: 'publicado', numero: d.plano.versaoPublicada, liberarEm: d.plano.liberarEm ?? null };
      } catch (erro) {
        if (erro instanceof ErroApi && erro.codigo === 'PLANO_INVALIDO') return { tipo: 'erros', erros: problemas(erro) };
        if (erro instanceof ErroApi) {
          const destino = destinoDoErro(erro);
          if (destino && 'campo' in destino) return { tipo: 'liberacaoInvalida', mensagem: destino.campo };
        }
        if (erro instanceof ErroApi && erro.codigo === 'CONFIRMAR_AVISOS') {
          guardarAssinatura(chaveDoItem(tipo, id), erro);
          return { tipo: 'avisos', avisos: problemas(erro) };
        }
        if (ehConflito(erro)) {
          setErroSalvar('conflito');
          return { tipo: 'falha', mensagem: TEXTO_DO_CONFLITO_DO_PLANO, conflito: true };
        }
        return { tipo: 'falha', mensagem: textoDoErro(erro) };
      }
    },
    [tipo, id, salvar, modelo],
  );

  let situacao: SituacaoRascunho = 'salvo';
  if (erroSalvar) situacao = erroSalvar;
  else if (salvando) situacao = 'salvando';
  else if (estado && (datasDoPlano(estado).inicio === undefined || datasDoPlano(estado).fim === undefined)) {
    situacao = 'dataInvalida';
  } else if (pendente) situacao = 'pendente';

  return {
    estado,
    erroCarga,
    situacao,
    salvoAs,
    mensagemDeErro,
    /** Por que o último `salvar()` falhou (API ou sem conexão); nulo se foi título/data inválidos. */
    falhaAoSalvar: () => falhaAoSalvar.current,
    /** Há alteração que o servidor ainda não tem. */
    pendente,
    alterar,
    alterarConteudo,
    /** Desfazer e refazer do conteúdo (Ctrl+Z, Ctrl+Shift+Z e o botão "Desfazer: <rótulo>"). */
    desfazer,
    refazer,
    rotuloDoDesfazer: estado ? rotuloDoDesfazer(estado.historico) : null,
    rotuloDoRefazer: estado ? rotuloDoRefazer(estado.historico) : null,
    salvar,
    validar,
    publicar,
    /** Volta ao que o servidor tem, sem buscar de novo. */
    descartar,
    /** Descarta o que está na tela e busca o rascunho do servidor (depois de um conflito). */
    recarregar: () => setRodada((r) => r + 1),
    /** Somente no desktop: indica se outra janela já detém o lock exclusivo deste rascunho. */
    bloqueadoPorJanela,
    focarJanelaEmEdicao,
    /** Somente no desktop: rascunho local recuperado do SQLite criptografado. */
    rascunhoLocal: rascunhoOferecido,
    restaurarRascunhoLocal,
    descartarRascunhoLocal,
  };
}

/**
 * Salva um plano da sessão da pasta (o "Salvar rascunho" da pergunta de saída, o "Salvar rascunho de todos" e o publicar de
 * outra aba): o editor montado salva ele mesmo; o de outra aba, daqui, com a mesma regra. `true` = o servidor tem tudo.
 */
const salvandoDaSessao = new Map<string, Promise<boolean>>();
export function salvarItemDaPasta(chave: string): Promise<boolean> {
  const vivo = operacoesVivas(chave);
  if (vivo) return vivo.salvar();
  const emCurso = salvandoDaSessao.get(chave);
  if (emCurso) return emCurso;
  const item = lerItem(chave);
  if (!item?.estado || !item.pendente) return Promise.resolve(true);
  const e = item.estado as Estado<unknown>;
  const corpo = corpoDoRascunho(e, item.versao);
  if (!corpo) {
    mudarItem(chave, { falha: 'Confira o título e as datas.', conflito: false });
    return Promise.resolve(false);
  }
  const enviado = salvoDe(e);
  const envio = salvarRascunho<unknown>(item.tipo, item.id, corpo).then(
    (d) => {
      mudarItem(chave, { plano: d.plano, versao: d.plano.versao, estado: depoisDeSalvar(e, d, e.revisao, enviado), pendente: false, salvoAs: new Date(), falha: null, conflito: false });
      guardarPlanoSalvo(item.tipo, { plano: d.plano, versoes: d.versoes, rascunho: enviado.conteudo });
      encerrarRascunhoDoDesktop(chaveRecursoPlano(item.tipo, item.id, false), () => !!lerItem(chave)?.pendente);
      return true;
    },
    (erro: unknown) => {
      mudarItem(chave, { falha: ehConflito(erro) ? TEXTO_DO_CONFLITO_DO_PLANO : textoDoErro(erro), conflito: ehConflito(erro) });
      return false;
    },
  ).finally(() => salvandoDaSessao.delete(chave));
  salvandoDaSessao.set(chave, envio);
  return envio;
}

/** Por que o último salvamento do plano da sessão falhou (nulo = não falhou ou foi título/data). */
export const falhaDoItemDaPasta = (chave: string): string | null => operacoesVivas(chave)?.falhaAoSalvar() ?? lerItem(chave)?.falha ?? null;

/** Descarta o que só está na tela (o editor de outra aba abre de novo do que o servidor tem). */
export function descartarItemDaPasta(chave: string) {
  const vivo = operacoesVivas(chave);
  if (vivo) {
    vivo.descartar();
    return;
  }
  const item = lerItem(chave);
  mudarItem(chave, { estado: undefined, pendente: false, falha: null, conflito: false });
  if (item) encerrarRascunhoDoDesktop(chaveRecursoPlano(item.tipo, item.id, false), () => !!lerItem(chave)?.pendente);
}

function resultadoDoErro(erro: unknown): ResultadoDoItem {
  if (erro instanceof ErroApi && erro.codigo === 'PLANO_INVALIDO') return { tipo: 'erros', erros: problemas(erro) };
  if (erro instanceof ErroApi && erro.codigo === 'CONFIRMAR_AVISOS') return { tipo: 'avisos', avisos: problemas(erro) };
  if (ehConflito(erro)) return { tipo: 'conflito' };
  return { tipo: 'falha', mensagem: textoDoErro(erro) };
}

/**
 * Publica agora (e avisa o aluno, o padrão da API) um plano da pasta que NÃO é o aberto: salva antes o que está só na
 * sessão e publica com a versão que a tela conhece (`versao` da lista, se ele nunca foi aberto aqui).
 */
/** Os avisos vão todos: a confirmação assina cada alerta, e o de saúde vem por último. Só os erros são cortados. */
export const problemasNaLinha = (r: ResultadoDoItem): Problema[] => (r.tipo === 'avisos' ? r.avisos : r.tipo === 'erros' ? r.erros.slice(0, 5) : []);

export async function publicarItemDaPasta(tipo: TipoPlano, planoId: string, versaoDaLista: number, confirmarAvisos: boolean): Promise<ResultadoDoItem> {
  const chave = chaveDoItem(tipo, planoId);
  if (lerItem(chave)?.pendente && !(await salvarItemDaPasta(chave))) {
    const item = lerItem(chave);
    return item?.conflito ? { tipo: 'conflito' } : { tipo: 'falha', mensagem: item?.falha ?? 'Confira o título e as datas.' };
  }
  try {
    const d = await publicarPlano<unknown>(tipo, planoId, lerItem(chave)?.versao ?? versaoDaLista, confirmarAvisos, undefined,
      confirmarAvisos ? assinaturasVistas.get(chave) : undefined);
    const item = lerItem(chave);
    if (item) {
      const e = item.estado as Estado<unknown> | undefined;
      mudarItem(chave, { plano: d.plano, versao: d.plano.versao, estado: e ? { ...e, plano: d.plano, versoes: d.versoes } : undefined });
    }
    guardarPlanoSalvo(tipo, d);
    return { tipo: 'publicado', numero: d.plano.versaoPublicada };
  } catch (erro) {
    if (erro instanceof ErroApi && erro.codigo === 'CONFIRMAR_AVISOS') guardarAssinatura(chave, erro);
    return resultadoDoErro(erro);
  }
}
