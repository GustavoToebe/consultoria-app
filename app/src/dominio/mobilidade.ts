import type { ConteudoMobilidadeApi, VersaoDetalhe } from '../api/tipos';
import { moverPara } from './reordenar';
import { novoUid } from './uid';
import { videoValido } from './video';

/** Modelo de mobilidade e alongamento: seções com itens (nome, prescrição em texto, link do vídeo e observação opcional). */
export interface ItemMobilidade { uid: string; nome: string; prescricao: string; videoUrl: string; observacao: string }
export interface SecaoMobilidade { uid: string; titulo: string; itens: ItemMobilidade[] }
export interface ConteudoMobilidade { orientacoes: string; secoes: SecaoMobilidade[] }

export const novoItemMobilidade = (): ItemMobilidade => ({ uid: novoUid(), nome: '', prescricao: '', videoUrl: '', observacao: '' });

/** Limite da observação do item (o `@Size(max = 300)` de `ConteudoMobilidade.Item.observacao` na API, contado depois do strip). */
export const OBSERVACAO_DO_ITEM_MAXIMO = 300;
export const observacaoDoItemValida = (texto: string): boolean => texto.trim().length <= OBSERVACAO_DO_ITEM_MAXIMO;
export const novaSecaoMobilidade = (titulo = ''): SecaoMobilidade => ({ uid: novoUid(), titulo, itens: [novoItemMobilidade()] });

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

interface SecaoApi { uid?: unknown; titulo?: unknown; itens?: unknown }
interface ItemApi { uid?: unknown; nome?: unknown; prescricao?: unknown; videoUrl?: unknown; observacao?: unknown }

/** Conteúdo vindo da API (campos nulos) para o formato do editor. */
export function normalizarMobilidade(conteudo: unknown): ConteudoMobilidade {
  const c = (conteudo ?? {}) as { orientacoes?: unknown; secoes?: unknown };
  const secoes = Array.isArray(c.secoes) ? (c.secoes as SecaoApi[]) : [];
  return {
    orientacoes: texto(c.orientacoes),
    secoes: secoes.length
      ? secoes.map((s) => ({
          uid: texto(s.uid) || novoUid(),
          titulo: texto(s.titulo),
          itens: (Array.isArray(s.itens) ? (s.itens as ItemApi[]) : []).map((i) => ({
            uid: texto(i.uid) || novoUid(),
            nome: texto(i.nome),
            prescricao: texto(i.prescricao),
            videoUrl: texto(i.videoUrl),
            observacao: texto(i.observacao),
          })),
        }))
      : [novaSecaoMobilidade()],
  };
}

/**
 * "Usar modelo de mobilidade" no plano do aluno: troca as seções pelas do modelo, com uids novos (como a semana de treino e o
 * modelo de dieta); as orientações do plano ficam.
 */
export function aplicarModeloDeMobilidade(atual: ConteudoMobilidade, modelo: unknown): ConteudoMobilidade {
  const secoes = normalizarMobilidade(modelo).secoes.map((s) => ({ ...s, uid: novoUid(), itens: s.itens.map((i) => ({ ...i, uid: novoUid() })) }));
  return { ...atual, secoes };
}

/** Pronto para a API: texto aparado e vazio vira nulo. */
export function mobilidadeParaApi(c: ConteudoMobilidade) {
  const ou = (v: string) => v.trim() || null;
  return {
    orientacoes: ou(c.orientacoes),
    secoes: c.secoes.map((s) => ({
      uid: s.uid,
      titulo: ou(s.titulo),
      itens: s.itens.map((i) => ({ uid: i.uid, nome: i.nome.trim(), prescricao: ou(i.prescricao), videoUrl: ou(i.videoUrl), observacao: ou(i.observacao) })),
    })),
  };
}

/**
 * Movimentos que o editor oferece pelo nome (o texto livre continua). São os da classificação de regiões da API
 * (`regioes/classificacao.json`, o teste confere): escolhido um deles, o aviso de cuidado funciona.
 */
export const MOVIMENTOS_DA_BIBLIOTECA: readonly string[] = [
  '90/90 de quadril',
  '90/90 de quadril com transição',
  'Adutor no chão com perna estendida',
  'Afundo dinâmico com extensão de quadril',
  'Agachamento profundo com apoio',
  'Agachamento profundo com elevação de braço',
  'Alongamento do flexor de quadril semi-ajoelhado',
  'Alongamento peitoral na parede com braço flexionado',
  'Balanço de pernas (frontal e lateral)',
  'Cachorro olhando para baixo alternando calcanhares',
  'Cossack squat com apoio',
  'Círculos amplos de ombro',
  'Círculos de ombro e abertura peitoral',
  'Círculos de tornozelo',
  'Deslizamento na parede (Wall slide)',
  'Deslocamento escapular no quatro apoios',
  'Elevação Y-T-W deitado no chão',
  'Extensão torácica no solo com braços estendidos',
  'Gato-vaca',
  'Gato-vaca com foco torácico',
  'Passada com rotação de tronco',
  'Passada com rotação torácica',
  'Ponte de glúteo com pausa no topo',
  'Respiração profunda em agachamento profundo com apoio',
  'Rotação de tronco no quatro apoios',
  'Rotação interna e externa de ombro no solo',
  'Rotação torácica no quatro apoios',
];

