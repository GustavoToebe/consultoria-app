import type { DadosDoPost, Post } from '../api/posts';
import { temTextoDeAluno } from './feedbackEmPost';
import { dadosDoPost, postAlterado } from './post';

export interface RotasDoPost {
  criar: (dados: DadosDoPost & { trechoConferido?: boolean }) => Promise<Post>;
  salvar: (id: string, dados: DadosDoPost & { versao: number; trechoConferido?: boolean }) => Promise<Post>;
  excluir: (id: string, versao: number) => Promise<void>;
}

/**
 * O post aberto no editor, do lado do servidor. Ele nasce só na memória: a criação acontece em `garantir` (imagem e texto
 * com IA precisam do id) ou no primeiro `salvar`. Pedidos ao mesmo tempo dividem a mesma criação em voo, e um salvar espera
 * o anterior: clique duplo ou duas ações juntas nunca criam dois posts nem brigam pela versão.
 */
export interface PostNoServidor {
  atual: () => Post | null;
  /** O post que já existe, ou cria um com estes dados. */
  garantir: (dados: DadosDoPost) => Promise<Post>;
  /** Cria ou altera; não vai à API quando nada mudou. `versao`: a do servidor, para gravar por cima do outro aparelho. */
  salvar: (dados: DadosDoPost, versao?: number) => Promise<Post>;
  /** A pessoa ficou com a versão do outro aparelho. */
  trocar: (post: Post) => void;
  /** A pessoa conferiu o trecho do aluno: daqui em diante o que se grava com ele leva `trechoConferido`. */
  conferir: () => void;
  /** Apaga o post que só existia por causa de uma imagem ou do texto com IA, também o que ainda está sendo criado. Depois disso nada mais o cria. */
  descartar: () => Promise<void>;
}

/** `conferido`: o texto de aluno que abre o post já passou pela caixa de "Usar em um post". */
export function postNoServidor(rotas: RotasDoPost, inicial: Post | null, conferido = false): PostNoServidor {
  let atual = inicial;
  let criacao: Promise<Post> | null = null;
  let fila: Promise<unknown> = Promise.resolve();
  let descartado = false;
  const corpo = (dados: DadosDoPost): DadosDoPost & { trechoConferido?: boolean } =>
    ({ ...dadosDoPost(dados), ...(conferido && dados.documento.paginas.some(temTextoDeAluno) ? { trechoConferido: true } : {}) });
  const garantir = (dados: DadosDoPost): Promise<Post> => {
    if (atual) return Promise.resolve(atual);
    if (descartado) return Promise.reject(new Error('A pessoa saiu sem salvar.'));
    criacao ??= rotas.criar(corpo(dados)).then((post) => (atual = post)).finally(() => { criacao = null; });
    return criacao;
  };
  return {
    atual: () => atual,
    garantir,
    salvar(dados, versao) {
      const vez = fila.then(async () => {
        const post = await garantir(dados);
        if (versao === undefined && !postAlterado(dados, post)) return post;
        atual = await rotas.salvar(post.id, { ...corpo(dados), versao: versao ?? post.versao });
        return atual;
      });
      fila = vez.catch(() => undefined);
      return vez;
    },
    trocar: (post) => { atual = post; },
    conferir: () => { conferido = true; },
    async descartar() {
      descartado = true;
      await fila;
      await criacao?.catch(() => undefined);
      if (!atual) return;
      const { id, versao } = atual;
      atual = null;
      await rotas.excluir(id, versao);
    },
  };
}

/**
 * Situação do post aberto. `guardado`: a pessoa já salvou, baixou ou abriu da lista; antes disso o post conta como não salvo,
 * mesmo que exista no servidor por causa de uma imagem ou do texto com IA. `perdeAoSair`: a saída pergunta.
 */
export function situacaoDoPost({ rascunho, base, salvo, guardado }: { rascunho: DadosDoPost; base: DadosDoPost; salvo: Post | null; guardado: boolean }): {
  situacao: 'novo' | 'pendente' | 'salvo'; perdeAoSair: boolean;
} {
  if (!guardado) return { situacao: 'novo', perdeAoSair: salvo !== null || postAlterado(rascunho, base) };
  const alterado = postAlterado(rascunho, salvo ?? base);
  return { situacao: alterado ? 'pendente' : 'salvo', perdeAoSair: alterado };
}

/** A hora do "Salvo às 12:28": só no próprio dia; antes disso o texto fica em "Salvo". */
export function salvoHoje(atualizadoEm: string | undefined, agora: Date = new Date()): Date | null {
  const quando = new Date(atualizadoEm ?? '');
  return quando.toDateString() === agora.toDateString() ? quando : null;
}
