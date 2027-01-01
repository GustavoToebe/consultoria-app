import { ErroApi } from '@plataforma/web';
import { useCallback, useEffect, useRef, useState } from 'react';

import { aoVoltarAoApp } from './aoVoltarAoApp';

/** Menor intervalo entre uma busca e a que a volta ao app dispara. */
export const INTERVALO_AO_VOLTAR_MS = 60_000;

export interface OpcoesDoCarregar<T> {
  /**
   * Busca de novo, calada, quando o app volta à tela ou a internet volta (`aoVoltarAoApp`). Só em tela de leitura: nunca em
   * editor nem em formulário com algo digitado.
   */
  aoVoltar?: boolean;
  /** Esta resposta não veio do servidor (cópia do aparelho por falta de conexão): não conta para o intervalo. */
  naoConta?: (dados: T) => boolean;
  /**
   * Última resposta guardada no computador (Início do app de computador): aparece enquanto a nova não chega e fica quando a
   * busca falha por falta de conexão ou do servidor. `em` devolve de quando é o que está na tela.
   */
  copia?: () => CopiaLocal | undefined;
}

export interface CopiaLocal {
  ler: (chave: string) => Promise<{ em: number; dados: unknown } | null>;
  guardar: (chave: string, dados: unknown, em: number) => void;
  apagar: (chave: string) => void;
}

/** O servidor recusou (permissão retirada, registro que saiu): o que está na tela deixa de valer. 429 é só "depois". */
const recusado = (erro: unknown) => erro instanceof ErroApi && erro.status >= 400 && erro.status < 500 && erro.status !== 429;

interface Estado<T> {
  chave: string;
  rodada: number;
  dados?: T;
  erro?: unknown;
  /** Só com `copia`: quando `dados` chegaram do servidor. */
  em?: number;
}

/**
 * O que a tela pode mostrar agora. Trocar a `chave` mantém os dados da chave anterior até a resposta nova: as listas
 * não piscam. `dadosDeOutraChave` avisa que esses dados não são da chave pedida. Recarregar a mesma chave também
 * mantém os dados, sem essa marca. `dados`, `erro` e `carregando` seguem o de antes desta marca.
 */
export function leituraDoCarregamento<T>(
  estado: { chave: string; rodada: number; dados?: T; erro?: unknown } | null,
  chave: string | null,
  rodada: number,
): { dados: T | undefined; erro: unknown; carregando: boolean; dadosDeOutraChave: boolean } {
  const mesmaChave = estado !== null && estado.chave === chave;
  const emDia = mesmaChave && estado.rodada === rodada;
  return {
    dados: estado?.dados,
    erro: emDia ? estado.erro : undefined,
    carregando: chave !== null && !emDia,
    dadosDeOutraChave: estado !== null && chave !== null && estado.chave !== chave,
  };
}

/**
 * Carrega dados da API para uma tela. `chave` muda → busca de novo (`null` = não buscar ainda). O estado só muda no
 * retorno da promessa (regra do React 19 para efeitos). A resposta de uma chave que já saiu é descartada sem ninguém
 * vê-la: `buscar` não cria nada que precise ser solto (um `blob:`, por exemplo; para imagem, `useEnderecoDoBlob`).
 */
