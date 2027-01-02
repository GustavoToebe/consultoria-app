import type { DiaDeCicloApi } from '../api/tipos';
import {
  diasDeMenstruacaoRegistrada, DIAS_MAXIMOS_DA_MENSTRUACAO, diferencaEmDias, ehCicloNatural, podeTerminarHoje, registroEmAndamento,
  type RegistroDeCiclo, type ConfigDoCiclo, type EnergiaDoDia, type HumorDoDia, type SonoDoDia,
} from './cicloMenstrual';
import { somarDias } from './formatos';

/** O que a aluna registra num dia, e como isso é salvo sozinho e marcado no calendário. Regra pura, sem React. */
export interface DiaMarcado {
  fluxo: string | null;
  colica: string | null;
  energia: EnergiaDoDia | null;
  sono: SonoDoDia | null;
  humor: HumorDoDia | null;
  sintomas: string[];
  observacao: string | null;
}

export function diaMarcado(gravado?: DiaDeCicloApi | null): DiaMarcado {
  return {
    fluxo: gravado?.fluxo ?? null, colica: gravado?.colica ?? null, energia: gravado?.energia ?? null, sono: gravado?.sono ?? null,
    humor: gravado?.humor ?? null, sintomas: gravado?.sintomas ?? [], observacao: gravado?.observacao ?? null,
  };
}

/** Espelho da API: sem nada marcado o dia não existe. "Sem cólica" é uma marca (diferente de `diaTemMarca`, do calendário). */
export function diaEstaVazio(dia: DiaMarcado): boolean {
  return !dia.fluxo && !dia.colica && !dia.energia && !dia.sono && !dia.humor && dia.sintomas.length === 0 && !dia.observacao?.trim();
}

/** Um toque marca, outro desmarca. */
export function alternar<C extends 'fluxo' | 'colica' | 'energia' | 'sono' | 'humor'>(
  dia: DiaMarcado, campo: C, valor: NonNullable<DiaMarcado[C]>,
): DiaMarcado {
  return { ...dia, [campo]: dia[campo] === valor ? null : valor };
}

export function alternarSintoma(dia: DiaMarcado, sintoma: string): DiaMarcado {
  const tem = dia.sintomas.includes(sintoma);
  return { ...dia, sintomas: tem ? dia.sintomas.filter((s) => s !== sintoma) : [...dia.sintomas, sintoma] };
}

export interface SalvamentoDoDia {
  dia: DiaMarcado;
  situacao: 'SALVANDO' | 'SALVO' | 'ERRO';
  podeDesfazer: boolean;
  /** Só com `ERRO`. */
  erro?: unknown;
}

/**
 * Salvar sozinho: um envio por vez em cada dia, sempre com o último estado. Falha só aparece se o que falhou era o último.
 * Desfazer volta um passo. A observação deve ser marcada ao sair do campo, não a cada letra, para o Desfazer valer.
 */
export function criarFilaDoDia(porta: {
  gravar: (data: string, id: string, dia: DiaMarcado) => Promise<unknown>;
  apagar: (data: string) => Promise<unknown>;
  novoId: () => string;
  aoMudar: () => void;
  /** Falso depois do "Sair" ou da troca de usuário: o que é de uma pessoa nunca sai com a sessão de outra. */
  mesmaSessao: () => boolean;
}) {
  interface Item {
    id: string;
    atual: DiaMarcado;
    anterior: DiaMarcado | null;
    enviando: boolean;
    situacao: SalvamentoDoDia['situacao'];
    erro?: unknown;
  }
  const itens = new Map<string, Item>();

  async function enviar(data: string): Promise<void> {
    const item = itens.get(data);
    if (!item || item.enviando) return;
    item.enviando = true;
    let dia: DiaMarcado | undefined;
    do {
      // Antes de cada envio, inclusive o que ficou na fila durante o anterior. Mudou a sessão: a fila se esvazia.
      if (!porta.mesmaSessao()) { itens.clear(); break; }
      dia = item.atual;
      item.situacao = 'SALVANDO';
      item.erro = undefined;
      porta.aoMudar();
      try {
        await (diaEstaVazio(dia) ? porta.apagar(data) : porta.gravar(data, item.id, dia));
        item.situacao = 'SALVO';
      } catch (erro) {
        item.situacao = 'ERRO';
        item.erro = erro;
      }
    } while (item.atual !== dia);
    item.enviando = false;
    porta.aoMudar();
  }

  return {
    /** `gravado`: o dia como veio da API; só vale na primeira marca, depois a fila já sabe o estado. */
    marcar(data: string, dia: DiaMarcado, gravado?: DiaDeCicloApi | null): Promise<void> {
      const item: Item = itens.get(data)
        ?? { id: gravado?.id ?? porta.novoId(), atual: diaMarcado(gravado), anterior: null, enviando: false, situacao: 'SALVO' as const };
      itens.set(data, item);
      item.anterior = item.atual;
      item.atual = dia;
      return enviar(data);
    },
    desfazer(data: string): Promise<void> {
      const item = itens.get(data);
      if (!item?.anterior) return Promise.resolve();
      item.atual = item.anterior;
      item.anterior = null;
      return enviar(data);
    },
    tentarDeNovo: enviar,
    /** Nulo = nada foi marcado neste dia desde que a tela abriu: vale o que veio da API. */
    estado(data: string): SalvamentoDoDia | null {
      const item = itens.get(data);
      return item ? { dia: item.atual, situacao: item.situacao, podeDesfazer: item.anterior !== null, erro: item.erro } : null;
    },
  };
}

