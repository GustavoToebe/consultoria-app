import { router, usePathname, type Href } from 'expo-router';
import { ChevronUp, CreditCard, LogOut, Palette, Settings, ShieldCheck, SlidersHorizontal, UserRound, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { deixarParaONavegador, type CliqueDoNavegador } from '../dominio/cliqueDeLink';
import { inteiroComMilhar } from '../dominio/formatos';
import { iniciais } from '../dominio/fotoDePerfil';
import { itemAtivo, naConta } from '../dominio/gruposDoMenu';
import { itensDoMenuDoUsuario, type IdDoItemDoMenu } from '../dominio/menuDoUsuario';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { ConfirmarSaida } from './ConfirmarSaida';
import { useSaidaGuardada } from './GuardaDeSaida';
import { useDicaNoMenu, useMenuLateral, type ItemMenu } from './Navegacao';
import { useAlvoDoPasseio } from './Passeio';
import { sobre } from './sobre';
import { propsDeLink } from './propsDeLink';
import { Texto } from './Texto';
import { useCliqueFora, useTeclado } from './usoWeb';

export const ICONES_DO_MENU: Record<IdDoItemDoMenu, LucideIcon> = {
  configuracoes: Settings,
  'meus-dados': UserRound,
  seguranca: ShieldCheck,
  // A assinatura (plano e cobranças) tem ícone próprio: com o mesmo de Meus dados as duas linhas pareciam iguais.
  'minha-conta': CreditCard,
  marca: Palette,
  ajustes: SlidersHorizontal,
  sair: LogOut,
};

/** Uma linha do menu da conta: um atalho (Configurações, Ajuda, Novidades) ou um item da conta. `href` nulo = Sair. */
interface LinhaDoMenu {
  id: string;
  rotulo: string;
  href: Href | null;
  Icone: LucideIcon;
  /** A tela aberta é a desta linha (ou uma das telas dela). */
  atual: boolean;
  contagem?: { numero: number; descricao: string };
  /** Primeira linha da conta depois dos atalhos, ou Sair: leva o divisor em cima. */
  divisor: boolean;
}

/**
 * Conta de quem está logado, no rodapé fixo do menu lateral da web (guia de 11/11, D3). Menu aberto: as iniciais, o nome
 * (longo trunca com reticências), o perfil na equipe, o número do `sinal` (novidades não vistas) e a seta. Minimizado: só
 * as iniciais, com o nome na dica. Trilho: as iniciais com "Conta" embaixo. Nos dois, o `sinal` vira um ponto no avatar, e
 * o nome acessível sempre o diz ("Conta de Ana, 4 novidades"). Fica realçado (e com `aria-current`) nas telas da conta e
 * nas dos `atalhos`. Abre o menu: os `atalhos` (Configurações, Ajuda e Novidades, 14/12) no alto, um divisor, os itens da
 * conta (Meus dados, Segurança, Assinatura e faturas, Marca para o Administrador, Aparência e preferências, conforme a
 * permissão), outro divisor e Sair; a linha da tela aberta leva a barrinha e o `aria-current`. Abre para cima no menu aberto
 * e para o lado nos estreitos, sempre dentro da janela. Fecha com Esc (o foco volta ao botão) e com clique fora; setas
 * escolhem e Enter abre. Sair pede a confirmação de sempre. Janela baixa (zoom de 125 a 150%): o menu fica na altura que
 * cabe acima do botão (ao lado, até o pé dele), com o cabeçalho e o Sair fixos e o resto rolando. Sem foto: buscar a imagem
 * aqui seria uma chamada a mais em toda tela.
 */
export function CartaoDoUsuario({ atalhos = [], sinal }: {
  /** Itens do menu lateral que moram no menu da conta (já filtrados pela permissão, com a contagem de cada um). */
  atalhos?: readonly ItemMenu[];
  /** O que o cartão avisa (o número de novidades não vistas); zero não aparece. */
  sinal?: { numero: number; descricao: string };
}) {
  const { usuario, perfilEquipe, pode } = useSessao();
  const administrador = !!perfilEquipe?.acessoTotal;
  const { cores, marcaPeca } = useTema();
  const { recolhido, trilho, esconderDica } = useMenuLateral();
  const soIcone = recolhido && !trilho;
  const nome = usuario?.nome?.trim() || '—';
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const [saindo, setSaindo] = useState(false);
  // Espaço da janela para o menu: acima do botão (menu aberto) ou até o pé dele (ao lado); nulo antes de medir.
  const [alturaMaxima, setAlturaMaxima] = useState<number | null>(null);
  const { height: alturaDaJanela } = useWindowDimensions();
  const caixa = useRef<View>(null);
  const botaoRef = useRef<View | null>(null);
  const nos = useRef<(View | null)[]>([]);
  const numero = sinal && sinal.numero > 0 ? sinal.numero : 0;
  const novidades = numero > 0 ? `${inteiroComMilhar(numero)} ${sinal?.descricao}` : null;
  const dica = useDicaNoMenu(novidades ? `${nome} · ${novidades}` : nome, soIcone && !aberto, botaoRef);
  const alvo = useAlvoDoPasseio('menu:conta');
  const ref = useCallback((n: View | null) => {
    botaoRef.current = n;
    alvo(n);
  }, [alvo]);
  const casa = (base: string) => caminho === base || caminho.startsWith(`${base}/`);
  const itensDaConta = itensDoMenuDoUsuario(pode, administrador);
  const linhas: LinhaDoMenu[] = [
    ...atalhos.map((a) => ({
      id: a.caminho,
      rotulo: a.rotulo,
      href: a.href,
      Icone: a.Icone,
      atual: itemAtivo(a, caminho, true),
      contagem: a.contagem && a.contagem.numero > 0 ? a.contagem : undefined,
      divisor: false,
    })),
    ...itensDaConta.map((item, i) => ({
      id: item.id,
      rotulo: item.rotulo,
      href: item.href as Href | null,
      Icone: ICONES_DO_MENU[item.id],
      atual: item.href !== null && casa(item.href),
      divisor: item.href === null || (i === 0 && atalhos.length > 0),
    })),
  ];
  const realce = naConta(caminho) || linhas.some((l) => l.atual);
  // Começa por "Conta", o rótulo visível no trilho (WCAG 2.5.3), e contém o nome, o visível no menu aberto.
  const nomeAcessivel = novidades ? `Conta de ${nome}, ${novidades}` : `Conta de ${nome}`;

  // A posição do botão vem do layout da página: mede ao abrir e quando a janela muda de altura.
  useEffect(() => {
    if (!aberto) return;
    botaoRef.current?.measureInWindow((_x, y, _l, h) => setAlturaMaxima(Math.max(ALVO_TOQUE * 3, (recolhido ? y + h : y - 4) - espaco(1))));
  }, [aberto, recolhido, alturaDaJanela]);
  // Com a lista rolando, a linha escolhida pelas setas entra na vista.
  useEffect(() => {
    if (Platform.OS === 'web' && aberto && ativo >= 0) (nos.current[ativo] as unknown as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }, [aberto, ativo]);

  const { confirmar } = useSaidaGuardada();
  const fechar = () => {
    setAberto(false);
    setAtivo(-1);
  };
  const escolher = (href: Href | null) => {
    fechar();
    // Sair da conta tem a própria pergunta (que já avisa de alteração não salva): passar pela guarda perguntaria duas vezes.
    if (href === null) setSaindo(true);
    else confirmar(() => router.navigate(href));
  };

  useCliqueFora(caixa, aberto, fechar);
  useTeclado(aberto, ({ key, ctrl }) => {
    // Ctrl+K abre a busca: o menu fecha para as setas e o Enter não agirem nos dois.
    if (ctrl && key.toLowerCase() === 'k') {
      fechar();
      return undefined;
    }
    if (key === 'Escape') {
      fechar();
      botaoRef.current?.focus();
      return true;
    }
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      setAtivo((a) => (key === 'ArrowDown' ? (a + 1) % linhas.length : (a <= 0 ? linhas.length : a) - 1));
      return true;
    }
    if (key === 'Enter' && ativo >= 0) {
      escolher(linhas[ativo].href);
      return true;
    }
    return undefined;
  });

  const selo = numero > 0 && !recolhido ? (
    <View aria-hidden style={[estilos.contagem, { borderColor: cores.divisor }]}>
      <Texto numerico style={[estilos.textoContagem, { color: cores.texto }]}>{inteiroComMilhar(numero)}</Texto>
    </View>
  ) : null;

  const linhaDoMenu = (linha: LinhaDoMenu, i: number) => {
    const perigo = linha.href === null;
    const { href, contagem } = linha;
    return (
      <View
        key={linha.id}
        ref={(n) => {
          nos.current[i] = n;
        }}>
        {linha.divisor ? <View style={[estilos.separador, { backgroundColor: cores.divisor }]} /> : null}
        <Pressable
          accessibilityRole="menuitem"
          {...(contagem ? { accessibilityLabel: `${linha.rotulo}, ${inteiroComMilhar(contagem.numero)} ${contagem.descricao}` } : null)}
          aria-current={linha.atual ? 'page' : undefined}
          {...(href !== null ? propsDeLink(href, () => escolher(href)) : { onPress: () => escolher(null) })}
          onPress={(evento) => {
            // Ctrl/Cmd+clique abre outra guia e o menu ficava aberto por cima da tela.
            if (href !== null && deixarParaONavegador(evento as unknown as CliqueDoNavegador)) {
              fechar();
              return;
            }
            if (href !== null) propsDeLink(href, () => escolher(href)).onPress(evento);
            else escolher(null);
          }}
          onHoverIn={() => setAtivo(i)}
          style={(estado) => [
            estilos.item,
            linha.atual && { backgroundColor: cores.superficie2 },
            (i === ativo || sobre(estado)) && { backgroundColor: cores.sobre },
          ]}>
          {linha.atual ? <View aria-hidden style={[estilos.indicador, { backgroundColor: marcaPeca }]} /> : null}
          <linha.Icone size={18} color={perigo ? cores.perigo : linha.atual ? cores.texto : cores.textoSuave} strokeWidth={2} />
          <Texto style={[estilos.rotulo, perigo && { color: cores.perigo }]}>{linha.rotulo}</Texto>
          {contagem ? (
            <View aria-hidden style={[estilos.contagem, { borderColor: cores.divisor }]}>
              <Texto numerico style={[estilos.textoContagem, { color: cores.texto }]}>{inteiroComMilhar(contagem.numero)}</Texto>
            </View>
          ) : null}
        </Pressable>
      </View>
    );
  };

  return (
    <View ref={caixa} style={estilos.caixa}>
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={nomeAcessivel}
        accessibilityState={{ expanded: aberto }}
        // Botão de menu (APG): a web só recebe o estado pelos atributos ARIA, como no recolher da barra.
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-current={realce ? true : undefined}
        onPress={() => {
          esconderDica?.();
          if (aberto) fechar();
          else setAberto(true);
        }}
        {...dica}
        style={(estado) => [
          estilos.cartao,
          recolhido && (trilho ? estilos.cartaoTrilho : estilos.cartaoIcone),
          realce && { backgroundColor: cores.superficie2 },
          (aberto || sobre(estado)) && { backgroundColor: cores.sobre },
        ]}>
        {realce ? <View aria-hidden style={[estilos.indicador, { backgroundColor: marcaPeca }]} /> : null}
        <View aria-hidden style={[estilos.avatar, { backgroundColor: cores.superficie3, borderColor: cores.divisor }]}>
          <Texto style={[estilos.iniciais, { color: cores.texto }]}>{iniciais(usuario?.nome)}</Texto>
          {/* Recolhido e trilho não têm lugar para o número: o ponto avisa, como nos itens do menu. */}
          {numero > 0 && recolhido ? <View style={[estilos.ponto, { backgroundColor: cores.atencao, borderColor: cores.fundo }]} /> : null}
        </View>
        {soIcone ? null : trilho ? (
          <Texto numberOfLines={1} style={[estilos.rotuloTrilho, { color: realce ? cores.texto : cores.textoSuave }]}>Conta</Texto>
        ) : (
          <>
            <View style={estilos.textos}>
              <Texto numberOfLines={1} style={estilos.nome}>{nome}</Texto>
              <Texto variante="pequeno" numberOfLines={1}>{perfilEquipe?.nome ?? '—'}</Texto>
            </View>
            {selo}
            <ChevronUp size={16} color={cores.textoSuave} strokeWidth={2} />
          </>
        )}
      </Pressable>
      {aberto ? (
        <View style={[estilos.menu, recolhido ? estilos.menuAoLado : estilos.menuAcima, alturaMaxima !== null && { maxHeight: alturaMaxima }, { backgroundColor: cores.superficie, borderColor: cores.borda }]}>
          <View style={[estilos.cabeca, { borderBottomColor: cores.divisor }]}>
            <Texto numberOfLines={2} style={estilos.nome}>{nome}</Texto>
            <Texto variante="pequeno" numberOfLines={1}>{perfilEquipe?.nome ?? '—'}</Texto>
          </View>
          <View accessibilityRole="menu" accessibilityLabel="Conta" style={estilos.lista}>
            <ScrollView style={estilos.rolagem}>{linhas.slice(0, -1).map(linhaDoMenu)}</ScrollView>
            {linhaDoMenu(linhas[linhas.length - 1], linhas.length - 1)}
          </View>
        </View>
      ) : null}
      <ConfirmarSaida visivel={saindo} aoFechar={() => setSaindo(false)} />
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { position: 'relative', zIndex: 40 },
  cartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    minHeight: ALVO_TOQUE,
    paddingHorizontal: espaco(1),
    paddingVertical: 4,
    borderRadius: RAIO_CONTROLE,
  },
  cartaoIcone: { justifyContent: 'center', paddingHorizontal: 0 },
  cartaoTrilho: { flexDirection: 'column', justifyContent: 'center', gap: 2, paddingHorizontal: 0 },
  avatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  iniciais: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 16 },
  // Ponto do recolhido e do trilho, no canto do avatar: o mesmo do ícone dos itens do menu (`ui/Navegacao`).
  ponto: { position: 'absolute', right: -3, top: -3, width: 9, height: 9, borderRadius: 5, borderWidth: 1 },
  textos: { flex: 1, minWidth: 0 },
  nome: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 18 },
  rotuloTrilho: { alignSelf: 'stretch', textAlign: 'center', fontSize: 12, lineHeight: 16, fontFamily: fontes.medio },
  // Contagem: a pílula neutra dos itens do menu aberto (`ui/Navegacao`), texto principal com contorno `divisor`.
  contagem: { marginLeft: 'auto', minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  textoContagem: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 16 },
  // Barrinha da tela aberta (3 × 16, `marcaPeca`), como a do item ativo do menu lateral.
  indicador: { position: 'absolute', left: 0, top: '50%', marginTop: -8, width: 3, height: 16, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  menu: {
    position: 'absolute',
    borderWidth: 1,
    borderRadius: RAIO,
    paddingBottom: espaco(0.5),
  },
  // Menu aberto: acima do botão, na largura do rodapé (o botão está no pé da janela).
  menuAcima: { bottom: '100%', marginBottom: 4, left: 0, right: 0 },
  // Minimizado e trilho: para o lado, sobre o conteúdo, com o pé alinhado ao do botão.
  menuAoLado: { left: '100%', marginLeft: espaco(1), bottom: 0, width: 240 },
  lista: { flexShrink: 1, minHeight: 0 },
  rolagem: { flexShrink: 1, flexGrow: 0 },
  cabeca: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(1), borderBottomWidth: 1, marginBottom: espaco(0.5) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5) },
  rotulo: { fontFamily: fontes.semi, fontSize: 14 },
  separador: { height: 1, marginVertical: espaco(0.5) },
});
