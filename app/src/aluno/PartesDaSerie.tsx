import { Check, Medal, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { partesDaDica } from '../dominio/dicaDeCarga';
import { textoDoRecorde, type Recorde } from '../dominio/recordesPessoais';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { MarcadorDoTipo, useCorDaSerie } from '../ui/CamadaDaSerie';
import { useDestaques } from '../ui/NumeroDeDestaque';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { SeloComExplicacao } from './SeloComExplicacao';
import { coresDoMarcarSerie } from './coresDoMarcarSerie';
import type { SeloDaSerie } from './serieDoAluno';
import { TipoDaSerieComExplicacao } from './TipoDaSerieComExplicacao';

/**
 * Peças do cartão da série no aluno (A8 e A9 da reunião de 30/10), comuns à série simples e à série com etapas. A ordem
 * do cartão é sempre: título ("Série 3 · Back off"), Meta em destaque, observação e técnica, Último registro, Hoje (o que o
 * aluno digita) e, embaixo do peso, de onde saiu o peso sugerido.
 */

/**
 * "Série 3 · Back off" (o tipo é o toque da explicação), o selo da técnica e, só na série já registrada, o selo "Feita" ou
 * "Não feita" (série sem registro não tem selo). Com recorde, a medalha e o selo "Recorde" em violeta (indicador de recorde,
 * `cores-de-destaque.md` D6; o "Feita" continua verde).
 * "Feita" só é verde na série que a pessoa acabou de marcar (`agora`); a que já estava feita leva o selo neutro.
 * `compacto` (a linha fechada da sanfona, que é toda um botão): o tipo é só o selo, sem o ⓘ, e a técnica não aparece (botão
 * dentro de botão); `editando` põe o selo "Editando" na cor de ação (a série feita aberta para corrigir).
 */
export function CabecalhoDaSerie({ numero, tipo, tecnica, recordes, registro, agora = false, compacto = false, editando = false }: {
  numero: number;
  tipo: SeloDaSerie | null;
  tecnica: SeloDaSerie | null;
  recordes?: Recorde[] | null;
  /** Só a série registrada tem selo (auditoria 03/11): sem registro, os campos já dizem que está vazia. */
  registro: 'FEITA' | 'NAO_FEITA' | null;
  /** Marcada agora, com a tela aberta (`useMarcadoAgora`). */
  agora?: boolean;
  compacto?: boolean;
  editando?: boolean;
}) {
  const { cores } = useTema();
  const { violeta } = useDestaques();
  const unidade = useUnidadeDeCarga();
  const comRecorde = !!recordes?.length;
  return (
    <View style={estilos.cabeca}>
      <View style={estilos.titulo}>
        {comRecorde ? (
          <View accessible accessibilityRole="text" accessibilityLabel={`Série ${numero}, recorde pessoal: ${recordes!.map((r) => textoDoRecorde(r, unidade)).join('; ')}`}>
            <Medal size={20} color={violeta.cor} />
          </View>
        ) : null}
        <Texto variante="bloco" nivel={3}>{`Série ${numero}`}</Texto>
        {tipo ? (
          <>
            <Texto variante="bloco" accessibilityElementsHidden importantForAccessibility="no">·</Texto>
            {compacto ? <SeloDoTipo tipo={tipo} /> : <TipoDaSerieComExplicacao nome={tipo.nome} explicacao={tipo.explicacao} numero={numero} cor={tipo.cor} marcador={tipo.marcador} />}
          </>
        ) : null}
      </View>
      {tecnica && !compacto ? <SeloComExplicacao nome={tecnica.nome} explicacao={tecnica.explicacao} rotuloAcessivel={`Explicação de ${tecnica.nome}, série ${numero}`} /> : null}
      {/* O Selo se alinha ao topo (alignSelf); a caixa o centraliza na linha do título. */}
      {comRecorde ? <View><Selo texto="Recorde" categoria={{ cor: violeta.cor, fundo: violeta.fundo }} /></View> : null}
      {editando ? <View><Selo texto="Editando" categoria={{ cor: cores.sobreAcao, fundo: cores.acao }} /></View> : null}
      {registro === 'FEITA' && !editando ? <View><Selo texto="Feita" tipo={agora ? 'sucesso' : 'neutro'} Icone={Check} /></View> : null}
      {registro === 'NAO_FEITA' ? <View><Selo texto="Não feita" tipo="neutro" /></View> : null}
    </View>
  );
}

/**
 * O tipo da série só como selo (sem a explicação): a linha fechada da sanfona. No modo "Cor de ação" fica neutro, lido pelo
 * nome. No modo daltônico, o marcador (letra e forma) vem antes do selo.
 */
export function SeloDoTipo({ tipo }: { tipo: SeloDaSerie }) {
  const tom = useCorDaSerie(tipo.cor).categoria;
  const selo = <Selo texto={tipo.nome} categoria={tom ? { cor: tom.cor, fundo: tom.fundo } : undefined} pilula={!tom} />;
  return tipo.marcador ? <View style={estilos.comMarcador}><MarcadorDoTipo marcador={tipo.marcador} tom={tom} />{selo}</View> : <View>{selo}</View>;
}

/** Os três botões da linha de ações do exercício (Vídeo, Como fazer, Descanso) cabem numa linha em 390 px só sem ícone e com 8 px de respiro. */
export const ESTREITO = { paddingHorizontal: 8 };

/** Largura da barra lateral do cartão da série com a cor do tipo (Frente G, D10: barra de 6 px + selo colorido). */
export const LARGURA_DA_BARRA_DO_TIPO = 6;

/**
 * A barra lateral do cartão da série na cor de identificação do tipo (`useTema().identificacao[chave].cor`); sem cor, nada
 * (a borda de sempre). A cor nunca é a única informação: o selo com o nome do tipo continua (D7).
 */
export function barraDoTipo(cor: string | null): { borderLeftWidth: number; borderLeftColor: string } | null {
  return cor ? { borderLeftWidth: LARGURA_DA_BARRA_DO_TIPO, borderLeftColor: cor } : null;
}

/** A meta do treinador em destaque: rótulo "Meta" e o texto maior, na cor do texto, numa faixa própria. */
export function MetaDaSerie({ texto, complemento }: { texto: string; complemento?: string | null }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.meta, { backgroundColor: cores.superficie3, borderLeftColor: cores.bordaCampo }]} accessible accessibilityLabel={`Meta: ${texto}${complemento ? `. ${complemento}` : ''}`}>
      <Texto variante="secao">Meta</Texto>
      <Texto numerico variante="bloco" cor={cores.texto}>{texto}</Texto>
      {complemento ? <Texto numerico variante="pequeno">{complemento}</Texto> : null}
    </View>
  );
}