/** Os dias da API com o que ela marcou nesta tela por cima: uma recarga no meio não apaga o que ainda está sendo salvo. */
export function diasDaTela(gravados: readonly DiaDeCicloApi[], marcados: Readonly<Record<string, SalvamentoDoDia>>): DiaDeCicloApi[] {
  const ids = new Map(gravados.map((d) => [d.data, d.id]));
  return [
    ...gravados.filter((d) => !marcados[d.data]),
    ...Object.entries(marcados).filter(([, s]) => !diaEstaVazio(s.dia)).map(([data, s]) => ({ id: ids.get(data) ?? data, data, ...s.dia })),
  ];
}

export type BotaoDoCiclo = { acao: 'COMECOU' } | { acao: 'TERMINOU' | 'INFORMAR_FIM'; registro: RegistroDeCiclo };

/**
 * O botão principal. Nulo = não há o que oferecer: outro momento, ou hoje já está num período registrado. Com período em
 * andamento, "Terminou hoje" vale até 15 dias depois do início; depois ela informa quando terminou.
 */
export function botaoDoCiclo(registros: readonly RegistroDeCiclo[], config: ConfigDoCiclo): BotaoDoCiclo | null {
  const aberto = registroEmAndamento(registros);
  if (aberto) return { acao: podeTerminarHoje(aberto, config.hoje) ? 'TERMINOU' : 'INFORMAR_FIM', registro: aberto };
  if (!ehCicloNatural(config.momentos, config.hoje) || diasDeMenstruacaoRegistrada(registros, config.hoje).has(config.hoje)) return null;
  return { acao: 'COMECOU' };
}

/** "Sua menstruação começou neste dia? Marcar": só sugere, nunca grava. Não aparece se abrir um período aqui cruzaria outro. */
export function sugereInicio(registros: readonly RegistroDeCiclo[], config: ConfigDoCiclo, data: string, dia: DiaMarcado): boolean {
  return !!dia.fluxo && data <= config.hoje && ehCicloNatural(config.momentos, data) && ehCicloNatural(config.momentos, config.hoje)
    && !registroEmAndamento(registros) && registros.every((r) => r.fim != null && r.fim < data);
}

/** Dia futuro fica desabilitado, com este motivo no rótulo. */
export const MOTIVO_DO_DIA_FUTURO = 'Este dia ainda não chegou.';

/** Do primeiro dia tocado (ou arrastado) ao último, em qualquer ordem. */
export function periodoSelecionado(primeiro: string, ultimo: string): { inicio: string; fim: string } {
  return primeiro <= ultimo ? { inicio: primeiro, fim: ultimo } : { inicio: ultimo, fim: primeiro };
}

/** "Marcar período" por toque: o primeiro dia, depois o último (o mesmo dia duas vezes vale um dia só). Com os dois, começa de novo. */
export function tocarNoPeriodo(marcado: { primeiro: string; ultimo: string | null } | null, data: string): { primeiro: string; ultimo: string | null } {
  if (!marcado || (marcado.ultimo !== null && marcado.ultimo !== marcado.primeiro)) return { primeiro: data, ultimo: null };
  return { primeiro: marcado.primeiro, ultimo: data };
}

/** O que impede "Salvar período", em uma frase; nulo = pode salvar. As mesmas recusas da API, antes do envio. */
export function motivoParaNaoSalvarPeriodo(
  periodo: { inicio: string; fim: string }, registros: readonly RegistroDeCiclo[], config: ConfigDoCiclo,
): string | null {
  const { inicio, fim } = periodo;
  if (fim > config.hoje) return MOTIVO_DO_DIA_FUTURO;
  if (inicio < somarDias(config.hoje, -3 * 365)) return 'Use uma data dos últimos três anos.';
  if (diferencaEmDias(inicio, fim) > DIAS_MAXIMOS_DA_MENSTRUACAO) return 'O último dia pode ser até 15 dias depois do primeiro.';
  if (!ehCicloNatural(config.momentos, inicio)) return 'Nesta data o seu momento não é o Ciclo natural.';
  if (registros.some((r) => inicio <= (r.fim ?? '9999-12-31') && r.inicio <= fim)) return 'Este período cruza outro já registrado.';
  return null;
}
