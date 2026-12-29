import { usePathname } from 'expo-router';
import { RefreshCw } from 'lucide-react-native';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { barraVisivel, SILENCIO_DO_DEPOIS_MS } from '../dominio/versaoDoApp';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO, VEU } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { guardaAtiva } from '../ui/GuardaDeSaida';
import { Texto } from '../ui/Texto';
import { useTrocaAutomatica } from './useTrocaAutomatica';
import { recarregarNaVersaoNova, useVersaoNova } from './useVersaoNova';

/** Quanto tempo a saída fica liberada depois do "Atualizar": se o recarregar não vier, a guarda volta a perguntar. */
const LIBERACAO_DO_RECARREGAR_MS = 10_000;

/**
 * Versão nova na web (D20/D21; 28/12): `/version.json` diferente da versão embutida (`useVersaoNova`). A troca é automática
 * em momento seguro (`useTrocaAutomatica`); a barra é a reserva, para quando isso não foi possível. "Atualizar" passa pela guarda de saída (com alteração não salva, o mesmo "Sair sem salvar?",
 * com "Salvar e sair" quando a tela sabe salvar); "Depois" esconde por 30 minutos ou até a próxima tela. "Ver o que
 * mudou" só com `aoVerOQueMudou` (hoje ninguém passa: as Novidades da versão nova só existem no código dela, e a janela
 * de Novidades já as mostra depois de atualizar). Versão obrigatória (`versaoMinima`) vira uma janela que não fecha.
 */
export function BarraAtualizacaoPwa({ aoVerOQueMudou }: { aoVerOQueMudou?: () => void } = {}) {
  const rota = usePathname();
  // Só a versão publicada decide: Service Worker novo em espera sozinho não avisa (a página já veio da rede, e o aviso
  // voltava a cada recarregar quando ele não ativava, 15/12).
  const { situacao, versao } = useVersaoNova(rota);
  const { liberarBarra, treinando } = useTrocaAutomatica(rota, situacao, versao);
  const [adiadaEm, setAdiadaEm] = useState<string | null>(null);

  // "Depois" vale até a próxima tela (ajuste na renderização, sem efeito) ou até passar o silêncio.
  if (adiadaEm !== null && adiadaEm !== rota) setAdiadaEm(null);
  useEffect(() => {
    if (adiadaEm === null) return;
    const relogio = setTimeout(() => setAdiadaEm(null), SILENCIO_DO_DEPOIS_MS);
    return () => clearTimeout(relogio);
  }, [adiadaEm]);

  // Treinando, nem barra nem janela obrigatória: o cronômetro do descanso vive só em memória.
  if (treinando || !barraVisivel(situacao, adiadaEm !== null) || (situacao === 'nova' && !liberarBarra)) return null;

  if (situacao === 'obrigatoria') return <JanelaDeVersaoObrigatoria versao={versao} />;
  return <BarraVisivel versao={versao} aoAdiar={() => setAdiadaEm(rota)} aoVerOQueMudou={aoVerOQueMudou} />;
}

/**
 * "Atualizar", dos dois desenhos: passa pela guarda e recarrega. O estado mora em quem aparece (o relógio da liberação
 * não mexe em nada desmontado).
 */
function useAtualizar(versao: string | null) {
  const [atualizando, setAtualizando] = useState(false);
  const atualizar = () => {
    if (atualizando) return;
    const guarda = guardaAtiva();
    guarda.confirmar(() => {
      // Já respondeu "Sair sem salvar" (ou não havia o que perder): o recarregar não pergunta de novo.
      const soltar = guarda.liberar();
      setTimeout(() => { soltar(); setAtualizando(false); }, LIBERACAO_DO_RECARREGAR_MS);
      setAtualizando(true);
      void recarregarNaVersaoNova(versao);
    });
  };
  return { atualizando, atualizar };
}

/**
 * Distância do pé da janela ao topo da barra de baixo do celular (as abas e o que o aluno empilha sobre elas: treino em
 * andamento, sincronização, descanso), ou 0 sem ela (PC, menu lateral). A barra só existe na web, então lê o DOM.
 */
export function alturaDaBarraDeBaixo(): number {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function' || typeof window === 'undefined') return 0;
  const janela = window.innerHeight;
  let topo = janela;
  // O menu lateral também é `menubar`, mas começa no alto: só conta o que começa na metade de baixo.
  for (const el of document.querySelectorAll('[data-testid="bloco-de-baixo"], [role="menubar"]')) {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.top >= janela / 2 && r.top < topo) topo = r.top;
  }
  return Math.round(janela - topo);
}

