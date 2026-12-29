import { useRef, useState } from 'react';

import type { ContaFinanceira, ItemDoExtrato } from '../../api/financeiroTipos';
import { definirContaNosItens } from '../../api/rotas';
import { contagemParaTela, contasParaEscolher } from '../../dominio/movimentacoes';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { CampoDaConta } from './CampoDaConta';

/** O "Sem conta" item a item: os marcados no Extrato entram na conta escolhida. Repetir o envio não muda nada. */
export function FolhaDefinirEscolhidos({ contas, escolhidos, aoMudar, aoFechar }: {
  contas: readonly ContaFinanceira[];
  escolhidos: readonly ItemDoExtrato[];
  aoMudar: () => void;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const [contaId, setConta] = useState<string | null>(null);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const refConta = useRef<{ focus: () => void }>(null);
  const cobrancaIds = escolhidos.filter((i) => i.origem === 'COBRANCA').map((i) => i.id);
  const lancamentoIds = escolhidos.filter((i) => i.origem === 'LANCAMENTO').map((i) => i.id);

  const enviar = () => {
    setTentou(true);
    if (!contaId) return refConta.current?.focus();
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    definirContaNosItens(contaId, { cobrancaIds, lancamentoIds }).then(
      (feito) => {
        avisar(contagemParaTela(feito) ? 'Conta definida.' : 'Esses itens já tinham conta.', 'sucesso');
        aoMudar();
        aoFechar();
      },
      (e: unknown) => { setEnviando(false); setErro(e); },
    );
  };

  return (
    <Folha visivel titulo="Definir conta" subtitulo={contagemParaTela({ pagamentos: cobrancaIds.length, lancamentos: lancamentoIds.length }) ?? undefined} aoFechar={aoFechar}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} desabilitado={enviando} />
          <Botao rotulo="Definir conta" aoTocar={enviar} carregando={enviando} />
        </>
      )}>
      <CampoDaConta ref={refConta} rotulo="Conta" contas={contasParaEscolher(contas)} valor={contaId} aoMudar={(id) => { setConta(id); setErro(null); }} semConta={null}
        erro={tentou && !contaId ? 'Escolha a conta.' : null} />
      {cobrancaIds.length > 0 ? <Texto variante="pequeno">A conta de um pagamento não muda depois: para trocar, é preciso desfazer a baixa.</Texto> : null}
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
    </Folha>
  );
}
