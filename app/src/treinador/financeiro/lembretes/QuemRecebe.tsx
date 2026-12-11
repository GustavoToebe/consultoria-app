import { CreditCard, Mail, MessageCircle, Receipt, UserCheck, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colunasDeQuemRecebe, FOLGA_DO_CARTAO, VAO_DAS_COLUNAS } from '../../../dominio/colunasDosLembretes';
import { TEXTO_KIWIFY_NOS_LEMBRETES } from '../../../dominio/kiwify';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco } from '../../../tema/tokens';
import { Cartao } from '../../../ui/Cartao';
import { Texto } from '../../../ui/Texto';
import { useAreaDaTela } from '../../../ui/useAreaDaTela';
import { LinkDeAba } from '../AjustesDaAba';
import { ColunasIguais } from './ColunasIguais';

/**
 * "Quem recebe e por onde" em linhas curtas com ícone (28/11): os textos de antes, encurtados, só com as regras que a API
 * aplica (`AGENTS.md`, lembretes de cobrança). A da Kiwify só com ela ligada (D18: a mensalidade automática não tem lembrete).
 * Desde 11/12 na largura da área, com os itens em 4 colunas, 2 ou 1 (`colunasDeQuemRecebe`; a última linha divide a largura).
 */
export function QuemRecebe() {
  const { kiwifyHabilitada } = useSessao();
  const area = useAreaDaTela();
  const regras: { Icone: LucideIcon; texto: ReactNode }[] = [
    { Icone: Mail, texto: 'Vai ao e-mail do cadastro do aluno ou, sem ele, ao de login.' },
    { Icone: UserCheck, texto: 'Só aluno ativo recebe. Ele pode desligar os lembretes na Conta do app.' },
    { Icone: Receipt, texto: <>Enviados e previstos aparecem na folha de cada cobrança, em <LinkDeAba aba="cobrancas" texto="Cobranças" />.</> },
    { Icone: MessageCircle, texto: 'WhatsApp é manual: o botão na folha da cobrança abre a mesma mensagem.' },
    ...(kiwifyHabilitada ? [{ Icone: CreditCard, texto: TEXTO_KIWIFY_NOS_LEMBRETES }] : []),
  ];
  return (
    <Cartao titulo="Quem recebe e por onde">
      <View role="list">
        <ColunasIguais colunas={colunasDeQuemRecebe(area.largura - FOLGA_DO_CARTAO)} gap={VAO_DAS_COLUNAS}>
          {regras.map((r, i) => <Regra key={i} Icone={r.Icone}>{r.texto}</Regra>)}
        </ColunasIguais>
      </View>
    </Cartao>
  );
}

function Regra({ Icone, children }: { Icone: LucideIcon; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={estilos.regra}>
      <Icone size={18} color={cores.textoSuave} aria-hidden />
      <Texto variante="pequeno" style={estilos.texto}>{children}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  regra: { flexDirection: 'row', gap: espaco(1.5), alignItems: 'flex-start' },
  texto: { flex: 1, minWidth: 0 },
});