/** `bottom` da barra: acima da barra de baixo (8 px) e nunca dentro da área segura (indicador de início do iPhone). */
export function baseDaBarraPwa(margemInferior: number, barraDeBaixo: number): number {
  return Math.max(margemInferior + espaco(2), barraDeBaixo > 0 ? barraDeBaixo + espaco(1) : 0);
}

// shortcut: a barra de baixo muda sem avisar (some ao rolar e na execução do treino, cresce com o texto grande); com a
// barra na tela, mede de novo duas vezes por segundo. Trocar por uma medida publicada pela `Navegacao` se pesar.
function assinarMedida(mudou: () => void): () => void {
  const relogio = setInterval(mudou, 500);
  return () => clearInterval(relogio);
}

function BarraVisivel({ versao, aoAdiar, aoVerOQueMudou }: { versao: string | null; aoAdiar: () => void; aoVerOQueMudou?: () => void }) {
  const { cores, bordas } = useTema();
  const { atualizando, atualizar: aoAtualizar } = useAtualizar(versao);
  const margem = useSafeAreaInsets();
  const barraDeBaixo = useSyncExternalStore(assinarMedida, alturaDaBarraDeBaixo, () => 0);

  return (
    <View
      pointerEvents="box-none"
      style={[estilos.camada, { bottom: baseDaBarraPwa(margem.bottom, barraDeBaixo) }]}
    >
      <View
        testID="barra-atualizacao-pwa"
        role="status"
        accessibilityLiveRegion="polite"
        style={[
          estilos.barra,
          {
            backgroundColor: cores.superficie,
            borderColor: cores.borda,
            borderWidth: bordas.bloco,
            boxShadow: cores.sombra,
          },
        ]}
      >
        <View style={estilos.mensagem}>
          <RefreshCw size={18} color={cores.acao} strokeWidth={2} aria-hidden />
          <Texto style={estilos.texto}>Nova versão do Overtraining disponível</Texto>
        </View>
        <View style={estilos.acoes}>
          {aoVerOQueMudou ? <Botao tamanho="pequeno" tipo="fantasma" rotulo="Ver o que mudou" aoTocar={aoVerOQueMudou} /> : null}
          <Botao tamanho="pequeno" tipo="secundario" rotulo="Depois" rotuloAcessivel="Lembrar depois da versão nova" desabilitado={atualizando} aoTocar={aoAdiar} />
          <Botao tamanho="pequeno" rotulo="Atualizar" rotuloAcessivel="Atualizar para a versão nova" carregando={atualizando} aoTocar={aoAtualizar} />
        </View>
      </View>
    </View>
  );
}

/** `versaoMinima` (desligada: o `version.json` sai com ela nula): a versão em uso não vale mais e só há "Atualizar". */
// shortcut: sem prender o foco (Tab sai da janela para a tela de trás); inerte até o `version.json` trazer `versaoMinima`.
// Prender o foco na janela quando ligar a versão mínima.
function JanelaDeVersaoObrigatoria({ versao }: { versao: string | null }) {
  const { cores, bordas } = useTema();
  const { atualizando, atualizar: aoAtualizar } = useAtualizar(versao);
  return (
    <View style={[estilos.cobertura, { backgroundColor: VEU }]}>
      <View
        testID="janela-versao-obrigatoria"
        role="alertdialog"
        aria-modal
        aria-label="Atualize o Overtraining"
        style={[estilos.janela, { backgroundColor: cores.superficie, borderColor: cores.borda, borderWidth: bordas.bloco, boxShadow: cores.sombra }]}
      >
        <Texto variante="bloco" nivel={2}>Atualize o Overtraining</Texto>
        <Texto variante="suave">Esta versão do app não vale mais. Atualize para continuar; leva poucos segundos.</Texto>
        <Botao rotulo="Atualizar agora" carregando={atualizando} cheio aoTocar={aoAtualizar} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  camada: {
    position: 'absolute',
    left: espaco(2),
    right: espaco(2),
    alignItems: 'center',
    zIndex: 1000,
  },
  barra: {
    width: '100%',
    maxWidth: 560,
    borderRadius: RAIO,
    paddingVertical: espaco(1.25),
    paddingLeft: espaco(2),
    paddingRight: espaco(1),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: espaco(1.5),
  },
  mensagem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1.25),
    flexShrink: 1,
    flexGrow: 1,
    minWidth: 200,
  },
  texto: {
    flexShrink: 1,
  },
  acoes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    marginLeft: 'auto',
  },
  cobertura: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: espaco(2),
    zIndex: 1000,
  },
  janela: {
    width: '100%',
    maxWidth: 440,
    borderRadius: RAIO,
    padding: espaco(3),
    gap: espaco(1.5),
  },
});
