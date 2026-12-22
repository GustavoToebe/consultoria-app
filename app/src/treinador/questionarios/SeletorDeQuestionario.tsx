import type { opcoesDeQuestionario } from '../../api/rotas';
import { opcoesDoSeletor, textoDoQuestionarioEscolhido } from '../../dominio/seletorQuestionario';
import { MensagemErro } from '../../ui/Estados';
import { OPCOES_PARA_BUSCAR } from '../../ui/EscolhaEmFolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { textoDoErro } from '../../ui/erros';
import type { useCarregar } from '../../ui/useCarregar';

/** As opções (só os publicados e ativos), buscadas por quem monta: sem permissão ou com 403 ele nem mostra o campo. */
export type CargaDosQuestionarios = ReturnType<typeof useCarregar<Awaited<ReturnType<typeof opcoesDeQuestionario>>>>;

const PADRAO = 'Padrão da consultoria';

/**
 * Escolha do questionário de atualização na edição da ficha, na `ui/EscolhaSuspensa` só com o valor (o rótulo é de quem monta).
 * Nada grava aqui (21/12): a escolha vai com o Salvar do formulário. Enquanto as opções não chegam, a caixa já está no lugar.
 */
export function SeletorDeQuestionario({ opcoes, valor, aoMudar }: {
  opcoes: CargaDosQuestionarios; valor: string | null; aoMudar: (questionarioId: string | null) => void;
}) {
  const lista = opcoesDoSeletor(opcoes.dados ?? [], PADRAO);
  // O escolhido que não está nas opções: arquivado, ou elas ainda não chegaram.
  const texto = opcoes.dados ? textoDoQuestionarioEscolhido(valor, opcoes.dados, PADRAO) : opcoes.erro ? '—' : 'Carregando…';
  const comEscolhido = valor && !lista.some((o) => o.valor === valor) ? [{ valor, rotulo: texto }, ...lista] : lista;
  return (
    <>
      <EscolhaSuspensa<string | null> rotulo="Questionário de atualização" rotuloFora valor={valor} opcoes={comEscolhido} aoMudar={aoMudar}
        semBusca={comEscolhido.length <= OPCOES_PARA_BUSCAR} rotuloDaBusca="Buscar questionário" textoVazio="Nenhum questionário encontrado." />
      {opcoes.erro ? <MensagemErro texto={textoDoErro(opcoes.erro)} tentarDeNovo={opcoes.recarregar} /> : null}
    </>
  );
}