export function useCarregar<T>(chave: string | null, buscar: (chave: string) => Promise<T>, { aoVoltar = false, naoConta, copia }: OpcoesDoCarregar<T> = {}) {
  const [estado, setEstado] = useState<Estado<T> | null>(null);
  const [rodada, setRodada] = useState(0);
  const buscarAtual = useRef(buscar);
  const naoContaAtual = useRef(naoConta);
  const copiaAtual = useRef(copia);
  const estadoAtual = useRef(estado);
  /** Início da última busca que vale para o intervalo (0 = a última falhou: a próxima volta já tenta). */
  const buscadoEm = useRef(0);

  useEffect(() => {
    buscarAtual.current = buscar;
    naoContaAtual.current = naoConta;
    copiaAtual.current = copia;
    estadoAtual.current = estado;
  });

  useEffect(() => {
    if (chave === null) return;
    let vivo = true;
    let respondeu = false;
    buscadoEm.current = Date.now();
    const local = copiaAtual.current?.();
    // `rodada: -1`: o guardado conta como "ainda carregando".
    void local?.ler(chave).then((guardado) => {
      if (!vivo || respondeu || !guardado) return;
      setEstado((atual) => (atual?.chave === chave && atual.dados !== undefined ? atual : { chave, rodada: -1, dados: guardado.dados as T, em: guardado.em }));
    });
    buscarAtual.current(chave).then(
      (dados) => {
        respondeu = true;
        if (!vivo) return;
        if (naoContaAtual.current?.(dados)) buscadoEm.current = 0;
        const em = local ? Date.now() : undefined;
        if (em) local?.guardar(chave, dados, em);
        setEstado({ chave, rodada, dados, em });
      },
      (erro: unknown) => {
        // Antes do `vivo`: a tela que já saiu não deixa guardado o que o servidor recusou.
        if (recusado(erro)) local?.apagar(chave);
        if (!vivo) return;
        buscadoEm.current = 0;
        if (!local) return setEstado({ chave, rodada, erro });
        if (recusado(erro)) {
          respondeu = true;
          return setEstado({ chave, rodada, erro });
        }
        // Sem conexão ou 5xx: o guardado (mesmo que ainda esteja sendo lido) vale mais que a falha.
        void local.ler(chave).then((guardado) => {
          respondeu = true;
          if (!vivo) return;
          setEstado((atual) => {
            if (atual?.chave === chave && atual.dados !== undefined) return { ...atual, rodada };
            return guardado ? { chave, rodada, dados: guardado.dados as T, em: guardado.em } : { chave, rodada, erro };
          });
        });
      },
    );
    return () => {
      vivo = false;
    };
  }, [chave, rodada]);

  // Revalidação calada: não mexe em `carregando`, e a falha (sem conexão, 429, 5xx) deixa a tela como está.
  useEffect(() => {
    if (!aoVoltar || chave === null) return;
    let vivo = true;
    let emVoo = false;
    const parar = aoVoltarAoApp(() => {
      const antes = estadoAtual.current;
      // Sem resposta desta busca ainda: o efeito de cima cuida.
      if (emVoo || !antes || antes.chave !== chave || antes.rodada !== rodada || Date.now() - buscadoEm.current < INTERVALO_AO_VOLTAR_MS) return;
      emVoo = true;
      buscadoEm.current = Date.now();
      // A cópia de quando o pedido saiu: a de um render depois pode já ser de outra conta.
      const local = copiaAtual.current?.();
      // Só troca se a tela ainda mostra o de quando o pedido saiu (`definir` ou outra busca no meio ganham).
      const trocar = (novo: Estado<T>) => setEstado((atual) => (atual === antes ? novo : atual));
      buscarAtual.current(chave).then(
        (dados) => {
          emVoo = false;
          if (!vivo) return;
          if (naoContaAtual.current?.(dados)) buscadoEm.current = 0;
          const em = local ? Date.now() : undefined;
          if (em) local?.guardar(chave, dados, em);
          trocar({ chave, rodada, dados, em });
        },
        (erro: unknown) => {
          emVoo = false;
          if (recusado(erro)) local?.apagar(chave);
          if (!vivo) return;
          buscadoEm.current = 0;
          if (recusado(erro)) trocar({ chave, rodada, erro });
        },
      );
    });
    return () => {
      vivo = false;
      parar();
    };
  }, [aoVoltar, chave, rodada]);

  const recarregar = useCallback(() => setRodada((r) => r + 1), []);
  /**
   * Troca os dados na tela depois de uma alteração (sem buscar de novo). Com `paraChave`, só troca se a tela ainda está
   * nessa chave: a resposta atrasada de um registro que já saiu da tela não cobre o que está aberto agora.
   */
  const definir = useCallback(
    (dados: T, paraChave?: string) => setEstado((atual) => {
      if (!atual || (paraChave !== undefined && atual.chave !== paraChave)) return atual;
      return { ...atual, dados, erro: undefined };
    }),
    [],
  );

  return { ...leituraDoCarregamento(estado, chave, rodada), ...(estado?.em ? { em: estado.em } : null), recarregar, definir };
}

/** Valor que só muda depois de `ms` sem mudanças (busca enquanto digita). */
export function useAtrasado<T>(valor: T, ms = 300): T {
  const [atrasado, setAtrasado] = useState(valor);
  useEffect(() => {
    const relogio = setTimeout(() => setAtrasado(valor), ms);
    return () => clearTimeout(relogio);
  }, [valor, ms]);
  return atrasado;
}