/**
 * A meta ao lado do campo de carga (D5, 02/11): rótulo "Meta", as repetições grandes ("3 a 6 reps") e, menores, o resto
 * da prescrição e o descanso. Mesmo visual da `MetaDaSerie` (faixa `superficie3` com borda à esquerda), mas compacta, para
 * caber na linha do peso e das repetições.
 */
export function MetaAoLado({ repeticoes, resto, descanso, numero }: { repeticoes: string; resto: string | null; descanso: string | null; numero: number }) {
  const { cores } = useTema();
  const complemento = [resto, descanso].filter(Boolean).join(' · ');
  return (
    <View
      style={[estilos.metaAoLado, { backgroundColor: cores.superficie3, borderLeftColor: cores.bordaCampo }]}
      accessible
      accessibilityLabel={`Meta da série ${numero}: ${repeticoes}${complemento ? `. ${complemento}` : ''}`}>
      <Texto variante="secao">Meta</Texto>
      <Texto numerico style={estilos.repsDaMeta} cor={cores.texto}>{repeticoes}</Texto>
      {complemento ? <Texto numerico variante="pequeno">{complemento}</Texto> : null}
    </View>
  );
}

/**
 * A dica ao lado do campo (D1, 02/11): "Sugestão: 60 kg · Última vez: 60 kg × 7" (ou "Primeira vez: escolha a carga") e,
 * menor, de onde saiu a sugestão. Só texto: a carga nunca vai para o campo sem o aluno escolher. `de` = "o bloco 2 da
 * série 3" na etapa (Frente G, D17: mesma dica, ao lado do campo de peso da etapa).
 */
export function DicaDoCampo({ dica, origem, numero, de }: { dica: string; origem: string | null; numero: number; de?: string }) {
  const { cores } = useTema();
  const { destaque, resto } = partesDaDica(dica);
  return (
    <View style={estilos.dica} accessible accessibilityLabel={`Dica ${de ? `d${de}` : `da série ${numero}`}: ${dica}${origem ? `. ${origem}` : ''}`}>
      <Texto numerico variante="suave">
        {destaque ? <Texto numerico variante="suave" style={estilos.textoDaDica} cor={cores.texto}>{destaque}</Texto> : null}
        {destaque && resto ? ' · ' : null}
        {resto}
      </Texto>
      {origem ? <Texto numerico variante="pequeno">{origem}</Texto> : null}
    </View>
  );
}

/** "Último: 60 kg × 8": a mesma série da última vez ("—" = não casou com nenhuma ou não foi feita: "Sem registro anterior"). */
export function LinhaDoUltimoRegistro({ texto, numero, rotulo = 'Último' }: { texto: string; numero: number; rotulo?: string }) {
  const sem = texto === '—';
  return (
    <View style={estilos.linha} accessible accessibilityLabel={`Série ${numero} da última vez: ${sem ? 'sem registro' : texto}`}>
      <Texto numerico variante="pequeno">{sem ? 'Sem registro anterior' : `${rotulo}: ${texto}`}</Texto>
    </View>
  );
}

