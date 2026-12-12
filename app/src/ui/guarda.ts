/** O que a pergunta diz do que está sendo editado: o nome e, só quando o editor sabe de verdade, quantas alterações. */
export interface SobreDaSaida {
  nome?: string | null;
  alteracoes?: number;
}

export interface Guarda {
  /**
   * Marca a tela como "com alteração não salva"; devolve a função que desmarca. Com `salvar`, a pergunta oferece também
   * "Salvar e sair" (devolve `true` se salvou). `sobre` é lido ao perguntar (sempre o valor da hora).
   */
  registrar: (id: string, salvar?: () => Promise<boolean>, sobre?: () => SobreDaSaida) => () => void;
  /** O nome e as alterações da tela pendente; nulo com nenhuma ou mais de uma (a pergunta fica genérica). */
  sobrePendente: () => SobreDaSaida | null;
  /** Salva todas as telas pendentes; nulo se alguma não sabe salvar (a pergunta fica só com sair ou continuar). */
  salvarPendentes: () => (() => Promise<boolean>) | null;
  /** Roda `acao` na hora se nada está pendente ou a saída está liberada; senão pede a confirmação (`pedir`). */
  confirmar: (acao: () => void) => void;
  /** Há alguma tela com alteração não salva? */
  pendente: () => boolean;
  /** A pessoa já confirmou a saída: navegar agora não pergunta de novo. */
  liberado: () => boolean;
  /**
   * Libera a saída até a função devolvida ser chamada (chamar de novo não faz nada). Aceita vários ao mesmo tempo:
   * a saída fica liberada enquanto algum estiver aberto.
   */
  liberar: () => () => void;
}

export const SEM_GUARDA: Guarda = {
  registrar: () => () => undefined,
  sobrePendente: () => null,
  salvarPendentes: () => null,
  confirmar: (acao) => acao(),
  pendente: () => false,
  liberado: () => true,
  liberar: () => () => undefined,
};

/** `pedir` recebe a ação a rodar se a pessoa confirmar o "Sair sem salvar?". */
export function criarGuarda(pedir: (acao: () => void) => void): Guarda {
  const pendentes = new Map<string, { salvar?: () => Promise<boolean>; sobre?: () => SobreDaSaida }>();
  let liberacoes = 0;
  return {
    registrar: (id, salvar, sobre) => {
      pendentes.set(id, { salvar, sobre });
      return () => {
        pendentes.delete(id);
      };
    },
    sobrePendente: () => {
      if (pendentes.size !== 1) return null;
      return [...pendentes.values()][0].sobre?.() ?? null;
    },
    salvarPendentes: () => {
      const todos = [...pendentes.values()].map((p) => p.salvar);
      if (!todos.length || todos.some((s) => !s)) return null;
      return async () => {
        for (const s of todos) if (!(await s!())) return false;
        return true;
      };
    },
    confirmar: (acao) => {
      if (liberacoes > 0 || pendentes.size === 0) acao();
      else pedir(acao);
    },
    pendente: () => pendentes.size > 0,
    liberado: () => liberacoes > 0,
    liberar: () => {
      liberacoes += 1;
      let solto = false;
      return () => {
        if (solto) return;
        solto = true;
        liberacoes -= 1;
      };
    },
  };
}
