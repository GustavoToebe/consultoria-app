import { useCallback, useEffect, useRef, useState } from 'react';

import { ErroApi } from '../../api/cliente';
import { publicarPlano, salvarRascunho, validarPlano, receita, salvarConteudoReceita } from '../../api/rotas';
import type { CorpoDaLiberacao } from '../../api/liberacaoDePlano';
import type { PlanoDetalhe, PlanoResumo, Problema, TipoPlano, VersaoResumo } from '../../api/tipos';
import { destinoDoErro } from '../../dominio/liberacaoDePlano';
import { detalheDoModelo } from '../../dominio/modelos';
import { dataDaTelaNaFaixa } from '../../dominio/datasValidas';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { desfazer as desfazerNoHistorico, historicoVazio, refazer as refazerNoHistorico, registrar, rotuloDoDesfazer, rotuloDoRefazer, type Historico } from '../../dominio/historicoDoEditor';
import { textoDoErro } from '../../ui/erros';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { buscarPlanoNaSessao, guardarPlanoSalvo, planoNaSessao, revalidacaoEntra } from './cacheDosPlanos';

export type SituacaoRascunho = 'salvo' | 'pendente' | 'salvando' | 'erro' | 'conflito' | 'dataInvalida';

interface Estado<C> {
  plano: PlanoResumo;
  versoes: VersaoResumo[];
  titulo: string;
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
  inicio: string;
  fim: string;
  conteudo: C;
}

/** A tela difere do que o servidor tem? (o conteúdo é imutável: comparar a referência basta) */
const difereDoSalvo = <C,>(e: Estado<C>) =>
  e.conteudo !== e.salvo.conteudo || e.titulo !== e.salvo.titulo || e.inicio !== e.salvo.inicio || e.fim !== e.salvo.fim;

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
  | { tipo: 'falha'; mensagem: string };

/**
 * O período do plano na tela. O da pasta já vem pronto (a API ignora o do corpo e a pessoa não o edita aqui), então vale
 * como está; plano fora de pasta é editável e segue a faixa do planejamento.
 */
function datasDoPlano(e: { plano: PlanoResumo; inicio: string; fim: string }) {
  if (e.plano.pastaId) return { inicio: dataDaTela(e.inicio), fim: dataDaTela(e.fim) };
  return { inicio: dataDaTelaNaFaixa(e.inicio, 'PLANEJAMENTO'), fim: dataDaTelaNaFaixa(e.fim, 'PLANEJAMENTO') };
}

function estadoDoDetalhe<C>(d: PlanoDetalhe<unknown>, normalizar: (c: unknown) => C): Estado<C> {
  const salvo = { titulo: d.plano.titulo, inicio: dataParaTela(d.plano.inicio), fim: dataParaTela(d.plano.fim), conteudo: normalizar(d.rascunho) };
  return { plano: d.plano, versoes: d.versoes, ...salvo, revisao: 0, salvoEm: 0, salvo, historico: historicoVazio<C>() };
}

function problemas(erro: ErroApi): Problema[] {
  return erro.campos.map((c) => ({ caminho: c.field, mensagem: c.message }));
}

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
  // Plano do aluno já guardado na sessão (aberto antes ou pré-carregado pelo seletor): abre na hora e revalida embaixo.
  const [inicial] = useState(() => (modelo ? undefined : planoNaSessao<unknown>(tipo, id)));
  const [estado, setEstado] = useState<Estado<C> | null>(() => (inicial ? estadoDoDetalhe(inicial, normalizar) : null));
  const [erroCarga, setErroCarga] = useState<unknown>(null);
  const [rodada, setRodada] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<'erro' | 'conflito' | null>(null);
  /** Texto do último erro ao salvar (da API, ou "Confira a internet…" sem conexão). */
  const [mensagemDeErro, setMensagemDeErro] = useState<string | null>(null);
  /** Quando o último salvamento desta tela terminou; nulo = ainda não salvou aqui. */
  const [salvoAs, setSalvoAs] = useState<Date | null>(null);

  const atual = useRef<Estado<C> | null>(null);
  const versao = useRef(inicial?.plano.versao ?? 0);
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
      const { inicio, fim } = datasDoPlano(e);
      if (inicio === undefined || fim === undefined || !e.titulo.trim()) {
        falhaAoSalvar.current = null;
        return Promise.resolve(false);
      }
      const enviada = e.revisao;
      const enviado: Salvo<C> = { titulo: e.titulo, inicio: e.inicio, fim: e.fim, conteudo: e.conteudo };
      setSalvando(true);
      const envio = (modelo ? salvarConteudoReceita(id, { nome: e.titulo.trim(), conteudo: e.conteudo, versao: versao.current }).then(detalheDoModelo) : salvarRascunho<C>(tipo, id, {
        titulo: e.titulo.trim(),
        inicio,
        fim,
        conteudo: e.conteudo,
        versao: versao.current,
      })).then(
        (d) => {
          versao.current = d.plano.versao;
          setErroSalvar(null);
          falhaAoSalvar.current = null;
          setMensagemDeErro(null);
          setSalvoAs(new Date());
          // Em pasta o servidor ignora o período enviado e usa o da pasta: a tela passa a mostrar o que ele guardou.
          const daPasta = d.plano.pastaId ? { inicio: dataParaTela(d.plano.inicio), fim: dataParaTela(d.plano.fim) } : {};
          setEstado((s) => (s ? {
            ...s, ...daPasta, plano: d.plano, versoes: d.versoes, salvoEm: Math.max(s.salvoEm, enviada),
            // O que acabou de ir é o que o servidor tem (e, se nada mudou no meio, a tela também: o selo volta a "Salvo").
            salvo: { ...enviado, ...daPasta },
          } : s));
          if (atual.current) atual.current = { ...atual.current, salvoEm: enviada };
          if (!modelo) guardarPlanoSalvo(tipo, { plano: d.plano, versoes: d.versoes, rascunho: enviado.conteudo });
          return true;
        },
        (erro: unknown) => {
          setErroSalvar(erro instanceof ErroApi && erro.codigo === 'CONFLITO_EDICAO' ? 'conflito' : 'erro');
          falhaAoSalvar.current = textoDoErro(erro);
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
  }, [tipo, id, modelo]);

  // Nada é salvo sozinho: com alteração pendente, sair da tela pergunta antes ("Salvar e sair", "Sair sem salvar" ou
  // "Continuar editando"). Desfazer até o que o servidor tem não deixa nada pendente.
  const pendente = !!estado && estado.revisao !== estado.salvoEm && difereDoSalvo(estado);
  useGuardaDeSaida(pendente, salvar, { nome: estado?.titulo });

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
        return { tipo: 'falha', mensagem: falhaAoSalvar.current ?? 'Corrija o título e as datas antes de publicar.' };
      }
      try {
        const d = await publicarPlano<unknown>(tipo, id, versao.current, confirmarAvisos, liberacao);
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
          return { tipo: 'avisos', avisos: problemas(erro) };
        }
        if (erro instanceof ErroApi && erro.codigo === 'CONFLITO_EDICAO') setErroSalvar('conflito');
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
    /** Descarta o que está na tela e busca o rascunho do servidor (depois de um conflito). */
    recarregar: () => setRodada((r) => r + 1),
  };
}