/** Rótulo da área do que o aluno faz hoje (peso, repetições e o ✓). */
export function RotuloDeHoje() {
  return <Texto variante="secao" nivel={3} style={estilos.hoje}>Hoje</Texto>;
}

/**
 * Botão da linha da série com a altura e o raio do ✓ (52 px, `RAIO_CONTROLE`; 14/12): "Editar" (lápis e, com espaço, o texto) e
 * o "Salvar" da edição (✓ e, com espaço, o texto; botão e não caixa de marcar: salvar nunca desmarca). `forte` pinta como o ✓
 * pronto (cor de ação). `compacto` = 44 px, o do ✓ da linha fechada.
 */
export function BotaoDaSerie({ rotuloAcessivel, aoTocar, Icone, texto, forte = false, desabilitado = false, compacto = false }: {
  rotuloAcessivel: string;
  aoTocar: () => void;
  Icone: LucideIcon;
  /** O texto visível ao lado do ícone; sem ele, só o ícone (o nome fica no `rotuloAcessivel`). */
  texto?: string;
  forte?: boolean;
  desabilitado?: boolean;
  compacto?: boolean;
}) {
  const { cores } = useTema();
  const c = forte || desabilitado ? coresDoMarcarSerie(cores, desabilitado ? 'INCOMPLETA' : 'PRONTA') : { fundo: cores.campo, borda: cores.bordaCampo, icone: cores.texto };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel}
      accessibilityState={{ disabled: desabilitado }}
      disabled={desabilitado}
      onPress={aoTocar}
      style={({ pressed }) => [estilos.botaoDaSerie, compacto ? estilos.botaoCompacto : null, texto ? estilos.comTexto : null, { backgroundColor: c.fundo, borderColor: c.borda, opacity: pressed && !desabilitado ? 0.85 : 1 }]}>
      <Icone size={texto || compacto ? 20 : 26} color={c.icone} strokeWidth={texto || compacto ? 2 : 3} />
      {texto ? <Texto style={estilos.textoDoBotao} cor={c.icone}>{texto}</Texto> : null}
    </Pressable>
  );
}

/**
 * Repetições com um toque (14/12): um chip por número de `repsRapidas` ("3 reps" e "6 reps"), compacto (32 px, `RAIO_CONTROLE`,
 * com `hitSlop` até o alvo de 44) para caber no rodapé do cartão aberto. O toque só preenche o campo; quem marca é o ✓. O que
 * está no campo acende com a borda de ação (`selecionado`). Na prévia do treinador preenchem como o digitar (só na memória da
 * prévia); o ✓ continua desabilitado.
 */
export function RepsRapidas({ numeros, numero, aoEscolher, selecionado = null }: { numeros: number[]; numero: number; aoEscolher: (n: number) => void; selecionado?: number | null }) {
  const { cores } = useTema();
  return (
    <View style={estilos.rapidas}>
      {numeros.map((n) => {
        const ligado = selecionado === n;
        return (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`Preencher ${n} repetições na série ${numero}`}
            aria-pressed={ligado}
            onPress={() => aoEscolher(n)}
            // O alvo de toque é de 44 px (o desenho tem 32): o hitSlop não vale na web, então o respiro é padding com margem negativa.
            style={({ pressed }) => [estilos.alvoDaRapida, { opacity: pressed ? 0.85 : 1 }]}>
            <View style={[estilos.rapida, { backgroundColor: cores.campo, borderColor: ligado ? cores.acao : cores.bordaCampo, borderWidth: ligado ? 1.5 : 1 }]}>
              <Texto numerico style={estilos.textoDaRapida} cor={cores.texto}>{`${n} reps`}</Texto>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  cabeca: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.5) },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), flexShrink: 1 },
  comMarcador: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  meta: { borderRadius: RAIO, borderLeftWidth: 3, paddingVertical: espaco(1), paddingHorizontal: espaco(1.25), gap: 2 },
  linha: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(0.75), flexWrap: 'wrap' },
  hoje: { marginTop: espaco(0.5) },
  metaAoLado: { borderRadius: RAIO, borderLeftWidth: 3, paddingVertical: espaco(0.75), paddingHorizontal: espaco(1), gap: 2, justifyContent: 'center', minHeight: 52 },
  repsDaMeta: { fontFamily: fontes.semi, fontSize: 20, lineHeight: 26 },
  dica: { gap: 2 },
  textoDaDica: { fontFamily: fontes.semi },
  botaoDaSerie: { minWidth: 52, height: 52, borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  botaoCompacto: { minWidth: 44, height: 44 },
  comTexto: { flexDirection: 'row', gap: espaco(0.75), paddingHorizontal: espaco(1.5) },
  textoDoBotao: { fontFamily: fontes.semi },
  rapidas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  alvoDaRapida: { paddingVertical: 6, marginVertical: -6 },
  rapida: { height: 32, paddingHorizontal: espaco(1.25), borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  textoDaRapida: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
});
