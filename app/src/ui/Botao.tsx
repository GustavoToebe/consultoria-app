import { forwardRef } from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Platform, StyleSheet, View, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from '../components/ui/button';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, coresDoBotaoDeAcao, coresDoBotaoPrincipal, espaco, fontes, misturar, RAIO_CONTROLE } from '../tema/tokens';
import { coresDoBotaoDePerigo } from './botaoDePerigo';
import { coresDoDesabilitado, visualDoInativo } from './desabilitado';
import { useArranjoDasAcoes } from './LinhaDeAcoes';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useMovimentoReduzido } from './useMovimentoReduzido';

type Tipo = 'primario' | 'acaoCheia' | 'acao' | 'secundario' | 'destaque' | 'perigo' | 'fantasma' | 'perigoTexto';

interface Props {
  rotulo: string;
  /** Texto lido pelo leitor de tela quando o rótulo na tela é mais curto que a ação ("Editar" → "Editar treino do aluno"). */
  rotuloAcessivel?: string;
  aoTocar: () => void;
  tipo?: Tipo;
  /** Ícone lucide; pintado com a cor do texto do botão. */
  Icone?: LucideIcon;
  /** Depois do rótulo, com a mesma cor: a seta do botão que abre uma lista ou outra tela. */
  IconeDepois?: LucideIcon;
  desabilitado?: boolean;
  /**
   * Por que o botão está desabilitado ("Preencha o nome", "Escolha um aluno"). Aparece como linha pequena abaixo do
   * botão e vai no `accessibilityHint`; sem isto o botão apagado não explica nada. Só aparece com `desabilitado`.
   */
  motivo?: string;
  carregando?: boolean;
  /** Ocupa a largura toda (entrar, ação única da tela no celular). Sem isto o botão tem o tamanho do texto, menos no rodapé empilhado do celular (`RodapeDeAcoes`), onde já é cheio. */
  cheio?: boolean;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
  /**
   * `pequeno` (24/11): desenho de 32 px dentro do alvo transparente de 44 (como o `IconeBotao compacto`), rótulo de 13 e
   * ícone de 16; para a ação dentro de uma linha de dados (`LinhaDeDado`), que assim fica com a altura das linhas sem
   * botão. Sem isto, o tamanho de sempre (desenho de 44).
   */
  tamanho?: 'pequeno';
  /** Identificador para os testes de tela. */
  testID?: string;
}

/**
 * Ação principal neutra (D7, 17/11: fundo `texto`, rótulo `fundo`; no máximo uma por área; mouse em cima ou apertado =
 * `coresDoBotaoPrincipal().fundoAoPassar`); a marca não pinta botão. Secundária: poço (`superficie2`) com contorno
 * `borda` (`bordaCampo` ao passar o mouse); fantasma só texto, para ação rara ou de baixo risco. `perigo` (26/11) é o
 * destrutivo tonal (`coresDoBotaoDePerigo`): remover, excluir, encerrar, cancelar, desativar, solto na tela, na linha da
 * lista ou na confirmação do painel, com a altura do secundário. `perigoTexto` é o nome antigo e hoje desenha igual (como
 * `destaque` para `acao`). O vermelho só em texto fica para o item de menu ⋯ (`ItemDeLista perigo`, na `FolhaDeAcoes`) e
 * a lixeira de linha densa é `IconeBotao` com nome. `acao` (visual-ponytail, 17/11; `destaque` é o mesmo, nome antigo) é a ação de construção que precisa ser achada sem ser a principal ("Adicionar
 * exercício", "Usar receita de séries", "Modelos prontos", "Adicionar refeição"): fundo `acaoSuave`, rótulo e
 * ícone na cor de ação (índigo por padrão, a pessoa troca em Ajustes) e contorno a 35%; com o mouse em cima o contorno
 * fica cheio. O rótulo quebra em até duas linhas e nunca estoura o cartão; vários botões lado a lado vão numa
 * `LinhaDeAcoes`. Regra (24/11): `acao` é o que CRIA ou MANDA algo novo (adicionar, registrar, enviar, gerar); `secundario` o que só
 * ALTERA ou MANTÉM (editar, trocar uma configuração, copiar); botão repetido por linha de tabela ou cartão de lista fica
 * `secundario`: a cor de ação aparece uma vez por área (`docs/design-e-front.md`, tabela de botões). `acaoCheia` (22/12) é o principal do
 * treino, da mobilidade e do cardio do aluno com o fundo cheio na cor de ação (Começar, Continuar, Finalizar, Ver resumo): um por tela, e só lá;
 * no resto do app o principal continua o `primario` neutro.
 */
