import { dataSemAnoCorrente } from './barraDoEditor';
import { dataParaTela } from './formatos';

/**
 * Textos do cabeçalho dos editores de plano (pedido de 10/12): o passo da pasta na trilha, o subtítulo que não repete o
 * título e a dica do período na Configuração. Nunca "—" no lugar de uma data que falta: diz o que há ou que não há.
 */

/**
 * Passo da pasta na trilha. `inicio` e `fim` em ISO (`2026-12-08`), como vêm do plano. Com o período, "Pasta 08/12–22/12"
 * (ano só se não for o corrente); com uma data só, "Pasta desde 08/12" ou "Pasta até 22/12"; sem período, o nome da pasta
 * (se quem monta o tiver) ou "Pasta sem período".
 */
export function rotuloDaPasta(p: { inicio?: string | null; fim?: string | null; nome?: string | null }, agora: Date = new Date()): string {
  const data = (iso?: string | null) => (iso ? dataSemAnoCorrente(dataParaTela(iso), agora) : '');
  const inicio = data(p.inicio);
  const fim = data(p.fim);
  if (inicio && fim) return `Pasta ${inicio}–${fim}`;
  if (inicio) return `Pasta desde ${inicio}`;
  if (fim) return `Pasta até ${fim}`;
  return p.nome?.trim() || 'Pasta sem período';
}

/** Sem acento, sem caixa e sem espaço sobrando: "Treino de  Ana " e "treino de ana" são o mesmo texto. */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
}

/** O subtítulo só aparece quando diz algo: vazio ou igual ao título (sem acento, caixa nem espaços) vira `undefined`. */
export function subtituloVisivel(titulo: string | null | undefined, subtitulo: string | null | undefined): string | undefined {
  const s = subtitulo?.trim();
  if (!s) return undefined;
  return normalizar(s) === normalizar(titulo ?? '') ? undefined : s;
}

/**
 * Dica do período embaixo do Título na Configuração do plano da pasta. `inicio` e `fim` no formato da tela (`08/12/2026`),
 * como o rascunho os guarda; o período vem da pasta e só muda lá.
 */
export function dicaDoPeriodo(inicio: string | null | undefined, fim: string | null | undefined, agora: Date = new Date()): string {
  const i = inicio ? dataSemAnoCorrente(inicio, agora) : '';
  const f = fim ? dataSemAnoCorrente(fim, agora) : '';
  const mudar = 'Para mudar, edite a pasta na ficha do aluno.';
  if (i && f) return `Período da pasta: ${i} a ${f}. ${mudar}`;
  if (i) return `Período da pasta: desde ${i}. ${mudar}`;
  if (f) return `Período da pasta: até ${f}. ${mudar}`;
  return 'A pasta ainda não tem período. Para definir, edite a pasta na ficha do aluno.';
}

/**
 * A "Configuração do plano" nasce recolhida em todos os editores (pedido de 11/12), sem lembrar o estado entre aberturas.
 * Abre sozinha só quando: a pessoa foi levada a uma pendência num campo dela (`pendencia`), ou o plano do aluno ainda não tem
 * o campo obrigatório dela (o Título, que a API exige ao salvar: vazio só no plano recém-criado). O modelo não tem campo
 * obrigatório nela (o nome mora no topo), então abre recolhido também.
 */
export function configuracaoComecaAberta(e: { pendencia: boolean; modelo: boolean; titulo: string }): boolean {
  return e.pendencia || (!e.modelo && e.titulo.trim() === '');
}
