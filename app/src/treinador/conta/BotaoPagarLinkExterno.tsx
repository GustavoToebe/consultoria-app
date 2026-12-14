import { CreditCard } from 'lucide-react-native';
import { useState } from 'react';

import { linkDePagamento } from '../../api/rotas';
import { abrirPagamentoComAviso } from '../../ui/abrirPagamentoComAviso';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';

/**
 * "Pagar" (provedor da Central sem checkout no app) pede à API o link do checkout e abre fora do app, só https, sem token nem
 * cookie. A baixa só acontece quando a Central confirma o pagamento: a lista atualiza ao abrir a tela de novo.
 */
export function BotaoPagarLinkExterno({ cobrancaId, tipo = 'secundario' }: { cobrancaId: string; tipo?: 'primario' | 'secundario' }) {
  const { avisar } = useAviso();
  const [abrindo, setAbrindo] = useState(false);
  const pagar = () => {
    setAbrindo(true);
    abrirPagamentoComAviso(() => linkDePagamento(cobrancaId), avisar, 'Pagar')
      .catch((erro: unknown) => avisar(textoDoErro(erro), 'perigo'))
      .finally(() => setAbrindo(false));
  };
  return <Botao rotulo="Pagar" Icone={CreditCard} tipo={tipo} carregando={abrindo} aoTocar={pagar} />;
}
