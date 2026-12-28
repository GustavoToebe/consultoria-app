import { router, useLocalSearchParams } from 'expo-router';
import { Play } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { PrincipalComApoio } from '../../ui/PrincipalComApoio';
import { Texto } from '../../ui/Texto';
import { useFaixaDaTela } from '../../ui/Tela';
import { TelaDoAluno } from '../TelaDoAluno';
import { alvoNovo } from './alvoDoCardio';
import { CamposDoCardio, TipoDoCardio } from './CamposDoCardio';
import { CartaoDosCardios } from './CartaoDosCardios';
import { CronometroDoCardio } from './CronometroDoCardio';
import { useAcoesDoCardio } from './useAcoesDoCardio';
import { useFormularioDoCardio } from './useFormularioDoCardio';

type Modo = 'feito' | 'agora';
const MODOS: { valor: Modo; rotulo: string }[] = [{ valor: 'feito', rotulo: 'Já fiz' }, { valor: 'agora', rotulo: 'Fazer agora' }];

const sair = () => (router.canGoBack() ? router.back() : router.replace('/aluno/treino'));

/**
 * Cardio por conta própria: digitar o que já fez ou cronometrar agora (D6, os dois acabam no mesmo resumo). O modo fica no
 * endereço (`?modo=agora`), então o cronômetro reabre nele; sem pedido, quem tem cardio em andamento cai no cronômetro.
 */
export function TelaRegistrarCardio() {
  return <TelaDoAluno bordas={['top']}><Conteudo /></TelaDoAluno>;
}

function Conteudo() {
  const { modo: pedido } = useLocalSearchParams<{ modo?: string }>();
  const comApoio = useFaixaDaTela() !== 'compacta';
  const form = useFormularioDoCardio(alvoNovo(hojeEmBrasilia()), sair);
  const acoes = useAcoesDoCardio({ aoSalvar: sair });
  const modo: Modo = pedido === 'agora' || pedido === 'feito' ? pedido : acoes.andamento ? 'agora' : 'feito';
  const agora = modo === 'agora';
  // No cronômetro só o que foi digitado em "Já fiz" pede confirmação: escolher o tipo não é trabalho a perder.
  const digitou = Object.values(form.textos).some((t) => t?.trim());
  const { fechar, aviso } = useFecharComAviso(true, form.alterado && (!agora || digitou), sair);
  // A data do cronômetro é a do começo: passar da meia-noite não muda o dia do cardio (D8).
  const comecar = () => acoes.comecar({ data: hojeEmBrasilia(), tipo: form.tipo });

  const principal = (
    <Cartao>
      <View style={estilos.corpo}>
        <Escolha<Modo> descricao="Como registrar" opcoes={MODOS} valor={modo} aoMudar={(m) => router.setParams({ modo: m })} segmentosIguais />
        {agora && acoes.andamento ? <CronometroDoCardio andamento={acoes.andamento} acoes={acoes} /> : (
          <>
            <TipoDoCardio form={form} />
            {agora ? <Texto variante="suave">O tempo continua contando se você sair desta tela ou fechar o aplicativo.</Texto> : <CamposDoCardio form={form} />}
            <RodapeDeAcoes empilhar={!comApoio} status={!agora && form.falha ? <MensagemDeErro erro={form.falha} /> : undefined}>
              <Botao rotulo="Cancelar" tipo="secundario" desabilitado={form.salvando} aoTocar={fechar} />
              {agora ? <Botao rotulo="Começar" rotuloAcessivel="Começar cardio" Icone={Play} aoTocar={comecar} />
                : <Botao rotulo="Salvar cardio" carregando={form.salvando} aoTocar={form.salvar} />}
            </RodapeDeAcoes>
          </>
        )}
      </View>
    </Cartao>
  );

  return (
    <>
      <Cabecalho titulo="Registrar cardio" voltar="/aluno/treino" aoVoltar={fechar} />
      {/* Folga de 72: com a padrão (80) o apoio nasce 3 px abaixo do formulário, porque este cabeçalho não tem subtítulo. */}
      <PrincipalComApoio topoDoApoio={espaco(9)} principal={principal} apoio={comApoio ? <CartaoDosCardios /> : null} rotuloDoApoio="Últimos cardios" />
      {acoes.pecas}
      {aviso}
    </>
  );
}

const estilos = StyleSheet.create({ corpo: { gap: espaco(3) } });
