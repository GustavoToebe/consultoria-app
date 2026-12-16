import { router } from 'expo-router';
import { AlertCircle, ChevronDown, Hourglass } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { acessoAoAssinar } from '../../dominio/assinatura';
import { plataformaDoApp } from '../../dominio/financeiro';
import { DIAS_DO_TESTE, estadoDoPrazo, ultimoDiaDoTeste, type RelogioDoTeste } from '../../dominio/prazoTeste';
import { lugarDaListaDeTags, type Retangulo } from '../../dominio/selosDaLinhaDeAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, RAIO, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';

const FOLGA = 16;

export function TarjaDoTeste({ lateral = false }: { lateral?: boolean }) {
  const sessao = useSessao();
  if (sessao.usuario?.papel !== 'TREINADOR' || !sessao.prazoTeste || sessao.suporte || sessao.testeJaUsado || !sessao.pode('CONTA_LER')) return null;
  const podeAssinar = acessoAoAssinar({
    administrador: sessao.perfilEquipe?.acessoTotal === true,
    suporte: !!sessao.suporte,
    plataforma: plataformaDoApp(Platform.OS),
    chaves: { pagarNoIos: sessao.pagarNoIos, pagarNoAndroid: sessao.pagarNoAndroid },
  }).pode;
  return <Selo key={sessao.usuario?.id} lateral={lateral} relogio={sessao.prazoTeste} podeAssinar={podeAssinar} />;
}

function Selo({ lateral, relogio, podeAssinar }: { lateral: boolean; relogio: RelogioDoTeste; podeAssinar: boolean }) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const [instante, setInstante] = useState(() => performance.now());
  const [recolhido, setRecolhido] = useState(false);
  const [ancora, setAncora] = useState<Retangulo | null>(null);
  const [altura, setAltura] = useState(0);
  const botao = useRef<View>(null);
  const estado = estadoDoPrazo(relogio, instante);
  const { dias, cronometro, diasNaBarra, proximaAtualizacao } = estado;
  useEffect(() => {
    if (dias === 0) return;
    const timer = setTimeout(() => setInstante(performance.now()), Math.max(16, proximaAtualizacao));
    return () => clearTimeout(timer);
  }, [dias, instante, proximaAtualizacao, relogio]);

  const titulo = dias === 0 ? 'Teste grátis terminou'
    : dias === 1 ? `Teste grátis · ${cronometro}` : `Teste grátis · faltam ${dias} dias`;
  const abreviado = dias === 0 ? 'Encerrado' : dias === 1 ? cronometro : `${dias}d`;
  const cor = dias === 0 ? cores.perigo : dias <= 2 ? cores.atencao : cores.textoSuave;
  const fundo = dias === 0 ? cores.perigoSuave : dias <= 2 ? cores.atencaoSuave : cores.superficie;
  const Icone = dias === 0 ? AlertCircle : Hourglass;
  const largura = Math.min(320, width - 2 * FOLGA);
  const posicao = ancora && lugarDaListaDeTags(ancora, { largura, altura }, { largura: width, altura: height }, FOLGA);
  const fechar = () => { setAncora(null); botao.current?.focus(); };
  return (
    <View style={[estilos.rodape, lateral && estilos.lateral]} testID="rodape-teste-gratis">
      <View style={[estilos.selo, !lateral && !recolhido && estilos.faixa, { backgroundColor: fundo, borderColor: cores.borda }]}>
        <Pressable ref={botao} style={estilos.acionador} accessibilityRole="button" accessibilityLabel={titulo}
          accessibilityHint="Detalhes do teste grátis" accessibilityState={{ expanded: !!ancora }}
          onPress={() => botao.current?.measureInWindow((x, y, w, h) => setAncora({ x, y, w, h }))}>
          <Icone color={cor} size={16} />
          <View style={estilos.textos}>
            <Texto variante="pequeno" cor={cor} style={estilos.tabular}>{recolhido ? abreviado : titulo}</Texto>
            {!recolhido && <View style={estilos.barra} accessibilityRole="progressbar"
              accessibilityLabel="Dias restantes" accessibilityValue={{ min: 0, max: DIAS_DO_TESTE, now: diasNaBarra }}>
              {Array.from({ length: DIAS_DO_TESTE }, (_, i) => <View key={i}
                style={[estilos.segmento, { backgroundColor: i < diasNaBarra ? cor : cores.divisor }]} />)}
            </View>}
          </View>
        </Pressable>
        <Pressable style={estilos.recolher} accessibilityRole="button" accessibilityLabel={recolhido ? 'Expandir teste grátis' : 'Recolher teste grátis'}
          onPress={() => setRecolhido(!recolhido)}>
          <ChevronDown color={cor} size={16} style={recolhido ? { transform: [{ rotate: '180deg' }] } : undefined} />
        </Pressable>
      </View>
      {posicao && <Modal transparent visible animationType="none" onRequestClose={fechar} statusBarTranslucent>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Fechar detalhes do teste" onPress={fechar} />
        <View role="dialog" aria-label="Detalhes do teste grátis" accessibilityViewIsModal
          onLayout={(e) => setAltura(e.nativeEvent.layout.height)}
          style={[estilos.popover, { top: posicao.topo, left: posicao.esquerda, width: largura, opacity: altura ? 1 : 0,
            backgroundColor: cores.superficie, borderColor: cores.borda }]}>
          <Texto variante="bloco">{dias === 0 ? 'Teste grátis terminou' : 'Teste grátis'}</Texto>
          <Texto>{dias === 0 ? `Seu teste terminou em ${ultimoDiaDoTeste(relogio.fim)}.`
            : `Seu teste vai até ${ultimoDiaDoTeste(relogio.fim)}.`}</Texto>
          {podeAssinar && <Botao rotulo="Escolher plano" aoTocar={() => { setAncora(null); router.push('/treinador/minha-conta'); }} />}
        </View>
      </Modal>}
    </View>
  );
}

const estilos = StyleSheet.create({
  rodape: { alignItems: 'flex-end', paddingHorizontal: espaco(1), paddingVertical: espaco(0.5) },
  faixa: { width: '100%', justifyContent: 'space-between' },
  lateral: { paddingHorizontal: espaco(2), paddingVertical: espaco(1) },
  selo: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: RAIO, maxWidth: '100%' },
  acionador: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), paddingLeft: espaco(1.5), flexShrink: 1 },
  textos: { flexShrink: 1, gap: espaco(0.5) },
  barra: { flexDirection: 'row', gap: 3 },
  segmento: { height: 3, flex: 1, borderRadius: 2 },
  recolher: { minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
  popover: { position: 'absolute', borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1) },
});
