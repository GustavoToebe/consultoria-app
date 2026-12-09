import { useState } from 'react';

import { alternarMarcado, marcarTodos, textoDoSucesso } from '../../dominio/selecaoDaBiblioteca';
import { useAviso } from '../../ui/Aviso';
import { textoDoErro } from '../../ui/erros';

interface Estado {
  selecionando: boolean;
  /** Sobe ao entrar, sair ou mudar o filtro: a coleta do "Selecionar todos" que volta depois disso é descartada. */
  rodada: number;
  chave: string;
  marcados: ReadonlySet<string>;
}

export type SelecaoDaBiblioteca = ReturnType<typeof useSelecaoDaBiblioteca>;

/**
 * O modo "Selecionar" de uma aba da Biblioteca (Exercícios, Alimentos, Outros). `chaveDoFiltro` resume a busca e os
 * filtros que valem: quando ela muda, a marcação é limpa na hora (nunca fica marcado o que não está no filtro); trocar de
 * página não está na chave e mantém. Sair da aba desmonta a aba e, com ela, o modo.
 */
export function useSelecaoDaBiblioteca(chaveDoFiltro: string) {
  const { avisar } = useAviso();
  const [estado, setEstado] = useState<Estado>({ selecionando: false, rodada: 0, chave: chaveDoFiltro, marcados: new Set() });
  const [coletando, setColetando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  // Ajuste durante o render (não em efeito): a tela já desenha a lista nova sem nada marcado.
  if (estado.chave !== chaveDoFiltro) setEstado({ ...estado, chave: chaveDoFiltro, rodada: estado.rodada + 1, marcados: new Set() });

  const reiniciar = (selecionando: boolean) => setEstado((e) => ({ ...e, selecionando, rodada: e.rodada + 1, marcados: new Set() }));
  const sair = () => { setConfirmando(false); reiniciar(false); };

  /** Busca os ids do filtro fora da tela (Exercícios é paginado); a resposta que volta depois de mudar o filtro ou sair é descartada. */
  const coletar = (buscar: () => Promise<string[]>) => {
    if (coletando || enviando) return;
    const rodada = estado.rodada;
    setColetando(true);
    buscar().then(
      (ids) => setEstado((e) => (e.rodada === rodada ? { ...e, marcados: marcarTodos(ids) } : e)),
      (erro: unknown) => avisar(textoDoErro(erro), 'perigo'),
    ).finally(() => setColetando(false));
  };

  /** Um envio só por vez; erro mantém a seleção e mostra a mensagem do servidor. */
  const tirar = (enviar: (ids: string[]) => Promise<void>, depois: (quantos: number) => void) => {
    const ids = [...estado.marcados];
    if (enviando || ids.length === 0) return;
    setConfirmando(false);
    setEnviando(true);
    enviar(ids).then(
      () => {
        setEnviando(false);
        reiniciar(false);
        avisar(textoDoSucesso(ids.length), 'sucesso');
        depois(ids.length);
      },
      (erro: unknown) => {
        setEnviando(false);
        avisar(textoDoErro(erro), 'perigo');
      },
    );
  };

  return {
    selecionando: estado.selecionando,
    marcados: estado.marcados,
    quantos: estado.marcados.size,
    coletando,
    confirmando,
    enviando,
    entrar: () => reiniciar(true),
    sair,
    alternar: (id: string) => { if (!enviando) setEstado((e) => ({ ...e, marcados: alternarMarcado(e.marcados, id) })); },
    marcarTodos: (ids: readonly string[]) => setEstado((e) => ({ ...e, marcados: marcarTodos(ids) })),
    limpar: () => setEstado((e) => ({ ...e, marcados: new Set() })),
    coletar,
    pedirConfirmacao: () => setConfirmando(true),
    cancelarConfirmacao: () => setConfirmando(false),
    tirar,
  };
}
