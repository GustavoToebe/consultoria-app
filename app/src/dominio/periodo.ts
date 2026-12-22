import { dataDaTelaNaFaixa, erroDaData } from './datasValidas';
import { dataDaTela, dataParaTela, somarDias } from './formatos';

/**
 * Período sugerido para uma pasta nova: começa em `hoje` e dura `dias` dias contando o primeiro (15/02 + 30 dias =
 * 16/03). Sem prazo no cadastro do aluno, só o início vem preenchido.
 */
export function periodoInicial(hoje: string, dias: number | null | undefined): { inicio: string; fim: string } {
  const inicio = dataParaTela(hoje);
  if (!dias || dias < 1) return { inicio, fim: '' };
  return { inicio, fim: dataParaTela(somarDias(hoje, dias - 1)) };
}

/** Quantos dias o período tem, contando o primeiro e o último (01/11 a 15/11 = 15); nulo se faltar data ou o fim vier antes. */
export function diasDoPeriodo(inicio: string, fim: string): number | null {
  const ini = dataDaTelaNaFaixa(inicio, 'PLANEJAMENTO');
  const fi = dataDaTelaNaFaixa(fim, 'PLANEJAMENTO');
  if (!ini || !fi || fi < ini) return null;
  return Math.round((Date.parse(fi) - Date.parse(ini)) / 86_400_000) + 1;
}

/**
 * Fim que acompanha o início enquanto o treinador não editou o fim à mão (reunião de 29/10, A05): início + dias - 1.
 * Início incompleto ou inválido devolve nulo, e o fim que já estava na tela fica.
 */
export function fimQueAcompanha(inicio: string, dias: number | null): string | null {
  const ini = dataDaTelaNaFaixa(inicio, 'PLANEJAMENTO');
  if (!ini || !dias || dias < 1) return null;
  return dataParaTela(somarDias(ini, dias - 1));
}

/** Próximo ciclo: começa no dia seguinte ao fim do plano e dura o mesmo tanto (tudo editável). */
export function proximoPeriodo(p: { inicio: string | null; fim: string | null }): { inicio: string; fim: string } {
  if (!p.fim) return { inicio: '', fim: '' };
  const inicio = somarDias(p.fim, 1);
  if (!p.inicio) return { inicio: dataParaTela(inicio), fim: '' };
  const dias = Math.round((Date.parse(p.fim) - Date.parse(p.inicio)) / 86_400_000);
  return { inicio: dataParaTela(inicio), fim: dataParaTela(somarDias(inicio, dias)) };
}

const SUFIXO_RENOVADA = ' (renovada)';

/** O título da pasta renovada: o sufixo entra uma vez só (renovar de novo não acumula) e nunca é cortado pelo limite de 120. */
export function tituloRenovado(titulo: string): string {
  const base = titulo.replace(/(\s*\(renovada\))+\s*$/i, '').trim();
  return `${base.slice(0, 120 - SUFIXO_RENOVADA.length)}${SUFIXO_RENOVADA}`;
}

/**
 * "Renovar para o próximo ciclo": o que o app manda a `POST /pastas/{id}/replicar` sem abrir formulário. O período segue o de
 * `proximoPeriodo`; pasta sem fim usa o ciclo do aluno a partir de hoje (como a pasta nova). O título leva "(renovada)"
 * para não repetir o da origem na lista. `texto` é o período como aparece na confirmação.
 */
export function dadosDaRenovacao(
  pasta: { titulo: string; inicio: string | null; fim: string | null },
  hoje: string,
  diasAtualizacao: number | null | undefined,
): { titulo: string; inicio: string | null; fim: string | null; texto: string; erro: string | null } {
  const sugestao = pasta.fim ? proximoPeriodo(pasta) : periodoInicial(hoje, diasAtualizacao);
  // Período fora da faixa (pasta de origem com ano absurdo, ou a renovação passando do limite): nada é enviado.
  const erro = erroDaData(sugestao.inicio, 'Início da pasta nova', 'PLANEJAMENTO', hoje) ?? erroDaData(sugestao.fim, 'Fim da pasta nova', 'PLANEJAMENTO', hoje);
  const inicio = erro ? null : dataDaTela(sugestao.inicio) ?? null;
  const fim = erro ? null : dataDaTela(sugestao.fim) ?? null;
  const texto = inicio && fim ? `${sugestao.inicio} a ${sugestao.fim}` : inicio ? `a partir de ${sugestao.inicio}` : 'sem período definido';
  return { titulo: tituloRenovado(pasta.titulo), inicio, fim, texto, erro };
}

/**
 * Ciclo de atualização que vale para o aluno: o dele; sem valor próprio, o padrão da consultoria (pedido do Saraiva em
 * 17/10, para não repetir o mesmo número em cada cadastro); sem nenhum, nulo.
 */
export function cicloDoAluno(doAluno: number | null | undefined, padraoDaConsultoria: number | null | undefined): number | null {
  return doAluno ?? padraoDaConsultoria ?? null;
}

/** "15 dias"; sem valor próprio vale o herdado: "Padrão da consultoria (20 dias)", ou só "Padrão da consultoria" sem o número. */
export function textoDoCiclo(doAluno: number | null | undefined, padraoDaConsultoria: number | null | undefined): string {
  if (doAluno) return `${doAluno} dias`;
  return padraoDaConsultoria ? `Padrão da consultoria (${padraoDaConsultoria} dias)` : 'Padrão da consultoria';
}

/** "04/01 · em 14 dias": o fim de uma pasta que começasse `hoje` ({@link periodoInicial}); sem ciclo, nulo. */
export function proximaAtualizacao(hoje: string, ciclo: number | null): string | null {
  if (!ciclo || ciclo < 1) return null;
  const faltam = ciclo - 1;
  const quando = faltam === 0 ? 'hoje' : faltam === 1 ? 'em 1 dia' : `em ${faltam} dias`;
  return `${periodoInicial(hoje, ciclo).fim.slice(0, 5)} · ${quando}`;
}