/**
 * Sem seção nem item escrito (o plano vazio vira uma seção em branco no `normalizarMobilidade`): a visualização mostra o
 * vazio em vez de uma "Seção 1" com um item sem nome. As orientações não contam: elas têm o cartão próprio.
 */
export function mobilidadeSemItens(c: ConteudoMobilidade): boolean {
  return c.secoes.every((s) => !s.titulo.trim() && s.itens.every((i) => !i.nome.trim() && !i.prescricao.trim() && !i.videoUrl.trim() && !i.observacao.trim()));
}

/** Pode salvar: toda seção tem item,todo item tem nome, o link (se houver) é do YouTube e a observação cabe no limite. */
export function mobilidadeValida(c: ConteudoMobilidade): boolean {
  return c.secoes.length > 0 && c.secoes.every(secaoValida);
}

/** A parte de `mobilidadeValida` de uma seção (o selo "Corrigir" da lista de seções em duas colunas). */
export function secaoValida(s: SecaoMobilidade): boolean {
  return s.itens.length > 0 && s.itens.every((i) => !!i.nome.trim() && (!i.videoUrl.trim() || videoValido(i.videoUrl)) && observacaoDoItemValida(i.observacao));
}

/** "3 itens: Gato-vaca, Lunge…" na lista de seções; sem item, "Nenhum item". */
export function resumoDaSecao(sec: SecaoMobilidade): string {
  if (sec.itens.length === 0) return 'Nenhum item';
  const nomes = sec.itens.map((i) => i.nome.trim()).filter(Boolean).join(', ');
  return `${sec.itens.length} ${sec.itens.length === 1 ? 'item' : 'itens'}${nomes ? `: ${nomes}` : ''}`;
}

/**
 * Editor no padrão do treino e da dieta (19/11): o vídeo do item é um campo vazio, uma linha compacta "Vídeo adicionado"
 * (link do YouTube) ou o campo com o aviso de link inválido. A regra do link é a de sempre (`videoValido`).
 */
export type EstadoDoVideo = 'vazio' | 'valido' | 'invalido';
export const estadoDoVideo = (url: string): EstadoDoVideo => (!url.trim() ? 'vazio' : videoValido(url) ? 'valido' : 'invalido');
export const TEXTO_DO_VIDEO_ADICIONADO = 'Vídeo adicionado';
export const AVISO_DO_LINK_INVALIDO = 'Link do YouTube inválido';

/** Excluir seção pede confirmação só quando leva itens junto (a vazia sai direto, com Desfazer). */
export const excluirSecaoPedeConfirmacao = (s: SecaoMobilidade): boolean => s.itens.length > 0;

/** Leva a seção de `de` para `para` (arrastar pela alça e "Mover para cima/baixo" do ⋯). */
export const moverSecao = (c: ConteudoMobilidade, de: number, para: number): ConteudoMobilidade => ({ ...c, secoes: moverPara(c.secoes, de, para) });

/** O mesmo para o item dentro da seção `si`. */
export function moverItem(c: ConteudoMobilidade, si: number, de: number, para: number): ConteudoMobilidade {
  return { ...c, secoes: c.secoes.map((s, i) => (i === si ? { ...s, itens: moverPara(s.itens, de, para) } : s)) };
}

/** Tira o item `ii` da seção `si`. */
export function removerItem(c: ConteudoMobilidade, si: number, ii: number): ConteudoMobilidade {
  return { ...c, secoes: c.secoes.map((s, i) => (i === si ? { ...s, itens: s.itens.filter((_, j) => j !== ii) } : s)) };
}

/** Item vazio no fim da seção `si`; devolve o uid dele para a tela levar o foco ao Nome. */
export function adicionarItem(c: ConteudoMobilidade, si: number): { conteudo: ConteudoMobilidade; uid: string } {
  const novo = novoItemMobilidade();
  return { conteudo: { ...c, secoes: c.secoes.map((s, i) => (i === si ? { ...s, itens: [...s.itens, novo] } : s)) }, uid: novo.uid };
}

type VersaoMobilidade = VersaoDetalhe<ConteudoMobilidadeApi>;

/** O que a tela mostra: com pasta escolhida, a mobilidade dela (ou nada); senão, a vigente do aparelho. */
export function mobilidadeParaExibir(vigente: VersaoMobilidade | null, escolhida: { mobilidade?: VersaoMobilidade | null } | null): VersaoMobilidade | null {
  return escolhida ? escolhida.mobilidade ?? null : vigente;
}

/** Recurso que não existe não aparece: a aba só entra quando há mobilidade publicada para mostrar. */
export function temAbaMobilidade(vigente: VersaoMobilidade | null, escolhida: { mobilidade?: VersaoMobilidade | null } | null): boolean {
  return !!vigente || !!escolhida?.mobilidade;
}

/**
 * Item como a tela mostra: prescrição ausente é "—", a observação só existe com texto (sem ela, nada: versão publicada antes do
 * campo não o traz) e o vídeo só existe se o link for do YouTube.
 */
export function itemParaTela(i: ConteudoMobilidadeApi['secoes'][number]['itens'][number]): { nome: string; prescricao: string; observacao: string | null; video: string | null } {
  return { nome: i.nome, prescricao: i.prescricao?.trim() || '—', observacao: i.observacao?.trim() || null, video: videoValido(i.videoUrl) ? i.videoUrl!.trim() : null };
}
