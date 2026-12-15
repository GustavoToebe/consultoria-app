import { CreditCard, Mail, MessageCircle, Receipt, UserCheck } from 'lucide-react-native';

import { colunasDeQuemRecebe, FOLGA_DO_CARTAO } from '../../../dominio/colunasDosLembretes';
import { TEXTO_KIWIFY_NOS_LEMBRETES } from '../../../dominio/kiwify';
import { useSessao } from '../../../sessao/SessaoProvider';
import { Cartao } from '../../../ui/Cartao';
import { ListaComIcones, type ItemComIcone } from '../../../ui/ListaComIcones';
import { useAreaDaTela } from '../../../ui/useAreaDaTela';
import { LinkDeAba } from '../AjustesDaAba';

/**
 * "Quem recebe e por onde" em linhas curtas com ícone (28/11): os textos de antes, encurtados, só com as regras que a API
 * aplica (`AGENTS.md`, lembretes de cobrança). A da Kiwify só com ela ligada (D18: a mensalidade automática não tem lembrete).
 * Desde 11/12 na largura da área, com os itens em 4 colunas, 2 ou 1 (`colunasDeQuemRecebe`; a última linha divide a largura),
 * na `ui/ListaComIcones`.
 */
export function QuemRecebe() {
  const { kiwifyHabilitada } = useSessao();
  const area = useAreaDaTela();
  const regras: ItemComIcone[] = [
    { icone: Mail, texto: 'Vai ao e-mail do cadastro do aluno ou, sem ele, ao de login.' },
    { icone: UserCheck, texto: 'Só aluno ativo recebe. Ele pode desligar os lembretes na Conta do app.' },
    { icone: Receipt, texto: <>Enviados e previstos aparecem na folha de cada cobrança, em <LinkDeAba aba="cobrancas" texto="Cobranças" />.</> },
    { icone: MessageCircle, texto: 'WhatsApp é manual: o botão Cobrar, no modal da cobrança, abre a mesma mensagem.' },
    ...(kiwifyHabilitada ? [{ icone: CreditCard, texto: TEXTO_KIWIFY_NOS_LEMBRETES }] : []),
  ];
  const colunas = colunasDeQuemRecebe(area.largura - FOLGA_DO_CARTAO);
  return (
    <Cartao titulo="Quem recebe e por onde">
      <ListaComIcones itens={regras} colunas={colunas >= 4 ? 4 : colunas >= 2 ? 2 : 1} />
    </Cartao>
  );
}
