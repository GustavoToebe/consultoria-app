import { AppWindow, Check, Download, Ellipsis, FolderOpen, Globe, Monitor, RefreshCw, Share, ShieldCheck, Smartphone, SquarePlus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { configuracaoPublica } from '../api/rotas';
import { ehDesktop } from '../plataforma/ambiente';
import {
  apkDaConfiguracao, CHAVE_DA_DISPENSA, comoInstalar, dispensaValendo, ofereceBaixarNoComputador, PAGINA_DE_DOWNLOAD,
  precisaDaConfiguracao, type ComoInstalar,
} from '../dominio/instalacaoDoApp';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Folha } from '../ui/Folha';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { ListaComIcones, type ItemComIcone } from '../ui/ListaComIcones';
import { useDicaNoMenu, useMenuLateral } from '../ui/Navegacao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { instalarPwa, useEstadoPwa } from './estadoPwa';

const TITULO: Record<Exclude<ComoInstalar['tipo'], 'nada'>, string> = {
  prompt: 'Instalar o app',
  ios: 'Instalar no iPhone ou iPad',
  mac: 'Instalar no Mac',
  apk: 'App para Android',
};

// O PWA guarda só o esqueleto público: nada aqui promete uso sem internet.
const ITENS: Record<Exclude<ComoInstalar['tipo'], 'nada'>, readonly ItemComIcone[]> = {
  prompt: [
    { icone: AppWindow, texto: 'Abre pelo ícone, em janela própria, sem a barra do navegador.' },
    { icone: RefreshCw, texto: 'Atualiza sozinho, sem passar por loja de aplicativos.' },
  ],
  ios: [
    { icone: Share, texto: 'No Safari, toque em Compartilhar (o quadrado com a seta).' },
    { icone: SquarePlus, texto: 'Escolha "Adicionar à Tela de Início".' },
    { icone: Check, texto: 'Toque em "Adicionar". O ícone aparece na tela inicial.' },
  ],
  mac: [
    { icone: AppWindow, texto: 'No Safari, abra o menu Arquivo.' },
    { icone: SquarePlus, texto: 'Escolha "Adicionar ao Dock".' },
    { icone: Check, texto: 'Clique em "Adicionar". O app abre pelo Dock, em janela própria.' },
  ],
  apk: [
    { icone: Smartphone, texto: 'Baixe o app Android do Overtraining.' },
    { icone: FolderOpen, texto: 'Abra o arquivo baixado e toque em Instalar.' },
    { icone: ShieldCheck, texto: 'Se o Android pedir, permita instalar apps desta fonte.' },
  ],
};

/**
 * Seção de Aparência e preferências quando o navegador não oferece o clique único (15/12): o Chrome sem o
 * `beforeinstallprompt` (já instalado e aberto numa aba, ou ainda sem os critérios dele), o Firefox e os outros. Os passos do
 * menu do próprio navegador, sem prometer o que ele talvez não tenha.
 */
const ITENS_DO_MENU_DO_NAVEGADOR: readonly ItemComIcone[] = [
  { icone: Ellipsis, texto: 'Abra o menu do navegador (⋮ ou ⋯).' },
  { icone: SquarePlus, texto: 'Escolha "Instalar" ou "Adicionar à tela inicial". Já instalado, o menu mostra "Abrir no app".' },
  { icone: Globe, texto: 'Sem a opção no menu, use o Chrome ou o Edge para instalar.' },
];

const AVISO_INSTALADO = 'App instalado ✓';
const FALHA_AO_ABRIR_APK = 'Não foi possível abrir o download. Tente de novo.';

/** Leitura do navegador; no app nativo `navigator.userAgent` não existe e tudo dá `nada` (o estado do PWA nativo é vazio). */
const userAgent = () => (typeof navigator !== 'undefined' && typeof navigator.userAgent === 'string' ? navigator.userAgent : '');
const toquesMaximos = () => (typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0);

function armazenamento(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // Navegador com o armazenamento bloqueado: o "Agora não" vale só nesta tela.
  }
}

/** O que oferecer aqui. O aluno no Android espera a configuração pública (o APK) antes de mostrar qualquer coisa. */
function useComoInstalar(): { como: ComoInstalar; instalando: boolean } {
  const { instalado, podeInstalar, instalando } = useEstadoPwa();
  const { usuario } = useSessao();
  // Sem sessão (o convite do aluno) é o aluno; o treinador nunca é desviado ao APK.
  const publico = usuario?.papel === 'TREINADOR' ? 'treinador' : 'aluno';
  const ua = userAgent();
  const comConfiguracao = precisaDaConfiguracao({ userAgent: ua, instalado, publico });
  const config = useCarregar(comConfiguracao ? 'instalar-app:configuracao-publica' : null, () => configuracaoPublica());
  const apk = !comConfiguracao ? null : config.carregando ? undefined : apkDaConfiguracao(config.dados);
  // Durante o diálogo do navegador o prompt já foi gasto (`podeInstalar` cai): o botão segue no lugar, carregando.
  const como = comoInstalar({ userAgent: ua, toquesMaximos: toquesMaximos(), instalado, temPrompt: podeInstalar || instalando, publico, apk });
  return { como, instalando };
}

