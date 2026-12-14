import { Ban, CalendarClock, Check, Ellipsis, Handshake, Link2, MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { Platform } from 'react-native';

import type { CobrancaResponse } from '../../api/financeiroTipos';
import { acoesDaLinha, type AcaoDaLinha } from '../../dominio/barraDeSelecaoDeCobrancas';
import { referenciaDaCobranca } from '../../dominio/financeiro';
import { IconeBotao } from '../../ui/IconeBotao';
import { FolhaDeAcoes, type AcaoDoMenu } from '../FolhaDeAcoes';

const ITENS: Record<AcaoDaLinha, Pick<AcaoDoMenu, 'rotulo' | 'detalhe' | 'Icone' | 'perigo'>> = {
  REGISTRAR: { rotulo: 'Registrar pagamento', detalhe: 'Revise a data e a forma antes de registrar.', Icone: Check },
  WHATSAPP: { rotulo: 'Enviar pelo WhatsApp', detalhe: 'Abre o WhatsApp com o lembrete pronto.', Icone: MessageCircle },
  LINK: { rotulo: 'Gerar link', detalhe: 'Um link de pagamento para mandar ao aluno.', Icone: Link2 },
  VENCIMENTO: { rotulo: 'Mudar vencimento', Icone: CalendarClock },
  RENEGOCIAR: { rotulo: 'Renegociar', detalhe: 'Junta cobranças do aluno num acordo, em parcelas.', Icone: Handshake },
  CANCELAR: { rotulo: 'Cancelar', detalhe: 'A cobrança deixa de valer. Não tem volta.', Icone: Ban, perigo: true },
};

/** No celular, o que a ação abre espera a `FolhaDeAcoes` fechar (uma folha no lugar da outra no mesmo commit falha no iOS). */
export const depoisDoMenu = (f: () => void) => (Platform.OS === 'web' ? f() : setTimeout(f, 350));

/**
 * O ⋯ no fim da linha da cobrança, fora do toque que a abre: um menu-folha (`FolhaDeAcoes`) com as ações dela. Sem nenhuma
 * ação que valha (paga, cancelada), nada aparece. No celular, o que abre depois espera a folha fechar (como o ⋯ das lesões).
 */
export function MenuDaCobranca({ cobranca, comLink, aoAgir }: { cobranca: CobrancaResponse; comLink: boolean; aoAgir: (acao: AcaoDaLinha, c: CobrancaResponse) => void }) {
  const [aberto, setAberto] = useState(false);
  const acoes = acoesDaLinha(cobranca, { comLink });
  if (acoes.length === 0) return null;
  const nome = cobranca.alunoNome ?? 'aluno';
  return (
    <>
      <IconeBotao Icone={Ellipsis} rotulo={`Ações da cobrança de ${nome}, ${referenciaDaCobranca(cobranca)}`} aoTocar={() => setAberto(true)} />
      {aberto ? (
        <FolhaDeAcoes titulo={`${nome} · ${referenciaDaCobranca(cobranca)}`} aoFechar={() => setAberto(false)}
          acoes={acoes.map((a) => ({
            ...ITENS[a.chave],
            ...(a.motivo ? { detalhe: a.motivo, desabilitado: true } : null),
            aoTocar: () => depoisDoMenu(() => aoAgir(a.chave, cobranca)),
          }))} />
      ) : null}
    </>
  );
}