export const Botao = forwardRef<View, Props>(function Botao(
  { rotulo, rotuloAcessivel, aoTocar, tipo = 'primario', Icone, IconeDepois, desabilitado, motivo, carregando, cheio, autoFocus, tamanho, style, testID }: Props,
  ref
) {
  const { cores } = useTema();
  // Os dois principais (neutro e na cor de ação) têm o mesmo desenho; só o par de cores muda.
  const principal = tipo === 'primario' ? coresDoBotaoPrincipal(cores) : tipo === 'acaoCheia' ? coresDoBotaoDeAcao(cores) : null;
  const reduzido = useMovimentoReduzido();
  // Na fila de ações do rodapé no celular todo botão é cheio; um `cheio` explícito vale mais.
  const arranjo = useArranjoDasAcoes();
  const largo = cheio ?? arranjo.empilhar;
  const inativo = desabilitado || carregando;
  const semFundo = tipo === 'fantasma';
  const tonal = tipo === 'acao' || tipo === 'destaque';
  const perigo = tipo === 'perigo' || tipo === 'perigoTexto' ? coresDoBotaoDePerigo(cores) : null;
  const cinza = coresDoDesabilitado(cores);
  const visual = visualDoInativo(desabilitado, carregando);
  const fundo = visual.cinza && !semFundo ? cinza.fundo : principal ? principal.fundo : tonal ? cores.acaoSuave : perigo ? perigo.fundo : tipo === 'secundario' ? cores.superficie2 : 'transparent';
  const texto = visual.cinza ? cinza.texto : principal ? principal.texto : tonal ? cores.acao : perigo ? perigo.texto : cores.texto;
  const borda = visual.cinza && !semFundo ? cinza.borda : tipo === 'secundario' ? cores.borda : tonal ? misturar(cores.acaoSuave, cores.acao, 0.35) : perigo ? perigo.borda : fundo;
  const explicacao = desabilitado && !carregando && motivo ? motivo : undefined;
  /** Mouse em cima ou apertado: o principal anda na direção da página, o perigo e a ação ganham o contorno cheio, os outros a superfície elevada. */
  const corAoPassar = (ativo: boolean) => {
    if (!ativo) return { backgroundColor: fundo, borderColor: borda };
    if (principal) return { backgroundColor: principal.fundoAoPassar, borderColor: principal.fundoAoPassar };
    if (perigo) return { backgroundColor: fundo, borderColor: perigo.bordaAoPassar };
    // O fundo não escurece: mais tinta tiraria o rótulo de 4,5:1 nos temas claros (`contrasteDasPecas.test.ts`).
    if (tonal) return { backgroundColor: fundo, borderColor: cores.acao };
    if (tipo === 'secundario') return { backgroundColor: fundo, borderColor: cores.bordaCampo };
    return { backgroundColor: cores.superficie2, borderColor: semFundo ? cores.superficie2 : borda };
  };
  // Ação e motivo são um bloco (P5): numa fila alinhada à direita o botão fica na ponta e o motivo, colado sob ele,
  // alinhado à mesma borda; o motivo mais largo que o botão não o empurra para dentro.
  const aDireita = !!explicacao && !largo && arranjo.alinhar === 'fim';
  const pequeno = tamanho === 'pequeno';
  // O que se vê: cor, apagado e o afundar. No pequeno vai no desenho de dentro; o alvo de 44 fica transparente.
  const visualDoEstado = (estado: PressableStateCallbackType) => [
    !reduzido && Platform.OS === 'web' ? estilos.transicao : null,
    corAoPassar(sobre(estado) && !inativo),
    { opacity: visual.apagado ? 0.5 : 1 },
    // Apertar afunda o botão um pouco (sem movimento com "reduzir movimento").
    estado.pressed && !inativo && !reduzido ? estilos.apertado : null,
  ];
  const conteudo = (
    <View style={estilos.linha}>
      {carregando ? <ActivityIndicator size="small" color={texto} /> : Icone ? <Icone size={pequeno ? 16 : 18} color={texto} strokeWidth={2} /> : null}
      <Texto numberOfLines={2} style={[pequeno ? estilos.rotuloPequeno : estilos.rotulo, { color: texto }]}>{rotulo}</Texto>
      {IconeDepois ? <IconeDepois size={16} color={texto} strokeWidth={2} /> : null}
    </View>
  );
  const botao = (
    <Button
      ref={ref}
      autoFocus={autoFocus}
      variant={principal ? 'default' : perigo || tipo === 'secundario' || tonal ? 'outline' : 'ghost'}
      accessibilityRole="button"
      testID={testID}
      accessibilityLabel={rotuloAcessivel ?? rotulo}
      accessibilityHint={explicacao}
      accessibilityState={{ disabled: !!inativo, busy: !!carregando }}
      disabled={inativo}
      onPress={aoTocar}
      style={(estado) => [
        ...(pequeno ? [estilos.alvoPequeno] : [estilos.botao, ...visualDoEstado(estado)]),
        largo && estilos.cheio,
        aDireita && estilos.naPonta,
        explicacao ? null : style,
      ]}>
      {pequeno ? (estado) => <View style={[estilos.desenhoPequeno, ...visualDoEstado(estado)]}>{conteudo}</View> : conteudo}
    </Button>
  );
  if (!explicacao) return botao;
  return (
    <View style={[estilos.comMotivo, largo && estilos.cheio, aDireita && estilos.comMotivoADireita, style]}>
      {botao}
      <Texto variante="pequeno" style={largo ? estilos.motivoCentro : aDireita ? estilos.motivoADireita : null}>{explicacao}</Texto>
    </View>
  );
});

