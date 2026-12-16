import { Linking, View } from 'react-native';

import { WHATSAPP_DA_EQUIPE } from '../../dominio/cadastroDeTreinador';
import { moedaParaTela } from '../../dominio/formatos';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Alerta } from '../../ui/Estados';
import { IconeWhatsApp } from '../../ui/IconeWhatsApp';
import { Texto } from '../../ui/Texto';

export const CONTRATAR_E_PAGAR_NO_APP = process.env.EXPO_PUBLIC_CONTA_CONTRATAR_E_PAGAR_NO_APP === 'true';

const PLANOS = [
  { nome: 'Starter', valor: 59.90, alunos: 30, equipe: 1 },
  { nome: 'Premium', valor: 79.90, alunos: 50, equipe: 3 },
  { nome: 'Pro', valor: 189.90, alunos: null, equipe: 10 },
];

export function BotaoWhatsAppDaConta({ rotulo }: { rotulo: string }) {
  const { avisar } = useAviso();
  return <Botao rotulo={rotulo} tipo="secundario" Icone={IconeWhatsApp}
    aoTocar={() => void Linking.openURL(`https://wa.me/${WHATSAPP_DA_EQUIPE}`)
      .catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'))} />;
}

export function CartaoAssinar() {
  return (
    <Cartao titulo="Escolha um plano">
      {PLANOS.map((plano) => (
        <View key={plano.nome}>
          <Texto variante="bloco" nivel={3}>{plano.nome}</Texto>
          <Texto>{`${moedaParaTela(plano.valor)} por mês`}</Texto>
          <Texto variante="suave">
            {plano.alunos === null ? 'Alunos ilimitados' : `Até ${plano.alunos} alunos`}
            {` · Até ${plano.equipe} ${plano.equipe === 1 ? 'pessoa' : 'pessoas'} na equipe`}
          </Texto>
        </View>
      ))}
      <Alerta tom="atencao" texto="A cobrança por aluno ainda não é aplicada enquanto desenvolvemos o Overtraining Pay. Ela passará a valer quando o Overtraining Pay estiver pronto." />
      <BotaoWhatsAppDaConta rotulo="Contratar pelo WhatsApp" />
    </Cartao>
  );
}
