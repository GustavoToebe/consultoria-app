import { Cake, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type PointerEvent } from 'react-native';

import type { LayoutDeEnvio } from '../../api/layouts';
import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { COR_DOS_ANIVERSARIOS, fundoDoBloco } from '../../dominio/agendaItem';
import { limiteDoCartaoDeAniversarios, linkDeParabensNoWhatsApp, MOTIVO_SEM_TELEFONE_PARA_PARABENS, quandoDoAniversario } from '../../dominio/aniversariosDoInicio';
import type { Aniversariante } from '../../dominio/aniversariosDosAlunos';
import { descricaoDaJanela, fraseSemAniversarios, restantes } from '../../dominio/aniversariosDosAlunos';
import { primeiroNome } from '../../dominio/inscricoes';
import type { TamanhoDoBloco } from '../../dominio/painelBlocos';
import { montarLinkWaMe, renderizarTags } from '../../dominio/tagsDeLayout';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { Selo } from '../../ui/Selo';
import { propsDeLink } from '../../ui/propsDeLink';
import { Texto } from '../../ui/Texto';
import { useAviso } from '../../ui/Aviso';
import { useCorDaAgenda } from '../agenda/itemDaAgenda';
import { useLayoutsAtivos } from '../layouts/useLayoutsAtivos';

export type ItemDoAniversario = Aniversariante<{ alunoId: string; nome: string; dia: number; mes: number; telefone?: string | null }>;

/**
 * Corpo do bloco "Aniversários" do Início (o título, o tamanho e as opções ficam na faixa do bloco, fora daqui): cada linha
 * com as iniciais, o nome e, embaixo, "Hoje" (selo com o bolo, na cor dos Aniversários da Agenda), "Amanhã · seg 07/12" ou
 * "Em 2 dias · ter 08/12", na ordem de `aniversariantesDosProximosDias`. Pequeno mostra até 3, Médio 5 e Grande 10; o "Ver
 * todos (N)" abre a lista inteira numa `Folha`, com a mesma linha. Tocar na linha abre a ficha; o "Dar parabéns", à direita
 * antes da seta, abre só o WhatsApp com a mensagem pronta (sem telefone, desabilitado com o motivo). Nunca a idade nem o ano (D1 de
 * `docs/planos/aniversarios.md`). Sem ninguém na janela, uma linha diz isso. A altura é a do conteúdo (`BlocoDoPainel`).
 */
export function BlocoAniversarios({ aniversariantes, tamanho, dias, aoAbrirFicha, hoje = hojeEmBrasilia(), consultoriaNome }: {
  aniversariantes: readonly ItemDoAniversario[];
  tamanho: TamanhoDoBloco;
  dias: number;
  aoAbrirFicha: (alunoId: string) => void;
  /** "aaaa-mm-dd" de Brasília; padrão, o de agora. */
  hoje?: string;
  consultoriaNome?: string | null;
}) {
  const [folhaAberta, setFolhaAberta] = useState(false);
  const { padrao: layoutPadrao, carregando = false } = useLayoutsAtivos('ANIVERSARIO', 'WHATSAPP', aniversariantes.length > 0);
  if (!aniversariantes.length) return <Texto variante="suave">{fraseSemAniversarios(dias)}</Texto>;
  const limite = limiteDoCartaoDeAniversarios(tamanho);
  const total = aniversariantes.length;
  return (
    <View style={estilos.corpo}>
      <ListaDeAniversarios itens={aniversariantes.slice(0, limite)} hoje={hoje} aoAbrir={aoAbrirFicha} layoutPadrao={layoutPadrao} carregando={carregando} consultoriaNome={consultoriaNome} />
      {restantes(total, limite) ? (
        <Botao tipo="fantasma" rotulo={`Ver todos (${total})`} rotuloAcessivel={`Ver todos os ${total} aniversários`}
          aoTocar={() => setFolhaAberta(true)} style={estilos.verTodos} />
      ) : null}
      <Folha visivel={folhaAberta} titulo="Aniversários" aoFechar={() => setFolhaAberta(false)}>
        <View style={estilos.corpo}>
          <Texto variante="suave" numerico>{`${total} aniversários · ${descricaoDaJanela(dias)}`}</Texto>
          <ListaDeAniversarios itens={aniversariantes} hoje={hoje} aoAbrir={(id) => { setFolhaAberta(false); aoAbrirFicha(id); }} layoutPadrao={layoutPadrao} carregando={carregando} consultoriaNome={consultoriaNome} />
        </View>
      </Folha>
    </View>
  );
}

