import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { reabrirRelogio, useRelogio } from '../../desktop/relogioDesktop';
import { Abas } from '../../ui/Abas';
import { Cabecalho } from '../../ui/Cabecalho';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { Esqueleto } from '../../ui/Esqueleto';
import { Tela } from '../../ui/Tela';
import { AbaAlarmes } from './AbaAlarmes';
import { AbaCronometro } from './AbaCronometro';
import { AbaFoco } from './AbaFoco';
import { AbaTemporizadores } from './AbaTemporizadores';
import { BotaoDoPainel } from '../painelFlutuante/BotaoDoPainel';

const ABAS = [
  { valor: 'foco', rotulo: 'Foco' },
  { valor: 'temporizador', rotulo: 'Temporizador' },
  { valor: 'alarmes', rotulo: 'Alarmes' },
  { valor: 'cronometro', rotulo: 'Cronômetro' },
] as const;
type Aba = (typeof ABAS)[number]['valor'];
const PAINEIS = { foco: AbaFoco, temporizador: AbaTemporizadores, alarmes: AbaAlarmes, cronometro: AbaCronometro };

/** Foco e relógio (só no app de computador). Quem conta, guarda e toca é o Rust: fechar a tela ou a janela não para nada. */
export function TelaFoco() {
  const { aba } = useLocalSearchParams<{ aba?: string }>();
  const ativa = ABAS.find((a) => a.valor === aba)?.valor ?? 'foco';
  const { visao, falhou } = useRelogio();
  const [tentando, setTentando] = useState(false);
  const tentar = async () => { setTentando(true); await reabrirRelogio(); setTentando(false); };
  const Painel = PAINEIS[ativa];
  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo="Foco" descricao="Sessões de foco, temporizadores, alarmes e cronômetro. Tudo fica guardado neste computador e só você vê." acoes={<BotaoDoPainel />} />
      {falhou && !tentando ? <MensagemErro texto="Não deu para abrir o relógio neste computador." tentarDeNovo={() => void tentar()} /> : null}
      {visao?.naoGuardado ? <Alerta tom="atencao" titulo="A última mudança ainda não foi guardada" texto="Não feche o programa: ele continua tentando. Veja se há espaço livre no disco." /> : null}
      {visao ? (
        <Abas<Aba> abas={[...ABAS]} ativa={ativa} aoMudar={(a) => router.setParams({ aba: a === 'foco' ? undefined : a })}>
          <Painel visao={visao} />
        </Abas>
      ) : falhou && !tentando ? null : <Esqueleto texto="Abrindo o relógio" cartoes={2} />}
    </Tela>
  );
}