/**
 * "App instalado ✓" no `appinstalled` do navegador (nunca pela troca de `instalado`, que também liga ao abrir o app já
 * instalado). O cartão do Início e o item do menu ficam montados juntos: o mesmo evento avisa uma vez só.
 */
const eventosAvisados = new WeakSet<object>();
function useAvisoDeAppInstalado() {
  const { avisar } = useAviso();
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
    const aoInstalar = (evento: Event) => {
      if (eventosAvisados.has(evento)) return;
      eventosAvisados.add(evento);
      avisar(AVISO_INSTALADO, 'sucesso');
    };
    window.addEventListener('appinstalled', aoInstalar);
    return () => window.removeEventListener('appinstalled', aoInstalar);
  }, [avisar]);
}

/**
 * Cartão "Instalar o app" (só web; no nativo não aparece). Em Aparência e preferências (padrão, `onde="preferencias"`) fica
 * sempre que há como instalar; no Início e no convite ganha o "Agora não", que o esconde por 30 dias neste aparelho (o item
 * fixo do menu lateral do treinador continua lá). Chrome/Edge instalam em um clique; o Safari mostra os passos do próprio
 * menu; o aluno no Android com APK configurado baixa o APK.
 */
export function CartaoInstalarPwa({ onde = 'preferencias' }: { onde?: 'preferencias' | 'inicio' | 'convite' }) {
  const { como, instalando } = useComoInstalar();
  const { avisar } = useAviso();
  const dispensavel = onde !== 'preferencias';
  const [dispensado, setDispensado] = useState(() => {
    if (!dispensavel) return false;
    try {
      return dispensaValendo(armazenamento()?.getItem(CHAVE_DA_DISPENSA) ?? null, Date.now());
    } catch {
      // localStorage bloqueado (cookies desligados, Safari privado antigo): mostra o cartão.
      return false;
    }
  });
  useAvisoDeAppInstalado();

  if (como.tipo === 'nada' || dispensado) return null;

  const agoraNao = () => {
    try {
      armazenamento()?.setItem(CHAVE_DA_DISPENSA, String(Date.now()));
    } catch {
      // Cota cheia ou modo privado: some só nesta tela.
    }
    setDispensado(true);
  };

  return (
    <View testID="cartao-instalar-pwa">
      <Cartao titulo={TITULO[como.tipo]}>
        <View style={estilos.corpo}>
          <ListaComIcones itens={ITENS[como.tipo]} />
          {como.tipo === 'prompt' || como.tipo === 'apk' || dispensavel ? (
            <LinhaDeAcoes>
              {como.tipo === 'prompt' ? (
                <Botao tipo="secundario" rotulo="Instalar app" Icone={Download} carregando={instalando} aoTocar={() => void instalarPwa()} />
              ) : null}
              {como.tipo === 'apk' ? (
                <Botao tipo="secundario" rotulo="Baixar app Android" Icone={Download}
                  aoTocar={() => void Linking.openURL(como.url).catch(() => avisar(FALHA_AO_ABRIR_APK, 'perigo'))} />
              ) : null}
              {dispensavel ? <Botao tipo="fantasma" rotulo="Agora não" rotuloAcessivel="Agora não instalar o app" aoTocar={agoraNao} /> : null}
            </LinhaDeAcoes>
          ) : null}
        </View>
      </Cartao>
    </View>
  );
}

/**
 * "Instalar o app" dentro do cartão "Navegador e app" de Aparência e preferências (15/12; antes, um cartão próprio na
 * largura toda). Sempre aparece na web (15/12, pedido do Gustavo: com o app já instalado e aberto numa aba, o Chrome não
 * manda o `beforeinstallprompt` e a seção sumia): com o clique único, a lista e "Instalar app"; já instalado, a mesma lista e
 * "✓ App instalado neste aparelho" no lugar do botão, na altura dele; no Safari, os passos do menu dele; sem nada disso, os
 * passos do menu do navegador. No app nativo: nada.
 */
/** Se a `SecaoInstalarApp` mostra algo aqui (quem monta o cartão decide se a linha existe, sem deixar um divisor solto). */
export function useTemSecaoInstalarApp(): boolean {
  return Platform.OS === 'web';
}