/**
 * Abaixo desta largura da lista (o cartão e a folha no celular), o "Dar parabéns" vira só o símbolo do WhatsApp: com o
 * rótulo, o nome e o "quando" ficariam cortados no meio.
 */
const LARGURA_PARA_O_ROTULO = 420;

const MOTIVO_CARREGANDO_A_MENSAGEM = 'Carregando a mensagem…';

function ListaDeAniversarios({ itens, hoje, aoAbrir, layoutPadrao, carregando, consultoriaNome }: {
  itens: readonly ItemDoAniversario[];
  hoje: string;
  aoAbrir: (alunoId: string) => void;
  layoutPadrao: LayoutDeEnvio | null;
  carregando: boolean;
  consultoriaNome?: string | null;
}) {
  const janela = useWindowDimensions().width;
  // Até medir a lista, a janela decide (sem piscar o botão largo no celular); depois, a largura da própria lista.
  const [largura, setLargura] = useState<number | null>(null);
  const compacto = (largura ?? janela) < LARGURA_PARA_O_ROTULO;
  return (
    <View role="list" onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {itens.map((a, i) => (
        <LinhaDoAniversario key={a.alunoId} a={a} primeira={!i} hoje={hoje} aoAbrir={aoAbrir} compacto={compacto}
          layoutPadrao={layoutPadrao} carregando={carregando} consultoriaNome={consultoriaNome} />
      ))}
    </View>
  );
}

/** Largura da seta e o recuo da linha: o botão fica por cima do link, logo antes da seta. */
const SETA = 16;
const RECUO = espaco(0.5);
const ENTRE = espaco(1.25);

/**
 * Uma linha só, como as do `LinhaDaLista` com `aoLado`: o link da ficha ocupa a linha inteira (iniciais, nome, "quando",
 * um lugar vazio e a seta na borda) e o "Dar parabéns" é irmão do `<a>`, por cima do lugar vazio, nunca dentro dele
 * (botão dentro de link quebra o leitor de tela e o Ctrl+clique). O lugar tem a medida do botão (com o motivo, quando
 * desabilitado), então o botão fica centrado na altura da linha. O realce mora no contêiner: o mouse em cima de qualquer
 * parte (o botão também) ou o link apertado acendem a linha inteira, com o mesmo raio.
 */
