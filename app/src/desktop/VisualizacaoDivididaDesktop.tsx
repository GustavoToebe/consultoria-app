import {
  ArrowLeftRight,
  Columns2,
  ExternalLink,
  Maximize2,
  Minimize2,
  Rows2,
  X,
} from 'lucide-react-native';
import { createElement, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import {
  rotuloEIconeDaRota,
  type AbaDesktop,
  type EstadoDivisaoDesktop,
} from './gerenciadorDeAbas';
import { PaineisRedimensionaveis } from './PaineisRedimensionaveis';

export interface VisualizacaoDivididaDesktopProps {
  divisao: EstadoDivisaoDesktop;
  abas: readonly AbaDesktop[];
  principal: ReactNode;
  papel?: 'treinador' | 'aluno';
  aoSelecionarRotaSecundaria: (rota: string) => void;
  aoAlternarOrientacao: () => void;
  aoTrocarLados: () => void;
  aoAlternarMaximizado: (alvo: 'nenhum' | 'principal' | 'secundario') => void;
  aoDestacarSecundario: (rota: string) => void;
  aoFecharDivisao: () => void;
}

const ROTAS_RAPIDAS_TREINADOR = [
  { rota: '/treinador', rotulo: 'Início' },
  { rota: '/treinador/alunos', rotulo: 'Alunos' },
  { rota: '/treinador/agenda', rotulo: 'Agenda' },
  { rota: '/treinador/biblioteca', rotulo: 'Biblioteca' },
  { rota: '/treinador/planejamento', rotulo: 'Planejamento' },
  { rota: '/treinador/financeiro', rotulo: 'Financeiro' },
  { rota: '/treinador/comunidade', rotulo: 'Comunidade' },
];

const ROTAS_RAPIDAS_ALUNO = [
  { rota: '/aluno', rotulo: 'Início' },
  { rota: '/aluno/treino', rotulo: 'Treino' },
  { rota: '/aluno/dieta', rotulo: 'Dieta' },
  { rota: '/aluno/comunidade', rotulo: 'Comunidade' },
  { rota: '/aluno/historico', rotulo: 'Histórico' },
  { rota: '/aluno/conta', rotulo: 'Conta' },
];

function montarUrlPainelSecundario(rota: string): string {
  const limpa = rota.startsWith('/') ? rota : `/${rota}`;
  const origem =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : '';
  return `${origem}/index.html?ovt_painel=1&ovt_rota=${encodeURIComponent(limpa)}`;
}

/**
 * Renderiza o conteúdo principal + painel secundário dividido horizontalmente ou verticalmente.
 * O painel secundário carrega a rota da própria origem com `?ovt_painel=1` para não duplicar a barra superior.
 */
export function VisualizacaoDivididaDesktop({
  divisao,
  abas,
  principal,
  papel = 'treinador',
  aoSelecionarRotaSecundaria,
  aoAlternarOrientacao,
  aoTrocarLados,
  aoAlternarMaximizado,
  aoDestacarSecundario,
  aoFecharDivisao,
}: VisualizacaoDivididaDesktopProps) {
  const { cores } = useTema();
  const [seletorAberto, setSeletorAberto] = useState(false);
  const [proporcaoVertical, setProporcaoVertical] = useState(0.5);
  const containerVerticalRef = useRef<View>(null);
  const limparArrasteRef = useRef<(() => void) | null>(null);

  useEffect(() => () => limparArrasteRef.current?.(), []);

  const iniciarArrasteVertical = useCallback(
    (e: { clientY?: number; preventDefault?: () => void }) => {
      if (Platform.OS !== 'web' || typeof window === 'undefined') return;
      e.preventDefault?.();
      limparArrasteRef.current?.();
      const el = containerVerticalRef.current as unknown as HTMLElement | null;
      const rect = typeof el?.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
      const alturaTotal = rect?.height ?? window.innerHeight;
      const inicioY = e.clientY ?? 0;
      const proporcaoInicial = proporcaoVertical;

      const aoMover = (ev: PointerEvent) => {
        if (alturaTotal <= 0) return;
        const delta = (ev.clientY - inicioY) / alturaTotal;
        setProporcaoVertical(Math.max(0.25, Math.min(0.75, proporcaoInicial + delta)));
      };

      const aoSoltar = () => {
        window.removeEventListener('pointermove', aoMover);
        window.removeEventListener('pointerup', aoSoltar);
        window.removeEventListener('pointercancel', aoSoltar);
        limparArrasteRef.current = null;
      };

      limparArrasteRef.current = aoSoltar;
      window.addEventListener('pointermove', aoMover);
      window.addEventListener('pointerup', aoSoltar);
      window.addEventListener('pointercancel', aoSoltar);
    },
    [proporcaoVertical],
  );

  const rotasRapidas = papel === 'aluno' ? ROTAS_RAPIDAS_ALUNO : ROTAS_RAPIDAS_TREINADOR;

  if (!divisao.ativa || !divisao.rotaSecundaria) {
    return <View style={estilos.cheio}>{principal}</View>;
  }

  const rotaSecundaria = divisao.rotaSecundaria;
  const tituloSecundario = divisao.tituloSecundario || rotuloEIconeDaRota(rotaSecundaria).titulo;
  const urlIframe = montarUrlPainelSecundario(rotaSecundaria);
  const secundarioMaximizado = divisao.maximizado === 'secundario';

  const painelSecundario = (
    <View
      testID="painel-secundario-split"
      style={[
        estilos.painelSecundario,
        { backgroundColor: cores.fundo, borderColor: cores.divisor },
      ]}
    >
      <View
        style={[
          estilos.cabecalhoPainel,
          { backgroundColor: cores.superficie, borderBottomColor: cores.divisor },
        ]}
      >
        <Pressable
          testID="split-seletor-rota"
          accessibilityRole="button"
          accessibilityLabel={`Trocar rota do painel secundário: ${tituloSecundario}`}
          onPress={() => setSeletorAberto((v) => !v)}
          style={(estado) => [
            estilos.botaoTitulo,
            sobre(estado) && { backgroundColor: cores.sobre },
          ]}
        >
          <Texto variante="pequeno" numberOfLines={1} style={estilos.tituloPainel}>
            {tituloSecundario} ▾
          </Texto>
        </Pressable>

        <View style={estilos.acoesCabecalho}>
          <Pressable
            testID="split-alternar-orientacao"
            accessibilityRole="button"
            accessibilityLabel={
              divisao.orientacao === 'horizontal'
                ? 'Dividir verticalmente (topo e base)'
                : 'Dividir horizontalmente (lado a lado)'
            }
            onPress={aoAlternarOrientacao}
            style={(estado) => [estilos.botaoIcone, sobre(estado) && { backgroundColor: cores.sobre }]}
          >
            {divisao.orientacao === 'horizontal' ? (
              <Rows2 size={14} color={cores.textoSuave} strokeWidth={1.8} />
            ) : (
              <Columns2 size={14} color={cores.textoSuave} strokeWidth={1.8} />
            )}
          </Pressable>

          <Pressable
            testID="split-trocar-lados"
            accessibilityRole="button"
            accessibilityLabel="Trocar lados dos painéis"
            onPress={aoTrocarLados}
            style={(estado) => [estilos.botaoIcone, sobre(estado) && { backgroundColor: cores.sobre }]}
          >
            <ArrowLeftRight size={14} color={cores.textoSuave} strokeWidth={1.8} />
          </Pressable>

          <Pressable
            testID="split-maximizar"
            accessibilityRole="button"
            accessibilityLabel={secundarioMaximizado ? 'Restaurar visualização dividida' : 'Maximizar painel secundário'}
            onPress={() => aoAlternarMaximizado(secundarioMaximizado ? 'nenhum' : 'secundario')}
            style={(estado) => [estilos.botaoIcone, sobre(estado) && { backgroundColor: cores.sobre }]}
          >
            {secundarioMaximizado ? (
              <Minimize2 size={14} color={cores.textoSuave} strokeWidth={1.8} />
            ) : (
              <Maximize2 size={14} color={cores.textoSuave} strokeWidth={1.8} />
            )}
          </Pressable>

          <Pressable
            testID="split-destacar"
            accessibilityRole="button"
            accessibilityLabel="Abrir painel secundário em nova janela"
            onPress={() => aoDestacarSecundario(rotaSecundaria)}
            style={(estado) => [estilos.botaoIcone, sobre(estado) && { backgroundColor: cores.sobre }]}
          >
            <ExternalLink size={14} color={cores.textoSuave} strokeWidth={1.8} />
          </Pressable>

          <Pressable
            testID="split-fechar"
            accessibilityRole="button"
            accessibilityLabel="Fechar visualização dividida"
            onPress={aoFecharDivisao}
            style={(estado) => [estilos.botaoIcone, sobre(estado) && { backgroundColor: cores.sobre }]}
          >
            <X size={14} color={cores.textoSuave} strokeWidth={1.8} />
          </Pressable>
        </View>
      </View>

      {seletorAberto ? (
        <View
          testID="split-menu-rotas"
          style={[
            estilos.menuSeletor,
            { backgroundColor: cores.superficie, borderColor: cores.borda },
          ]}
        >
          {abas.length > 0 ? (
            <>
              <Texto variante="pequeno" cor="suave" style={estilos.rotuloGrupoMenu}>
                Abas abertas
              </Texto>
              {abas.map((aba) => (
                <Pressable
                  key={aba.id}
                  accessibilityRole="menuitem"
                  onPress={() => {
                    setSeletorAberto(false);
                    aoSelecionarRotaSecundaria(aba.rota);
                  }}
                  style={(estado) => [
                    estilos.itemMenu,
                    sobre(estado) && { backgroundColor: cores.sobre },
                  ]}
                >
                  <Texto variante="pequeno" numberOfLines={1}>
                    {aba.titulo}
                  </Texto>
                </Pressable>
              ))}
            </>
          ) : null}
          <Texto variante="pequeno" cor="suave" style={estilos.rotuloGrupoMenu}>
            Telas rápidas
          </Texto>
          {rotasRapidas.map((item) => (
            <Pressable
              key={item.rota}
              accessibilityRole="menuitem"
              onPress={() => {
                setSeletorAberto(false);
                aoSelecionarRotaSecundaria(item.rota);
              }}
              style={(estado) => [
                estilos.itemMenu,
                sobre(estado) && { backgroundColor: cores.sobre },
              ]}
            >
              <Texto variante="pequeno" numberOfLines={1}>
                {item.rotulo}
              </Texto>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={estilos.corpoIframe}>
        {Platform.OS === 'web'
          ? createElement('iframe', {
              src: urlIframe,
              title: `Painel secundário: ${tituloSecundario}`,
              style: {
                width: '100%',
                height: '100%',
                border: 'none',
                display: 'block',
                backgroundColor: 'transparent',
              },
            })
          : null}
      </View>
    </View>
  );

  if (divisao.maximizado === 'principal') {
    return <View style={estilos.cheio}>{principal}</View>;
  }

  if (divisao.maximizado === 'secundario') {
    return <View style={estilos.cheio}>{painelSecundario}</View>;
  }

  if (divisao.orientacao === 'vertical') {
    return (
      <View
        ref={containerVerticalRef}
        testID="visualizacao-dividida-vertical"
        style={estilos.verticalContainer}
      >
        <View style={{ flex: proporcaoVertical, minHeight: 0 }}>{principal}</View>
        <View
          testID="split-divisor-vertical"
          {...(Platform.OS === 'web'
            ? ({
                role: 'separator',
                'aria-orientation': 'horizontal',
                'aria-label': 'Redimensionar divisão vertical',
                onPointerDown: iniciarArrasteVertical,
                style: [
                  estilos.divisorVertical,
                  { backgroundColor: cores.divisor, cursor: 'row-resize' },
                ],
              } as Record<string, unknown>)
            : { style: [estilos.divisorVertical, { backgroundColor: cores.divisor }] })}
        />
        <View style={{ flex: 1 - proporcaoVertical, minHeight: 0 }}>{painelSecundario}</View>
      </View>
    );
  }

  return (
    <PaineisRedimensionaveis
      testID="visualizacao-dividida-horizontal"
      chavePersistencia="split-view-desktop"
      esquerdo={principal}
      principal={painelSecundario}
      larguraInicialEsquerdo={680}
      larguraMinEsquerdo={360}
      larguraMaxEsquerdo={1200}
      larguraMinPrincipal={320}
      esquerdoRecolhivel={false}
      direitoRecolhivel={false}
      rotuloEsquerdo="Painel principal"
    />
  );
}

const estilos = StyleSheet.create({
  cheio: {
    flex: 1,
    minHeight: 0,
  },
  verticalContainer: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'column',
  },
  divisorVertical: {
    height: 6,
    width: '100%',
    flexShrink: 0,
  },
  painelSecundario: {
    flex: 1,
    minHeight: 0,
    position: 'relative',
  },
  cabecalhoPainel: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: espaco(1),
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: espaco(1),
  },
  botaoTitulo: {
    flexShrink: 1,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tituloPainel: {
    fontFamily: fontes.medio,
    fontSize: 12,
  },
  acoesCabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  botaoIcone: {
    width: 24,
    height: 24,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuSeletor: {
    position: 'absolute',
    top: 34,
    left: 8,
    minWidth: 200,
    maxHeight: 280,
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 4,
    zIndex: 100,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  rotuloGrupoMenu: {
    fontSize: 10,
    fontFamily: fontes.semi,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 2,
  },
  itemMenu: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  corpoIframe: {
    flex: 1,
    minHeight: 0,
  },
});
