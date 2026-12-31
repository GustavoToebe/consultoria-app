import { tipografiaDaCarga } from './tipografia';
import { Switch } from '../components/ui/switch';
import { useRef, useState, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { type RegraDeData, erroDaData } from '../dominio/datasValidas';
import { dataDaTela, dataParaTela, mascaraData, numeroDaTela, numeroParaTela } from '../dominio/formatos';
import { escalar } from '../dominio/preferencias';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { type Ancora, BotaoCalendario, Calendario } from './Calendario';
import { Campo } from './Campo';
import { Texto } from './Texto';

/**
 * Data digitada como DD/MM/AAAA ou escolhida no calendário do ícone (nunca o seletor nativo da web). O texto fica
 * com a tela; quem usa converte com `dataDaTela` (ISO, `null` se vazio, `undefined` se inválida).
 */
export function CampoData({
  rotulo,
  valor,
  aoMudar,
  erro,
  rotuloOculto,
  rotuloDiscreto,
  regra,
  nome,
  rotuloAcessivel,
  ref,
  desabilitado,
  acaoExtra,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (texto: string) => void;
  erro?: string | null;
  /** Botão pequeno dentro do campo, antes do calendário ("Usar hoje" da folha de lesão, 15/12); some com `desabilitado`. */
  acaoExtra?: ReactNode;
  /** Para levar o foco ao campo (primeiro erro do formulário); no React 19 o ref chega como prop e vai ao `Campo`. */
  ref?: Ref<TextInput>;
  /**
   * Faixa de datas do campo (`dominio/datasValidas`): fora dela o campo mostra a mensagem junto ao valor. Sem `regra` o
   * campo não confere a faixa (financeiro e ciclo ficam como estão). Quem salva trava com `dataDaTelaNaFaixa`.
   */
  regra?: RegraDeData;
  /** O nome do campo na mensagem da faixa ("Início da pasta"); sem ele, o `rotulo`. */
  nome?: string;
  /** Nome para o leitor de tela quando o rótulo visível se repete na tela ("De" em três períodos); deve começar pelo rótulo (WCAG 2.5.3). */
  rotuloAcessivel?: string;
  /** Sem o rótulo em cima (o ícone ao lado já diz o que é); o leitor de tela continua lendo o `rotulo`. */
  rotuloOculto?: boolean;
  /** Rótulo em peso normal e cor suave, para o campo que está sob um rótulo de grupo (o par De/Até do filtro). */
  rotuloDiscreto?: boolean;
  /** Sem digitar nem calendário (o motivo fica com quem usa, junto do campo). */
  desabilitado?: boolean;
}) {
  const invalida = valor.length === 10 && dataDaTela(valor) === undefined;
  const [ancora, setAncora] = useState<Ancora | null>(null);
  const botao = useRef<View>(null);
  const iso = dataDaTela(valor);
  return (
    <>
    <Campo
      ref={ref}
      numerico
      rotulo={rotulo}
      rotuloAcessivel={rotuloAcessivel}
      rotuloOculto={rotuloOculto}
      rotuloDiscreto={rotuloDiscreto}
      valor={valor}
      aoMudar={(t) => aoMudar(mascaraData(t))}
      placeholder="DD/MM/AAAA"
      keyboardType="number-pad"
      inputMode="numeric"
      maxLength={10}
      editable={!desabilitado}
      erro={erro ?? (regra ? erroDaData(valor, nome ?? rotulo, regra) : null) ?? (invalida ? 'Data inválida.' : null)}
      acao={desabilitado ? undefined : (
        <View style={estilos.acoesDaData}>
          {acaoExtra}
          <View ref={botao} collapsable={false}>
            <BotaoCalendario aoTocar={() => botao.current?.measureInWindow((x, y, w, h) => setAncora({ x, y, w, h }))} />
          </View>
        </View>
      )}
    />
    {ancora ? (
      <Calendario
        ancora={ancora}
        valor={iso ?? null}
        aoFechar={() => setAncora(null)}
        aoEscolher={(escolhida) => {
          setAncora(null);
          aoMudar(dataParaTela(escolhida));
        }}
        aoLimpar={() => {
          setAncora(null);
          aoMudar('');
        }}
      />
    ) : null}
    </>
  );
}

/**
 * Número ligado a um valor do plano. Guarda o texto enquanto a pessoa digita ("8," não vira 8 no meio) e só avisa
 * quem usa quando o texto é um número (ou vazio = `null`). Mudança de fora (receita, regra FS) atualiza o texto.
 */
export function CampoNumerico({
  rotulo,
  valor,
  aoMudar,
  inteiro,
  sufixo,
  ajuda,
  erro,
  mascara,
  aoValidade,
  rotuloAcessivel,
  autoFocus,
  rotuloOculto,
  sufixoNaCaixa,
  erroSemTexto,
  aoDigitar,
  ajudaForaDoCampo,
  altura,
  mono,
  centralizado,
  rotuloDentro,
  aoSair,
  ref,
}: {
  rotulo: string;
  valor: number | null;
  aoMudar: (valor: number | null) => void;
  /** Rótulo dentro da caixa: o mesmo `rotuloDentro` do `Campo`. */
  rotuloDentro?: boolean;
  /** O foco saiu do campo. */
  aoSair?: () => void;
  /** Para levar o foco ao campo (primeiro erro do formulário), como no `CampoData`. */
  ref?: Ref<TextInput>;
  /** Altura fixa da caixa, `mono` e `centralizado`: os mesmos do `Campo`. */
  altura?: number;
  mono?: boolean;
  centralizado?: boolean;
  /** Ajuda escrita fora do campo (id do texto dela): o mesmo `ajudaForaDoCampo` do `Campo`. */
  ajudaForaDoCampo?: { id: string; texto: string };
  /** Avisa a cada digitação, mesmo que o texto ainda não seja número (",", "-"): `aoMudar` só vem com número válido. */
  aoDigitar?: () => void;
  /** Nome para o leitor de tela quando o rótulo visível se repete na tela. */
  rotuloAcessivel?: string;
  inteiro?: boolean;
  sufixo?: string;
  ajuda?: string;
  erro?: string | null;
  /** Ajusta o texto a cada digitação (ex.: `mascaraDeNumero`); sem ela, vale o que foi digitado. */
  mascara?: (texto: string) => string;
  /** `false` quando o texto não é número (decimal num campo inteiro). Vazio conta como válido. */
  aoValidade?: (valido: boolean) => void;
  /** Foco ao aparecer: para o campo que surge depois de um toque (o botão que o abriu some). */
  autoFocus?: boolean;
  /** Sem o rótulo em cima (o que o campo é já está ao lado dele): o nome vem de `rotuloAcessivel`. */
  rotuloOculto?: boolean;
  /** A unidade vai dentro da caixa, depois do número, em vez de entrar no rótulo ("Pausa (s)"). */
  sufixoNaCaixa?: boolean;
  /** O erro marca a caixa e vai ao leitor de tela; o texto fica com quem usa (campo estreito numa linha). */
  erroSemTexto?: boolean;
}) {
  const { texto, lido, mudar } = useNumeroDigitado(valor, aoMudar, inteiro, aoValidade, mascara, aoDigitar);
  return (
    <Campo
      ref={ref}
      numerico
      rotulo={sufixo && !sufixoNaCaixa ? `${rotulo} (${sufixo})` : rotulo}
      rotuloAcessivel={rotuloAcessivel}
      rotuloOculto={rotuloOculto}
      rotuloDentro={rotuloDentro}
      onBlur={aoSair}
      sufixo={sufixoNaCaixa ? sufixo : undefined}
      erroSemTexto={erroSemTexto}
      valor={texto}
      aoMudar={mudar}
      keyboardType={inteiro ? 'number-pad' : 'decimal-pad'}
      inputMode={inteiro ? 'numeric' : 'decimal'}
      ajuda={ajuda}
      ajudaForaDoCampo={ajudaForaDoCampo}
      erro={erro ?? (lido === undefined ? (inteiro ? 'Use só números inteiros.' : 'Número inválido.') : null)}
      autoFocus={autoFocus}
      altura={altura}
      mono={mono}
      centralizado={centralizado}
    />
  );
}

/** Texto do campo numérico: guarda o que foi digitado e só repassa quando é número (ou vazio = `null`). */
function useNumeroDigitado(valor: number | null, aoMudar: (valor: number | null) => void, inteiro?: boolean, aoValidade?: (valido: boolean) => void, mascara?: (texto: string) => string, aoDigitar?: () => void) {
  const [texto, setTexto] = useState(valor === null ? '' : numeroParaTela(valor, 3));
  const [anterior, setAnterior] = useState(valor);
  if (valor !== anterior) {
    // Valor mudou por fora: o campo acompanha (padrão do React para estado derivado de prop).
    setAnterior(valor);
    if (numeroDaTela(texto, inteiro) !== valor) setTexto(valor === null ? '' : numeroParaTela(valor, 3));
  }
  const mudar = (digitado: string) => {
    aoDigitar?.();
    const t = mascara ? mascara(digitado) : digitado;
    setTexto(t);
    const n = numeroDaTela(t, inteiro);
    aoValidade?.(n !== undefined);
    if (n !== undefined) {
      setAnterior(n);
      aoMudar(n);
    }
  };
  return { texto, lido: numeroDaTela(texto, inteiro), mudar };
}

/**
 * Número grande para registrar a série no celular: rótulo em caixa alta, valor em destaque e a unidade dentro da
 * caixa. Mesma regra do `CampoNumerico`: grava exatamente o que foi digitado.
 */
export function CampoNumericoGrande({
  rotulo,
  valor,
  aoMudar,
  inteiro,
  sufixo,
  rotuloAcessivel,
  destaque,
  ajuda,
  rotuloOculto,
  placeholder,
  aoValidade,
  mascara,
  ref,
  sufixoColado,
}: {
  rotulo: string;
  valor: number | null;
  aoMudar: (valor: number | null) => void;
  /** A caixa de texto, para quem precisa levar o foco a ela (o "Outra carga" do painel do ✓). */
  ref?: Ref<TextInput>;
  inteiro?: boolean;
  sufixo?: string;
  /**
   * A unidade logo depois do número ("102,5 kg", "12 placas"), também na sugestão apagada, em vez de presa no canto
   * direito da caixa; tocar em qualquer ponto da caixa abre o teclado. Sem ela, o de sempre.
   */
  sufixoColado?: boolean;
  /** Sem o rótulo em cima (a unidade dentro da caixa já diz o que é; o leitor de tela lê `rotuloAcessivel`). */
  rotuloOculto?: boolean;
  /** Avisa a cada digitação se o texto é número (ou vazio): quem grava trava o ✓ enquanto não for. */
  aoValidade?: (valido: boolean) => void;
  /** Ajusta o texto a cada digitação (a carga em libra, com 1 casa); sem ela, vale o que foi digitado. */
  mascara?: (texto: string) => string;
  placeholder?: string;
  /** Rótulo completo para o leitor de tela ("Peso da série 2"). */
  rotuloAcessivel?: string;
  /** Caixa maior (carga de trabalho do dia). */
  destaque?: boolean;
  /** Linha pequena abaixo da caixa (ex.: "Sugerida pelo plano"). */
  ajuda?: string;
}) {
  const { cores, fatorTexto } = useTema();
  const [foco, setFoco] = useState(false);
  const { texto, lido, mudar } = useNumeroDigitado(valor, aoMudar, inteiro, aoValidade, mascara);
  const corBorda = lido === undefined ? cores.perigo : foco ? cores.anelFoco : cores.bordaCampo;
  const destaqueBorda = foco || lido === undefined ? 1 : 0;
  const interno = useRef<TextInput | null>(null);
  const tamanho = escalar(destaque ? 28 : 22, fatorTexto);
  const caixa = [estilos.caixa, destaque && estilos.caixaDestaque, { backgroundColor: cores.campo, borderColor: corBorda, borderWidth: 1 + destaqueBorda, paddingHorizontal: espaco(1.5) - destaqueBorda }];
  const campo = (
    <TextInput
      ref={(el) => {
        // O toque na caixa (e na unidade) leva o foco ao campo; o ref de quem usa continua recebendo a caixa de texto.
        interno.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      accessibilityLabel={rotuloAcessivel ?? rotulo}
      aria-invalid={lido === undefined}
      value={texto}
      onChangeText={mudar}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      placeholder={placeholder ?? "—"}
      placeholderTextColor={cores.textoSuave}
      keyboardType={inteiro ? 'number-pad' : 'decimal-pad'}
      inputMode={inteiro ? 'numeric' : 'decimal'}
      selectTextOnFocus
      style={[sufixoColado ? estilos.numeroColado : estilos.numero, destaque && estilos.numeroDestaque, semContornoNaWeb, { color: cores.texto, fontSize: tamanho }]}
    />
  );
  const unidade = sufixo ? <Texto variante="suave" style={estilos.sufixo}>{sufixo}</Texto> : null;
  return (
    <View style={estilos.grande}>
      {rotuloOculto ? null : <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>}
      {sufixoColado ? (
        // O número invisível dá a posição da unidade, logo depois do que se lê; a caixa de texto cobre a largura toda por
        // cima e não muda de tamanho ao digitar: no Android, o selectTextOnFocus seleciona tudo no primeiro onLayout com
        // foco, e a caixa que crescia a cada tecla fazia o dígito seguinte apagar o que já estava digitado.
        <Pressable accessible={false} tabIndex={-1} onPress={() => interno.current?.focus()} style={caixa}>
          <View style={estilos.colado}>
            <Text aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden numberOfLines={1}
              style={[estilos.medida, destaque && estilos.numeroDestaque, { fontSize: tamanho }]}>
              {texto || (placeholder ?? '—')}
            </Text>
            {unidade}
            {campo}
          </View>
        </Pressable>
      ) : (
        // 15/12: a unidade no canto direito da caixa; tocar nela também abre o teclado.
        <Pressable accessible={false} tabIndex={-1} onPress={() => interno.current?.focus()} style={caixa}>
          {campo}
          {unidade}
        </Pressable>
      )}
      {lido === undefined ? (
        <Texto variante="pequeno" cor={cores.perigo}>{inteiro ? 'Só números inteiros.' : 'Número inválido.'}</Texto>
      ) : ajuda ? (
        <Texto variante="pequeno">{ajuda}</Texto>
      ) : null}
    </View>
  );
}

/**
 * Na web o anel de foco do navegador ficava dentro da caixa, atravessando o número e a unidade; quem mostra o foco é a
 * borda da caixa (cor `anelFoco`, mais grossa).
 */
const semContornoNaWeb = Platform.OS === 'web' ? { outlineWidth: 0 } : null;

/** Liga/desliga com o texto ao lado (o rótulo inteiro também alterna). */
export function Interruptor({
  rotulo,
  valor,
  aoMudar,
  ajuda,
}: {
  rotulo: string;
  valor: boolean;
  aoMudar: (valor: boolean) => void;
  ajuda?: string;
}) {
  const { cores } = useTema();
  return (
    <View
      style={estilos.interruptor}>
      <Pressable accessible={false} tabIndex={-1} onPress={() => aoMudar(!valor)} style={estilos.textos}>
        <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>
        {ajuda ? <Texto variante="pequeno">{ajuda}</Texto> : null}
      </Pressable>
      <Switch checked={valor} onCheckedChange={aoMudar} accessibilityLabel={rotulo} />
    </View>
  );
}

const estilos = StyleSheet.create({
  acoesDaData: { flexDirection: 'row', alignItems: 'center' },
  interruptor: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE },
  textos: { flex: 1, gap: 2 },
  grande: { flex: 1, minWidth: 0, gap: espaco(0.75) },
  caixa: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RAIO_CONTROLE,
    minHeight: 52,
  },
  caixaDestaque: { minHeight: 64, alignSelf: 'stretch', minWidth: 0, maxWidth: 320 },
  numero: { flex: 1, width: 0, minWidth: 0, ...tipografiaDaCarga, paddingVertical: espaco(1) },
  numeroDestaque: { fontSize: 28 },
  colado: { flex: 1, minWidth: 0, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center' },
  // A medida tem a fonte do número e 2 px a mais para o cursor; fica invisível embaixo da caixa de texto.
  medida: { ...tipografiaDaCarga, paddingVertical: espaco(1), paddingRight: 2, opacity: 0, flexShrink: 1 },
  numeroColado: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, padding: 0, ...tipografiaDaCarga },
  sufixo: { fontFamily: fontes.semi, marginLeft: espaco(0.5) },
});
