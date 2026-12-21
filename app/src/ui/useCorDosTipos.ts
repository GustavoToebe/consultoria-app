import type { Configuracao, PapelDaSerie } from '../api/tipos';
import { corDeIdentificacaoDoTipo, marcadorDoTipoDeSerie, type MarcadorDoTipo } from '../dominio/coresDeSerie';
import { corDoTipoDeSerie } from '../dominio/corDaSerie';
import { tipoPorCodigo } from '../dominio/metodologia';
import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import { useTema } from '../tema/TemaProvider';
import type { CorDeIdentificacao } from '../tema/tokens';
import { corDaSerie } from './pinturaDaSerie';

/** A cor de uma série na tela: a da linha e da faixa, a do selo do tipo (nula no modo "Cor de ação") e o marcador não-cor. */
export interface CorDaSerieNaTela {
  cor: string | null;
  categoria: CorDeIdentificacao | null;
  /** Só com o modo daltônico e com a cor do tipo (selo e faixa); senão nulo. */
  marcador: MarcadorDoTipo | null;
}

const SEM_COR: CorDaSerieNaTela = { cor: null, categoria: null, marcador: null };

/**
 * As cores dos tipos de série no treinador (`docs/planos/cores-e-acessibilidade-21-12.md`), no editor de treino e na Marca: a
 * cor do treinador (`TipoDeSerie.cor`, HEX derivado por tema) ou a padrão do código/papel, com o modo daltônico, o contraste
 * alto e a preferência "Cor das séries" (`daSerie`: no modo de ação, a cor de ação e o selo neutro, `ui/pinturaDaSerie`). Sem
 * metodologia, o tipo vem da padrão. O aluno, que já recebe a cor resolvida, usa `ui/CamadaDaSerie.useCorDaSerie`.
 */
export function useCorDosTipos(config?: Configuracao | null) {
  const { cores, variante, identificacao, preferencias } = useTema();
  const cfg = config ?? CONFIGURACAO_PADRAO;
  const modo = preferencias?.corDasSeries ?? 'TIPO';
  const daltonico = preferencias?.modoDaltonico ?? false;
  const contrasteAlto = preferencias?.contraste === 'ALTO';
  const marcadorDe = (codigo: string | null | undefined, papel: PapelDaSerie | null | undefined) =>
    daltonico ? marcadorDoTipoDeSerie(codigo, papel, tipoPorCodigo(cfg, codigo)?.nome) : null;

  /**
   * A cor do tipo pelo que se tem dele (a Marca passa o rascunho, ainda fora da `config`): sempre a do tipo, também no modo
   * de ação. Sem cor (papel "Outro"), `null`.
   */
  const doTipo = (codigo: string | null | undefined, papel: PapelDaSerie | null | undefined, cor?: string | null): CorDeIdentificacao | null =>
    corDeIdentificacaoDoTipo(corDoTipoDeSerie(codigo, papel, cor, { modoDaltonico: daltonico }), identificacao, cores, variante, contrasteAlto);

  /** Cor da série do tipo `codigo` (nulo = cardio ou sem tipo: sem cor). */
  const daSerie = (codigo: string | null | undefined): CorDaSerieNaTela => {
    if (!codigo) return SEM_COR;
    const tipo = tipoPorCodigo(cfg, codigo);
    const papel = tipo?.papel ?? null;
    const { cor, categoria } = corDaSerie(modo, corDoTipoDeSerie(codigo, papel, tipo?.cor, { corDasSeries: modo, modoDaltonico: daltonico }), identificacao, cores, variante, contrasteAlto);
    return { cor, categoria, marcador: categoria ? marcadorDe(codigo, papel) : null };
  };

  /**
   * Cor do ladrilho do tipo no Resumo (e do selo "N de trabalho"): sempre a do tipo (também no modo de ação) e só pelo código e
   * pela cor do treinador, sem o papel (tipo criado sem cor fica neutro, como antes).
   */
  const doResumo = (codigo: string): Omit<CorDaSerieNaTela, 'cor'> => {
    const categoria = doTipo(codigo, null, tipoPorCodigo(cfg, codigo)?.cor);
    return { categoria, marcador: categoria ? marcadorDe(codigo, tipoPorCodigo(cfg, codigo)?.papel) : null };
  };

  return { daSerie, doResumo, doTipo };
}
