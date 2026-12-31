import { ChevronDown } from 'lucide-react-native';
import { useId, useRef, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import { Label } from '../components/ui/label';
import { entradaDoTelefone } from '../dominio/entradaDoTelefone';
import type { OpcaoSuspensa } from '../dominio/escolhaSuspensa';
import { PAISES, paisPorIso } from '../dominio/paises';
import { formatarTelefoneComPais, mascaraPorPais, montarTelefone, separarTelefone } from '../dominio/telefone';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../tema/tokens';
import { Bandeira } from './bandeiras/Bandeira';
import { Campo, MensagemDeErro } from './Campo';
import { coresDoDesabilitado } from './desabilitado';
import { EscolhaSuspensa } from './EscolhaSuspensa';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { ESTILOS_TEXTO } from './tipografia';

const OPCOES: readonly OpcaoSuspensa<string | null>[] = PAISES.map((p) => ({ valor: p.iso, rotulo: p.nome, detalhe: `+${p.ddi}` }));

/**
 * O valor gravado depois de digitar `texto` no número, com o país `iso` escolhido: com "+" na frente (um número colado com o
 * DDI) a máscara de `dominio/telefone` descobre o país; no Brasil (e com DDI desconhecido) é a máscara de sempre; em outro
 * país, `+DDI nacional`.
 */
export function valorDoNumero(texto: string, iso: string | null): string {
  if (texto.trimStart().startsWith('+') || !iso || iso === 'BR') return formatarTelefoneComPais(texto);
  return montarTelefone(iso, texto);
}

/** O que a caixa do número mostra: Brasil mascarado, outro país só o número nacional, DDI desconhecido o valor como veio. */
export function textoDoNumero(valor: string): string {
  if (!valor.trim()) return '';
  const { iso, nacional } = separarTelefone(valor);
  if (!iso) return nacional;
  return iso === 'BR' ? mascaraPorPais('BR', nacional) : nacional;
}

type PropsDoCampo = ComponentProps<typeof Campo>;
interface Props extends Omit<PropsDoCampo, 'valor' | 'aoMudar' | 'erroSemTexto' | 'keyboardType' | 'inputMode'> {
  /** O telefone como a API guarda: `(45) 99999-8888` ou `+351 912345678`. `aoMudar` devolve no mesmo formato. */
  valor: string;
  aoMudar: (valor: string) => void;
  /** Começo do nome do botão do país ("País do WhatsApp de Ana", numa lista com vários); padrão "País". */
  rotuloDoPais?: string;
}

/**
 * Telefone com país (pedido do Gustavo, 14/12): à esquerda a bandeira e a seta, que abrem a lista de países com busca (nome
 * sem acento ou DDI; `EscolhaSuspensa`, folha no celular), e o número à direita. Brasil é o padrão, com a máscara de sempre;
 * outro país grava `+DDI nacional`, e o número salvo de fora abre com o país dele. DDI fora da tabela mostra o globo e o
 * valor como veio, editável. Escolher o país leva o foco ao número. Texto com letra ou "@" (um e-mail preenchido pelo
 * navegador) é recusado e o valor anterior fica (`dominio/entradaDoTelefone`). O número nunca vai a log.
 */
export function CampoDeTelefone({ rotulo, valor, aoMudar, erro, ajuda, ajudaForaDoCampo, rotuloOculto, rotuloDoPais = 'País', ref, editable, maxLength = 30, placeholder, ...resto }: Props) {
  const { cores } = useTema();
  const entrada = useRef<TextInput | null>(null);
  // O país sem número: com o campo vazio o valor não guarda o país (`montarTelefone` devolve ''), então ele mora aqui.
  const [paisDoVazio, setPaisDoVazio] = useState(() => (valor.trim() ? separarTelefone(valor).iso : null) ?? 'BR');
  const [recusa, setRecusa] = useState<string | null>(null);
  const iso = valor.trim() ? separarTelefone(valor).iso : paisDoVazio;
  const pais = paisPorIso(iso);
  const idDaAjuda = `ajuda-telefone-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  // A de fora (escrita por quem usa) e a do campo: o número aponta para as duas.
  const ajudas = [ajudaForaDoCampo, ajuda ? { id: idDaAjuda, texto: ajuda } : null].filter((a) => !!a);
  const desabilitado = editable === false;
  const inativo = coresDoDesabilitado(cores);
  const erroVisivel = recusa ?? erro ?? null;
  const dicaDoNumero = placeholder ?? (iso === 'BR' ? 'DDD + número' : pais ? 'Número' : '+DDI e número');

  const digitar = (texto: string) => {
    const conferida = entradaDoTelefone(texto, valor);
    setRecusa(conferida.erro);
    if (conferida.erro) return;
    const novo = valorDoNumero(texto, iso);
    if (iso) setPaisDoVazio(iso);
    aoMudar(novo);
  };
  const escolher = (novo: string | null) => {
    if (!novo || novo === iso) return;
    setPaisDoVazio(novo);
    const nacional = valor.trim() ? separarTelefone(valor).nacional : '';
    // Com DDI desconhecido o "nacional" é o valor inteiro, com o "+": troca o país só pelos dígitos depois dele.
    if (nacional) aoMudar(montarTelefone(novo, iso ? nacional : nacional.replace(/^\+\d*\s*/, '')));
  };

  return (
    <View style={estilos.campo}>
      {rotuloOculto ? null : (
        <Label onPress={() => entrada.current?.focus()} style={[ESTILOS_TEXTO.rotulo, { color: cores.texto }]}>{rotulo}</Label>
      )}
      <View style={estilos.linha}>
        <EscolhaSuspensa<string | null> rotulo={rotuloDoPais} titulo="País do telefone" valor={iso} opcoes={OPCOES} aoMudar={escolher}
          rotuloDaBusca="Buscar país ou código" textoVazio="Nenhum país encontrado." desabilitado={desabilitado}
          iconeDaOpcao={(o) => <Bandeira iso={o.valor} />} focarDepoisDeEscolher={() => entrada.current?.focus()}
          gatilho={({ abrir, aberta }) => (
            <Pressable accessibilityRole="button" onPress={abrir} disabled={desabilitado} aria-haspopup="listbox"
              accessibilityLabel={`${rotuloDoPais}: ${pais ? `${pais.nome} +${pais.ddi}` : 'código desconhecido'}. Escolher.`}
              accessibilityState={{ expanded: aberta, disabled: desabilitado }}
              style={(estado) => [estilos.pais, desabilitado ? { borderColor: inativo.borda, backgroundColor: inativo.fundo }
                : { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : cores.campo }]}>
              <Bandeira iso={iso} />
              <ChevronDown size={16} color={desabilitado ? inativo.texto : cores.textoSuave} strokeWidth={2} />
            </Pressable>
          )} />
        <View style={estilos.numero}>
          <Campo {...resto} rotulo={rotulo} rotuloOculto rotuloAcessivel={resto.rotuloAcessivel ?? rotulo} valor={textoDoNumero(valor)} aoMudar={digitar}
            ref={(no: TextInput | null) => { entrada.current = no; if (typeof ref === 'function') ref(no); else if (ref) ref.current = no; }}
            placeholder={dicaDoNumero} erro={erroVisivel} erroSemTexto editable={editable} maxLength={maxLength} numerico keyboardType="phone-pad" inputMode="tel"
            ajudaForaDoCampo={ajudas.length ? { id: ajudas.map((a) => a.id).join(' '), texto: ajudas.map((a) => a.texto).join(' ') } : undefined} />
        </View>
      </View>
      {erroVisivel ? <MensagemDeErro erro={erroVisivel} /> : null}
      {!erroVisivel && ajuda ? <Texto variante="pequeno" nativeID={idDaAjuda}>{ajuda}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(0.5) },
  // O botão do país tem a altura da caixa do número (`stretch`), também quando ela cresce com o texto maior.
  linha: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(1) },
  pais: {
    flexGrow: 1,
    minHeight: ALVO_TOQUE,
    minWidth: ALVO_TOQUE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.5),
    paddingHorizontal: espaco(1),
    borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
  },
  numero: { flex: 1, minWidth: 0 },
});