const estilos = StyleSheet.create({
  botao: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: ALVO_TOQUE,
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(0.75),
    borderRadius: RAIO_CONTROLE,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Pequeno: o alvo (44, transparente, sem borda nem preenchimento) e o desenho de 32 centrado nele.
  alvoPequeno: {
    alignSelf: 'flex-start', maxWidth: '100%', minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: RAIO_CONTROLE,
    backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: 0, paddingVertical: 0,
  },
  desenhoPequeno: {
    minHeight: 32, paddingHorizontal: espaco(1.25), paddingVertical: espaco(0.5) - 1, borderRadius: RAIO_CONTROLE, borderWidth: 1,
    justifyContent: 'center', alignItems: 'center',
  },
  rotuloPequeno: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 18, flexShrink: 1, textAlign: 'center' },
  cheio: { alignSelf: 'stretch' },
  apertado: { transform: [{ translateY: 1 }, { scale: 0.98 }] },
  // Só na web (o RN não anima estilo): 120 ms nas cores e no afundar.
  transicao: { transitionProperty: 'background-color, border-color, transform', transitionDuration: '120ms' } as ViewStyle,
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), maxWidth: '100%' },
  rotulo: { fontFamily: fontes.semi, fontSize: 15, flexShrink: 1, textAlign: 'center' },
  comMotivo: { alignSelf: 'flex-start', maxWidth: '100%', gap: espaco(0.5) },
  motivoCentro: { textAlign: 'center' },
  comMotivoADireita: { alignItems: 'flex-end' },
  naPonta: { alignSelf: 'flex-end' },
  motivoADireita: { textAlign: 'right' },
});