export function SecaoInstalarApp() {
  const { como, instalando } = useComoInstalar();
  const { instalado } = useEstadoPwa();
  const { avisar } = useAviso();
  const { cores } = useTema();
  useAvisoDeAppInstalado();
  if (Platform.OS !== 'web') return null;
  const itens = instalado ? ITENS.prompt : como.tipo === 'nada' ? ITENS_DO_MENU_DO_NAVEGADOR : ITENS[como.tipo];
  return (
    <View testID="secao-instalar-app" style={estilos.secao}>
      {/* O download do computador fica na linha do título: numa linha própria, a coluna passava da vizinha. */}
      <View style={estilos.tituloDaSecao}>
        <Texto variante="secao" nivel={3}>Instalar o app</Texto>
        {!ehDesktop() && ofereceBaixarNoComputador(userAgent(), toquesMaximos()) ? (
          <View style={estilos.noTitulo}>
            <Botao tipo="fantasma" rotulo="Baixar para Windows ou Mac" Icone={Monitor}
              aoTocar={() => void Linking.openURL(PAGINA_DE_DOWNLOAD).catch(() => avisar(FALHA_AO_ABRIR_APK, 'perigo'))} />
          </View>
        ) : null}
      </View>
      <ListaComIcones itens={itens} />
      {instalado ? (
        <View style={estilos.instalado}>
          <Check size={18} color={cores.sucesso} strokeWidth={2.5} aria-hidden />
          <Texto>App instalado neste aparelho</Texto>
        </View>
      ) : como.tipo === 'prompt' ? (
        <Botao tipo="secundario" rotulo="Instalar app" Icone={Download} carregando={instalando} aoTocar={() => void instalarPwa()} />
      ) : como.tipo === 'apk' ? (
        <Botao tipo="secundario" rotulo="Baixar app Android" Icone={Download}
          aoTocar={() => void Linking.openURL(como.url).catch(() => avisar(FALHA_AO_ABRIR_APK, 'perigo'))} />
      ) : null}
    </View>
  );
}

/**
 * Item fixo "Instalar o app" no rodapé do menu lateral do treinador (web), acima da conta, no desenho dos itens do menu
 * (aberto, minimizado com a dica e trilho com o rótulo embaixo). Ignora o "Agora não": é o caminho de volta. Só aparece com
 * instalação em um clique ou com os passos do Safari; os passos abrem numa folha.
 */
export function ItemInstalarNoMenu() {
  const { como, instalando } = useComoInstalar();
  const { cores } = useTema();
  const { recolhido, trilho, esconderDica } = useMenuLateral();
  const [passosAbertos, setPassosAbertos] = useState(false);
  const no = useRef<View | null>(null);
  const soIcone = recolhido && !trilho;
  const dica = useDicaNoMenu('Instalar o app', soIcone, no);
  useAvisoDeAppInstalado();

  if (como.tipo !== 'prompt' && como.tipo !== 'ios' && como.tipo !== 'mac') return null;
  const passos = como.tipo === 'prompt' ? null : como.tipo;

  return (
    <View style={estilos.folgaDoItem}>
      <Pressable
        ref={no}
        accessibilityRole="button"
        accessibilityLabel="Instalar o app"
        accessibilityState={{ busy: instalando, disabled: instalando }}
        disabled={instalando}
        onPress={() => {
          esconderDica?.();
          if (passos) setPassosAbertos(true);
          else void instalarPwa();
        }}
        {...dica}
        style={(estado) => [
          estilos.item,
          recolhido && (trilho ? estilos.itemTrilho : estilos.itemRecolhido),
          sobre(estado) && { backgroundColor: cores.superficie2 },
        ]}>
        <Download size={20} color={cores.textoSuave} strokeWidth={2} aria-hidden />
        {soIcone ? null : (
          <Texto numberOfLines={1} style={[trilho ? estilos.rotuloTrilho : estilos.rotulo, { color: cores.textoSuave }]}>
            {trilho ? 'Instalar' : 'Instalar o app'}
          </Texto>
        )}
      </Pressable>
      {passos ? (
        <Folha visivel={passosAbertos} titulo={TITULO[passos]} aoFechar={() => setPassosAbertos(false)}
          rodape={<Botao rotulo="Entendi" aoTocar={() => setPassosAbertos(false)} />}>
          <ListaComIcones itens={ITENS[passos]} />
        </Folha>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  tituloDaSecao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(1) },
  // O alvo de 44 px sobra para cima e para baixo sem engordar a linha do título.
  noTitulo: { marginVertical: -espaco(1.75) },
  secao: { gap: espaco(1.5), paddingVertical: espaco(1.5) },
  // A altura do botão (`ALVO_TOQUE`): trocar o botão por esta linha não muda o tamanho do cartão.
  instalado: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE },
  // O desenho dos itens do menu (`ui/Navegacao`: `itemLateral`, `itemRecolhido`, `itemTrilho`), com a folga do anel de foco
  // dos lados e embaixo (em cima, a do bloco de Configurações e Ajuda já separa).
  folgaDoItem: { paddingHorizontal: espaco(0.5), paddingBottom: espaco(0.5) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), borderRadius: RAIO_CONTROLE },
  itemRecolhido: { justifyContent: 'center', paddingHorizontal: 0 },
  itemTrilho: { flexDirection: 'column', justifyContent: 'center', gap: 2, paddingHorizontal: 0, paddingVertical: espaco(0.5) },
  rotulo: { flexShrink: 1, fontSize: 15, fontFamily: fontes.medio },
  rotuloTrilho: { alignSelf: 'stretch', textAlign: 'center', fontSize: 12, lineHeight: 16, fontFamily: fontes.medio },
});
