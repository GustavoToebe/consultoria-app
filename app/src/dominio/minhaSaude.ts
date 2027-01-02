import type { AlertasDoTreino, Cuidado, CuidadoDoAluno, CuidadoInformado, MotivoNoAviso, OrigemDoCuidado, RelatoDeDor, SituacaoDoCuidado } from '../api/tipos';
import type { TipoSelo } from '../ui/Selo';
import { dataEmBrasilia } from './agendaPresencial';
import { camposDoTipo, REGIOES, rotuloDoTipo, temLado, textoDaRegiao, tituloDoCuidado } from './cuidados';
import { dataParaTela } from './formatos';

/**
 * Cuidados vistos de fora da ficha (`docs/planos/cuidados-de-saude.md`, A2): de onde veio cada um, "Minha saúde" do aluno,
 * "Senti dor" e o aviso de exercício. Regra pura. O app mostra o que foi informado e por quem; não conclui nada.
 */

const dia = (instante: string) => dataParaTela(dataEmBrasilia(instante));

const COMO_CHEGOU: Record<OrigemDoCuidado, string> = { FICHA: 'na ficha', ALUNO: 'pelo app', TREINO: 'durante o treino' };

/** "Informado por Ana pelo app em 02/01/2027". */
export const origemDoCuidado = (c: Pick<Cuidado, 'origem' | 'informadoPor' | 'informadoEm'>): string =>
  `Informado${c.informadoPor ? ` por ${c.informadoPor}` : ''} ${COMO_CHEGOU[c.origem]} em ${dia(c.informadoEm)}`;

export const textoDoRelato = (r: RelatoDeDor): string =>
  `${dataParaTela(r.em)}, intensidade ${r.intensidade} de 10${r.exercicio ? ` em ${r.exercicio}` : ''}`;

/** Para o aluno: o descartado é "Encerrado pela equipe", sem o motivo. */
export function situacaoParaOAluno(s: SituacaoDoCuidado): { texto: string; tipo: TipoSelo } {
  if (s === 'INFORMADO') return { texto: 'Falta confirmar', tipo: 'atencao' };
  if (s === 'CONFIRMADO') return { texto: 'Visto pela equipe', tipo: 'informacao' };
  if (s === 'RESOLVIDO') return { texto: 'Resolvido', tipo: 'neutro' };
  return { texto: 'Encerrado pela equipe', tipo: 'neutro' };
}

export const podeEditarMeuCuidado = (c: Pick<CuidadoDoAluno, 'situacao'>): boolean => c.situacao === 'INFORMADO';
export const podePedirCorrecao = (c: Pick<CuidadoDoAluno, 'situacao' | 'correcaoPedida'>): boolean =>
  !c.correcaoPedida && (c.situacao === 'CONFIRMADO' || c.situacao === 'RESOLVIDO');

/** "Joelho dolorido · Lesão ou dor · Joelho direito": o cuidado respondido na anamnese, numa linha. */
export function textoDoInformado(c: CuidadoInformado): string {
  const titulo = tituloDoCuidado({ tipo: c.tipo, codigo: c.codigo ?? null, nomeDoAlimento: c.nomeDoAlimento ?? null, oQue: c.oQue ?? null, grupoDoAlimento: null });
  const regiao = textoDaRegiao({ regiao: c.regiao ?? null, regiaoTexto: c.regiaoTexto ?? null, lado: c.lado ?? null });
  const partes = [rotuloDoTipo(c.tipo), regiao, c.nomeDoAlimento || c.codigo ? c.oQue : null];
  return [titulo, ...partes.filter((t) => t && t !== titulo)].join(' · ');
}

/** O corpo do envio (só os campos do tipo) ou o que falta preencher. */
export function analisarMeuCuidado(f: CuidadoInformado): { corpo: CuidadoInformado | null; motivo: string | null } {
  const campos = camposDoTipo(f.tipo);
  const nome = f.nomeDoAlimento?.trim() || null;
  const oQue = f.oQue?.trim() || null;
  const regiao = campos.regiao ? f.regiao ?? null : null;
  const regiaoTexto = regiao === 'OUTRA' ? f.regiaoTexto?.trim() || null : null;
  const codigo = campos.alimento ? f.codigo ?? null : null;
  const falta = campos.regiao && !regiao ? 'Escolha a região do corpo'
    : regiao === 'OUTRA' && !regiaoTexto ? 'Escreva qual é a região'
      : f.tipo === 'ALERGIA_ALIMENTAR' && !codigo && !nome ? 'Informe o alimento'
        : !campos.regiao && !codigo && !nome && !oQue && f.tipo !== 'GESTACAO_E_POS_PARTO' ? 'Escreva o que é' : null;
  if (falta) return { corpo: null, motivo: falta };
  return {
    motivo: null,
    corpo: {
      ...f, codigo, nomeDoAlimento: campos.alimento && !codigo ? nome : null, oQue, regiao, regiaoTexto,
      lado: regiao && temLado(regiao) ? f.lado ?? null : null, gravidadeInformada: f.gravidadeInformada?.trim() || null,
      inicio: f.inicio || null,
    },
  };
}

/** As regiões que não têm exercício classificado: a tela avisa ao cadastrar. */
export const regiaoSemAviso = (regiao: string | null | undefined): boolean => regiao === 'TORACICA' || regiao === 'PE' || regiao === 'OUTRA';
export const rotuloDaRegiao = (valor: string): string => REGIOES.find((r) => r.valor === valor)?.rotulo ?? valor;

export interface AvisoDoExercicio {
  /** "Não usar" em região principal ou marca. */
  forte: boolean;
  /** Só região de apoio: ícone e texto neutro. */
  discreto: boolean;
  texto: string;
}

/** O aviso na linha do exercício; nulo sem nada a conferir. Nunca diz que o exercício é seguro ou liberado. */
export function avisoDoExercicio(alertas: AlertasDoTreino | null | undefined, exercicioId: string | null | undefined): AvisoDoExercicio | null {
  const achado = exercicioId ? alertas?.exercicios.find((e) => e.exercicioId === exercicioId) : undefined;
  if (!alertas || !achado) {
    return alertas && exercicioId && alertas.semRegioes.includes(exercicioId)
      ? { forte: false, discreto: true, texto: 'Regiões não informadas' } : null;
  }
  return avisoDoAchado(alertas.restrito, achado);
}

/** O mesmo para o movimento da mobilidade, pelo nome (os da biblioteca; escrito à mão não avisa). */
export function avisoDoMovimento(alertas: AlertasDoTreino | null | undefined, nome: string): AvisoDoExercicio | null {
  const chave = nome.trim().toLowerCase();
  const achado = alertas?.movimentos?.find((m) => m.nome === chave);
  return alertas && achado ? avisoDoAchado(alertas.restrito, achado) : null;
}

function avisoDoAchado(restrito: boolean, achado: { naoUsar: boolean; motivos: MotivoNoAviso[] }): AvisoDoExercicio {
  if (restrito) return { forte: false, discreto: false, texto: 'Há uma restrição para este item. Fale com o responsável.' };
  const discreto = achado.motivos.every((m) => m.como === 'APOIO');
  const partes = [...new Set(achado.motivos.map((m) => (m.como === 'APOIO' ? `${m.detalhe} (apoio)` : m.detalhe)))].join(', ');
  return { forte: achado.naoUsar, discreto, texto: `${partes}: ${achado.naoUsar ? 'não usar' : discreto ? 'confira' : 'com cuidado'}` };
}