function LinhaDoAniversario({ a, primeira, hoje, aoAbrir, compacto, layoutPadrao, carregando, consultoriaNome }: {
  a: ItemDoAniversario;
  primeira: boolean;
  hoje: string;
  aoAbrir: (alunoId: string) => void;
  compacto: boolean;
  layoutPadrao: LayoutDeEnvio | null;
  /** O layout ainda não chegou: sem link (a mensagem fixa só vale quando a consultoria não tem layout). */
  carregando: boolean;
  consultoriaNome?: string | null;
}) {
  const { cores } = useTema();
  const faixa = useCorDaAgenda()(COR_DOS_ANIVERSARIOS);
  const { avisar } = useAviso();
  const [mouse, setMouse] = useState(false);
  const [apertado, setApertado] = useState(false);
  const [medida, setMedida] = useState({ width: 0, height: 0 });
  const quando = quandoDoAniversario(a.diasAte, hoje);
  const diaMes = `${String(a.dia).padStart(2, '0')}/${String(a.mes).padStart(2, '0')}`;
  const link = carregando ? null : layoutPadrao
    ? montarLinkWaMe(
        a.telefone,
        renderizarTags(layoutPadrao.conteudo, {
          '#PESSOA.PRIMEIRO_NOME#': primeiroNome(a.nome),
          '#PESSOA.NOME#': a.nome,
          '#CONSULTORIA.NOME#': consultoriaNome ?? '',
          '#ANIVERSARIO.DIA_MES#': diaMes,
        }),
      )
    : linkDeParabensNoWhatsApp(a.nome, a.telefone);
  const medir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setMedida((l) => (l.width === width && l.height === height ? l : { width, height }));
  };
  const motivo = carregando ? MOTIVO_CARREGANDO_A_MENSAGEM : MOTIVO_SEM_TELEFONE_PARA_PARABENS;
  const rotulo = `Dar parabéns a ${a.nome} pelo WhatsApp`;
  const parabens = () => { if (link) Linking.openURL(link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo')); };
  // Só o símbolo: o alvo de 44 já tem a medida; com o rótulo, a medida é a do botão (e do motivo embaixo, sem telefone).
  const lugar = compacto ? estilos.lugarDoIcone : medida;
  return (
    <View role="listitem" style={primeira ? null : [estilos.divisoria, { borderColor: cores.divisor }]}>
      <View
        // Só o mouse: com o dedo, tocar no botão acenderia a linha como se fossem um alvo só.
        onPointerEnter={(e: PointerEvent) => { if (e.nativeEvent.pointerType === 'mouse') setMouse(true); }}
        onPointerLeave={() => setMouse(false)}
        style={[estilos.linha, { backgroundColor: mouse || apertado ? cores.sobre : 'transparent' }]}>
        {/* Link de verdade na web (nova guia, botão do meio), como as linhas das Folhas do Início. */}
        <Pressable accessibilityRole="link" accessibilityLabel={`${a.nome}, ${quando.falado}`} accessibilityHint="Abre a ficha do aluno"
          {...propsDeLink(`/treinador/alunos/${a.alunoId}`, () => aoAbrir(a.alunoId))}
          onPressIn={() => setApertado(true)} onPressOut={() => setApertado(false)}
          style={estilos.link}>
          <IniciaisDePerfil nome={a.nome} tamanho={36} />
          <View style={estilos.textos}>
            <Texto variante="bloco" numberOfLines={1}>{a.nome}</Texto>
            {/* Hoje: o selo dos Aniversários da Agenda (bolo na cor da categoria, texto na cor do texto). */}
            {quando.ehHoje ? (
              <View style={estilos.selo}>
                <Selo texto={quando.texto} Icone={Cake} corDoIcone={faixa} categoria={{ cor: cores.texto, fundo: fundoDoBloco(faixa, cores.superficie, true) }} />
              </View>
            ) : <Texto variante="suave" numberOfLines={1}>{quando.texto}</Texto>}
            {/* Só o símbolo não tem lugar para o motivo embaixo: ele vem sob o "quando", uma vez, na mesma linha. */}
            {compacto && !link ? <Texto variante="pequeno">{motivo}</Texto> : null}
          </View>
          <View style={lugar} />
          <ChevronRight size={SETA} color={cores.textoSuave} aria-hidden />
        </Pressable>
        <View style={estilos.aoLado}>
          {compacto ? (
            <IconeBotao Icone={iconeWhatsApp(!!link)} rotulo={rotulo} moldura desabilitado={!link} motivo={motivo} aoTocar={parabens} />
          ) : (
            <View onLayout={medir} style={estilos.medida}>
              {/* Na ponta: sem telefone, o botão fica na mesma borda dos outros e o motivo, à direita sob ele. */}
              <LinhaDeAcoes alinhar="fim">
                <Botao tipo="secundario" tamanho="pequeno" rotulo="Dar parabéns" rotuloAcessivel={rotulo}
                  Icone={iconeWhatsApp(!!link)} desabilitado={!link} motivo={motivo} aoTocar={parabens} />
              </LinhaDeAcoes>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
  divisoria: { borderTopWidth: 1 },
  linha: { borderRadius: 8 },
  link: { flexDirection: 'row', alignItems: 'center', gap: ENTRE, minHeight: ALVO_TOQUE, paddingVertical: espaco(1), paddingHorizontal: RECUO, borderRadius: 8 },
  // Por cima do lugar vazio do link, centrado na altura da linha; fora do botão, o toque passa para o link.
  aoLado: { position: 'absolute', top: 0, bottom: 0, right: RECUO + SETA + ENTRE, justifyContent: 'center', pointerEvents: 'box-none' },
  medida: { pointerEvents: 'box-none' },
  lugarDoIcone: { width: ALVO_TOQUE, height: ALVO_TOQUE },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  selo: { alignSelf: 'flex-start' },
  // O texto do botão fantasma (recuo de 16) alinhado às iniciais (recuo de 4 da linha).
  verTodos: { alignSelf: 'flex-start', marginLeft: espaco(0.5) - espaco(2) },
});
