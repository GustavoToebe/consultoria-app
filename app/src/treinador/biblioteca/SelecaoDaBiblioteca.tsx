import { Portal } from '@rn-primitives/portal';
import { Trash2 } from 'lucide-react-native';

import {
  mensagemDaConfirmacao, rotuloDoSelecionarTodos, rotuloDoTirar, textoDaBarra, tituloDaConfirmacao, tudoMarcado, type AbaDaSelecao,
} from '../../dominio/selecaoDaBiblioteca';
import { BarraDeLote } from '../../ui/BarraDeLote';
import { Botao } from '../../ui/Botao';
import { CaixaDaLinha } from '../../ui/LinhaDaLista';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import type { SelecaoDaBiblioteca } from './useSelecaoDaBiblioteca';

/** Onde a barra do Selecionar aparece: o `PortalHost` da rota da Biblioteca, depois da `Tela` (fora da rolagem). */
export const HOST_DA_BARRA_DA_BIBLIOTECA = 'barra-de-lote-da-biblioteca';

/** "Selecionar" / "Sair da seleção", ao lado do "Novo ..." no topo da lista (que some durante a seleção). */
export function BotaoSelecionar({ s }: { s: SelecaoDaBiblioteca }) {
  return (
    <Botao rotulo={s.selecionando ? 'Sair da seleção' : 'Selecionar'} tipo="secundario" desabilitado={s.enviando}
      aoTocar={s.selecionando ? s.sair : s.entrar} />
  );
}

/** A caixa no começo da linha durante a seleção (no lugar do lápis); o nome do item é o nome acessível. */
export function CaixaDoItem({ s, id, nome }: { s: SelecaoDaBiblioteca; id: string; nome: string }) {
  return <CaixaDaLinha rotulo={nome} marcado={s.marcados.has(id)} aoMudar={() => s.alternar(id)} desabilitado={s.enviando} />;
}

interface PropsDaBarra {
  s: SelecaoDaBiblioteca;
  aba: AbaDaSelecao;
  /** Itens do filtro e da busca atuais (todas as páginas, em Exercícios). */
  totalDoFiltro: number;
  aoSelecionarTodos: () => void;
  /** Por que "Selecionar todos" não vale agora (o filtro novo ainda carregando). */
  motivoDoSelecionarTodos?: string;
  enviar: (ids: string[]) => Promise<void>;
  depois: (quantos: number) => void;
}

/**
 * Barra fixa embaixo (a mesma peça de Alunos e dos Vídeos) com a contagem, "Selecionar todos (N)" / "Limpar seleção",
 * "Cancelar" e "Tirar da biblioteca (N)", e a confirmação única. Só existe no modo Selecionar.
 */
export function BarraDaSelecaoDaBiblioteca({ s, aba, totalDoFiltro, aoSelecionarTodos, motivoDoSelecionarTodos, enviar, depois }: PropsDaBarra) {
  if (!s.selecionando) return null;
  return (
    <>
      <Portal name={`selecao-${aba}`} hostName={HOST_DA_BARRA_DA_BIBLIOTECA}>
        <BarraDeLote texto={textoDaBarra(s.quantos)}>
          {tudoMarcado(s.quantos, totalDoFiltro) ? (
            <Botao rotulo="Limpar seleção" tipo="secundario" desabilitado={s.enviando} aoTocar={s.limpar} />
          ) : (
            <Botao rotulo={rotuloDoSelecionarTodos(totalDoFiltro)} tipo="secundario" carregando={s.coletando}
              desabilitado={s.enviando || totalDoFiltro === 0 || !!motivoDoSelecionarTodos} motivo={motivoDoSelecionarTodos} aoTocar={aoSelecionarTodos} />
          )}
          <Botao rotulo="Cancelar" tipo="secundario" desabilitado={s.enviando} aoTocar={s.sair} />
          <Botao rotulo={rotuloDoTirar(s.quantos)} tipo="perigo" Icone={Trash2} carregando={s.enviando} desabilitado={s.quantos === 0}
            motivo="Marque ao menos um item." aoTocar={s.pedirConfirmacao} />
        </BarraDeLote>
      </Portal>
      <PainelConfirmacao
        visivel={s.confirmando}
        titulo={tituloDaConfirmacao(s.quantos)}
        mensagem={mensagemDaConfirmacao(aba, s.quantos)}
        rotuloConfirmar={rotuloDoTirar(s.quantos)}
        perigo
        aoConfirmar={() => s.tirar(enviar, depois)}
        aoCancelar={s.cancelarConfirmacao}
      />
    </>
  );
}
