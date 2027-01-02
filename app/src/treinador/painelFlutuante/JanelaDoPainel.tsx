import { Eye, EyeOff, HeadphoneOff, Headphones, Maximize2, Minimize2, Pause, Pin, PinOff, Play, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ajustarPainel, arrastarPainel, fecharPainel, usePainel, type RetratoDoPainel } from '../../desktop/painelFlutuante';
import { agirNoRelogio, usePassou, useRelogio } from '../../desktop/relogioDesktop';
import { tempoDaBarra } from '../../dominio/painelFlutuante';
import { contagemEmTexto, restanteEm, type AcaoDoRelogio } from '../../dominio/relogio';
import { sistemaDesktop } from '../../plataforma/ambiente';
import { TemaDoPainel, useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { AbaFocoDoPainel, AbaHoje, AbaTarefas } from './AbasDoPainel';
import { BlocoDaMusica } from './BlocoDaMusica';

/**
 * A janela do painel flutuante (`painel.rs`): sem sessão, sem rotas e sem chamar a API. O que ela mostra a janela principal
 * publica; o que ela faz a principal executa (o foco, o Rust).
 */
export function JanelaDoPainel() {
  const retrato = usePainel();
  // O HTML do export traz a animação de abertura, que o painel não mostra.
  useEffect(() => {
    if (window.__abertura) window.__abertura.pronto();
    else document.getElementById('abertura')?.remove();
  }, []);
  return (
    <GestureHandlerRootView style={estilos.cheio}>
      <SafeAreaProvider>
        <TemaDoPainel aparencia={retrato?.resumo?.aparencia ?? null}>
          <Quadro retrato={retrato} />
        </TemaDoPainel>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const ABAS = [{ valor: 'hoje', rotulo: 'Hoje' }, { valor: 'tarefas', rotulo: 'Tarefas' }, { valor: 'foco', rotulo: 'Foco' }] as const;
type Aba = (typeof ABAS)[number]['valor'];

const ajustar = (ajuste: Parameters<typeof ajustarPainel>[0]) => void ajustarPainel(ajuste).catch(() => undefined);
const fechar = () => void fecharPainel().catch(() => undefined);

/** Segurar o fundo da barra ou o título move a janela, que não tem moldura. */
const arraste = { onMouseDown: (e: { button?: number }) => { if (!e.button) arrastarPainel(); } } as object;

function Quadro({ retrato }: { retrato: RetratoDoPainel | null }) {
  const { cores, modo } = useTema();
  const [aba, setAba] = useState<Aba>('hoje');
  useEffect(() => {
    document.documentElement.style.colorScheme = modo === 'ESCURO' ? 'dark' : 'light';
    document.title = 'Painel do Overtraining';
  }, [modo]);
  if (!retrato) return <View style={[estilos.cheio, { backgroundColor: cores.fundo }]} />;
  const { preferencias: { barra, fixado, oculto, musica }, resumo } = retrato;
  const moldura = [estilos.cheio, estilos.moldura, { backgroundColor: cores.fundo, borderColor: cores.divisor }];
  if (barra) return <View style={moldura}><Barra oculto={oculto} musica={musica} entrou={!!resumo} /></View>;
  return (
    <View style={moldura}>
      <View style={[estilos.topo, { borderBottomColor: cores.divisor }]}>
        <View style={estilos.nome} {...arraste}><Texto variante="subtitulo" nivel={1}>Painel</Texto></View>
        <IconeBotao Icone={oculto ? EyeOff : Eye} rotulo={oculto ? 'Mostrar nomes' : 'Esconder nomes'} aoTocar={() => ajustar({ oculto: !oculto })} />
        <IconeBotao Icone={fixado ? Pin : PinOff} rotulo={fixado ? 'Deixar de ficar por cima' : 'Ficar por cima dos outros programas'} aoTocar={() => ajustar({ fixado: !fixado })} />
        {/* Só o Windows informa o que toca. O botão fica aqui, e não no bloco, que some: daqui dá para ligar de novo. */}
        {sistemaDesktop() === 'windows' ? <IconeBotao Icone={musica ? Headphones : HeadphoneOff} rotulo={musica ? 'Esconder a música' : 'Mostrar a música'} aoTocar={() => ajustar({ musica: !musica })} /> : null}
        <IconeBotao Icone={Minimize2} rotulo="Reduzir à barra" aoTocar={() => ajustar({ barra: true })} />
        <IconeBotao Icone={X} rotulo="Fechar o painel" aoTocar={fechar} />
      </View>
      {resumo ? (
        <>
          <ScrollView contentContainerStyle={estilos.corpo} keyboardShouldPersistTaps="handled">
            <Abas<Aba> abas={[...ABAS]} ativa={aba} aoMudar={setAba} vao={espaco(2)}>
              {aba === 'hoje' ? <AbaHoje resumo={resumo} oculto={oculto} />
                : aba === 'tarefas' ? <AbaTarefas resumo={resumo} oculto={oculto} />
                  : <AbaFocoDoPainel oculto={oculto} />}
            </Abas>
          </ScrollView>
          {musica ? <BlocoDaMusica /> : null}
        </>
      ) : (
        <View style={estilos.centro}><Texto variante="subtitulo">Entre no Overtraining</Texto></View>
      )}
    </View>
  );
}

/** A barra fina: o que está contando, sem abrir o painel. */
function Barra({ oculto, musica, entrou }: { oculto: boolean; musica: boolean; entrou: boolean }) {
  const { visao } = useRelogio();
  const tempo = entrou ? tempoDaBarra(visao, oculto) : null;
  const passou = usePassou(!!tempo?.contagem.rodando);
  const foco = entrou && (visao?.foco?.fase === 'FOCO' || visao?.foco?.fase === 'PAUSA') ? visao.foco : null;
  const agir = (acao: AcaoDoRelogio) => void agirNoRelogio(acao).catch(() => undefined);
  let conteudo: ReactNode = <Texto variante="suave">{entrou ? 'Nada contando' : 'Entre no Overtraining'}</Texto>;
  if (tempo) {
    conteudo = (
      <View style={estilos.tempo}>
        <Texto numerico variante="subtitulo">{contagemEmTexto(restanteEm(tempo.contagem, passou))}</Texto>
        <Texto variante="suave" numberOfLines={1} style={estilos.rotulo}>{tempo.contagem.rodando ? tempo.rotulo : `${tempo.rotulo} em pausa`}</Texto>
      </View>
    );
  }
  return (
    <View style={estilos.barra}>
      <View style={estilos.nome} {...arraste}>{conteudo}</View>
      {foco ? <IconeBotao Icone={foco.contagem.rodando ? Pause : Play} rotulo={foco.contagem.rodando ? 'Pausar' : 'Continuar'}
        aoTocar={() => agir({ tipo: foco.contagem.rodando ? 'FOCO_PAUSAR' : 'FOCO_RETOMAR' })} /> : null}
      {entrou && musica ? <BlocoDaMusica barra /> : null}
      <IconeBotao Icone={Maximize2} rotulo="Abrir o painel inteiro" aoTocar={() => ajustar({ barra: false })} />
      <IconeBotao Icone={X} rotulo="Fechar o painel" aoTocar={fechar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  cheio: { flex: 1 },
  // Sem moldura do sistema: um fio separa a janela do que está atrás.
  moldura: { borderWidth: 1, overflow: 'hidden' },
  topo: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, paddingRight: espaco(0.5) },
  nome: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', paddingHorizontal: espaco(1.5), userSelect: 'none' },
  corpo: { padding: espaco(1.5) },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: espaco(3) },
  barra: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingRight: espaco(0.5) },
  tempo: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  rotulo: { flexShrink: 1 },
});
