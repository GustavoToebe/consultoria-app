import type { Suplemento, SuplementoDaBiblioteca } from '../api/tipos';
import { SEM_DADO } from './formatos';
import { linkParaAbrir } from './links';

/**
 * Regras de apresentação dos suplementos da biblioteca (sem tela). O suplemento é só nome, marca, categoria, porção,
 * sabores e link: nada aqui soma, calcula nem sugere dose. Ausência de dado é "—".
 */

export const MAX_SABORES = 20;

/** Tamanho máximo do cupom (igual à API: 40 caracteres depois do strip; a tela limita a digitação). */
export const MAX_CUPOM = 40;

/** "2 dosadores (15g) · 30 porções". Número puro vira "N porções"; texto ("cerca de 26") ganha "porções". */
export function descricaoDaPorcao(s: Pick<SuplementoDaBiblioteca, 'porcao' | 'porcoesPorEmbalagem'>): string {
  const porcao = s.porcao?.trim() || SEM_DADO;
  const total = s.porcoesPorEmbalagem?.trim();
  if (!total) return porcao;
  const rotulo = /^\d+$/.test(total) ? (total === '1' ? '1 porção' : `${total} porções`) : `${total} porções`;
  return `${porcao} · ${rotulo}`;
}

export function saboresParaTela(s: Pick<SuplementoDaBiblioteca, 'sabores'>): string {
  return s.sabores.length ? s.sabores.join(', ') : SEM_DADO;
}

/** Marca e categoria numa linha só ("Heavy Suppz · Whey"); o que faltar some. */
export function marcaECategoria(s: Pick<SuplementoDaBiblioteca, 'marca' | 'categoria'>): string {
  const partes = [s.marca?.trim(), s.categoria?.trim()].filter((p): p is string => !!p);
  return partes.length ? partes.join(' · ') : SEM_DADO;
}

/** Texto digitado separado por vírgula → lista sem vazios nem repetidos (ignora caixa), no máximo `MAX_SABORES`. */
export function saboresDoTexto(texto: string): string[] {
  const vistos = new Set<string>();
  const lista: string[] = [];
  for (const bruto of texto.split(',')) {
    const s = bruto.trim().replace(/\s+/g, ' ');
    const chave = s.toLocaleLowerCase('pt-BR');
    if (!s || vistos.has(chave)) continue;
    vistos.add(chave);
    lista.push(s);
  }
  return lista.slice(0, MAX_SABORES);
}

export function saboresParaCampo(sabores: string[]): string {
  return sabores.join(', ');
}

/** Tamanho máximo do nome na linha de suplementação da dieta (`@Size` de `ConteudoDieta.Suplemento.nome`). */
export const MAX_NOME_NA_DIETA = 120;

/** Nome para a linha de suplementação da dieta: "<nome> (<marca>)"; sem a marca se não couber no limite da API. */
export function nomeParaDieta(s: Pick<SuplementoDaBiblioteca, 'nome' | 'marca'>): string {
  const marca = s.marca?.trim();
  const comMarca = marca ? `${s.nome} (${marca})` : s.nome;
  return comMarca.length <= MAX_NOME_NA_DIETA ? comMarca : s.nome.slice(0, MAX_NOME_NA_DIETA);
}

/**
 * Linha de suplementação da dieta a partir de um produto da biblioteca: nome com a marca, o link e o cupom copiados; dose,
 * horário e observação ficam vazios para o treinador escrever. Link que não passa na regra não vai junto.
 */
export function linhaDeSuplementacao(s: Pick<SuplementoDaBiblioteca, 'id' | 'nome' | 'marca' | 'link' | 'cupom'>, uid: string): Suplemento {
  return { uid, nome: nomeParaDieta(s), dose: '', horario: '', observacao: '', link: linkParaAbrir(s.link), cupom: s.cupom?.trim() || null, alimentoId: s.id };
}

/** Busca sem acento e sem caixa, no nome e na marca; categoria vazia = todas. */
export function filtrarSuplementos(lista: SuplementoDaBiblioteca[], busca: string, categoria: string): SuplementoDaBiblioteca[] {
  const termo = semAcentoMinusculo(busca);
  return lista.filter((s) => {
    if (categoria && s.categoria !== categoria) return false;
    return !termo || semAcentoMinusculo(`${s.nome} ${s.marca ?? ''}`).includes(termo);
  });
}

export function categoriasDe(lista: Pick<SuplementoDaBiblioteca, 'categoria'>[]): string[] {
  return [...new Set(lista.map((s) => s.categoria).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function semAcentoMinusculo(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}
