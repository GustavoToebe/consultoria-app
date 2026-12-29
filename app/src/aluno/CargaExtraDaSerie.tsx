import { Keyboard, Pencil, Plus, Repeat, X } from 'lucide-react-native';
import { useState, type ReactNode, type Ref, type RefObject } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { cargaDigitada, cargaParaRepetir, leituraDaCarga, semAdicional, type CargaDigitada, type MudancaDaCarga } from '../dominio/cargaDigitada';
import { comAnilhaNaPilha, comUnidadeNoPino } from '../dominio/cargaEAjustes';
import { textoDasPlacas } from '../dominio/cargaEmPlacas';
import { mascaraDaCarga, nomeDaUnidade, passoNaTela, textoDaCarga, textoDaCargaExtra, textoDoPasso, type CargaExtra, type UnidadeDeCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { BotaoDePasso } from '../ui/AjusteDeCarga';
import { Botao } from '../ui/Botao';
import { MensagemDeErro } from '../ui/Campo';
import { CampoNumericoGrande } from '../ui/Campos';
import { Escolha } from '../ui/Escolha';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { EscolhaDeAnilhas } from './EscolhaDeAnilhas';

const UNIDADES = [{ valor: 'kg' as const, rotulo: 'kg' }, { valor: 'lb' as const, rotulo: 'lb' }];

/** "da série 1" → "na série 1"; "do bloco 2" → "no bloco 2". */
const em = (de: string) => de.replace(/^d/, 'n');

/** O campo da carga no lugar do de sempre enquanto há carga extra: só leitura, com a soma (é ela que o ✓ grava). */
export function SomaDaCargaExtra({ de, cargaKg }: { de: string; cargaKg: number | null }) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const texto = cargaKg == null ? '—' : textoDaCarga(cargaKg, unidade);

  return (
    <View accessible accessibilityLabel={`Carga ${de}, soma da base com o adicional: ${cargaKg == null ? 'não informada' : texto}`}
      style={[estilos.soma, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <Texto numerico style={estilos.somaValor} cor={cores.texto}>{texto}</Texto>
      <Texto variante="pequeno">soma</Texto>
    </View>
  );
}

/** Na etapa, fechada, a carga extra é só este botão: o registro simples não ganha toque nenhum. */
export function BotaoDaCargaExtra({ de, aoTocar }: { de: string; aoTocar: () => void }) {
  return (
    <View style={estilos.botao}>
      <Botao rotulo="Adicionar carga extra" rotuloAcessivel={`Adicionar carga extra ${em(de)}`} tipo="fantasma" tamanho="pequeno" Icone={Plus} aoTocar={aoTocar} />
    </View>
  );
}

/**
 * O pino da máquina: o peso (kg ou lb; em placas, as placas) com − e +, e as anilhas em cima da pilha. Na série ficam na folha
 * "Carga e ajustes" (`FolhaDoAparelho`); na etapa, em `BlocoDaCargaExtra`. O adicional que veio digitado, em kg ou lb, continua à
 * vista com o mesmo valor; em kg, o primeiro toque na grade o transforma num peso da lista (mesmo total).
 */
export function CamposDoPino({ de, carga, pesoDaPlacaKg = null, passoKg, comAnilhas = true, campo, aoMudar, aoValidade, pilha, convite }: {
  /** De quem é a carga: "da série 1", "do bloco 2 da série 1". */
  de: string;
  carga: CargaDigitada;
  /** Em placas a base são elas, com o peso da placa que vale na série; nulo = peso em kg ou lb. */
  pesoDaPlacaKg?: number | null;
  /** O arredondamento da metodologia, em kg: o passo do − e do +. */
  passoKg: number;
  /** "Anilhas em cima da pilha" (`podeTerCargaExtra`). */
  comAnilhas?: boolean;
  /** O campo do peso, para levar o foco ao erro. */
  campo?: Ref<TextInput>;
  aoMudar: (carga: CargaDigitada) => void;
  /** Texto que não é número no peso ou no adicional: quem salva não pode ignorá-lo. */
  aoValidade?: (ok: boolean) => void;
  /** A pilha da máquina no lugar do campo; ele volta em "Digitar outro peso" ou sozinho quando o peso não é o de uma placa. */
  pilha?: { desenho: ReactNode; foraDela: boolean; aoCorrigir: () => void };
  /** Embaixo do campo, sem os pesos da máquina. */
  convite?: ReactNode;
}) {
  const { cores } = useTema();
  const [digitando, setDigitando] = useState(false);
  const [textoInvalido, setTextoInvalido] = useState(false);
  const [comAdicional] = useState(!carga.anilhas && carga.adicional.valor != null);
  const [aviso, setAviso] = useState<string | null>(null);
  const { base, adicional } = carga;
  const emPlacas = pesoDaPlacaKg != null;
  const leitura = leituraDaCarga(carga, pesoDaPlacaKg);
  const erro = textoInvalido ? 'Use só números no peso.' : (leitura.erro ?? aviso);
  const mudar = (proxima: CargaDigitada) => { setAviso(null); aoMudar(proxima); };
  const validar = (ok: boolean) => {
    setTextoInvalido(!ok);
    aoValidade?.(ok);
  };
  const passo = emPlacas ? 1 : passoKg > 0 ? passoNaTela(passoKg, base.unidade) : null;
  const andar = (sentido: 1 | -1) => {
    validar(true);
    const valor = Math.max(0, Math.round(((emPlacas ? carga.placas : base.valor) ?? 0) * 100 + sentido * passo! * 100) / 100);
    mudar(emPlacas ? { ...carga, placas: Math.max(1, valor) } : { ...carga, base: { ...base, valor } });
  };
  const botao = (sentido: 1 | -1) => (passo == null ? null : (
    <BotaoDePasso sentido={sentido} passo={passo} rotulo={`${emPlacas ? 'placas' : 'peso'} no pino ${de}`} aoAjustar={andar}
      textoDoPassoNaTela={emPlacas ? textoDasPlacas(1) : textoDoPasso(passoKg, base.unidade)} />
  ));
  const naPilha = (kg: number, delta: 1 | -1) => {
    const proxima = comAnilhaNaPilha(carga, kg, delta);
    if (!proxima) return setAviso(carga.anilhas ? 'Esse é o limite de pesos diferentes.' : adicional.unidade === 'lb' ? 'Apague o adicional em lb para somar anilhas em kg.' : 'Apague o adicional digitado para somar anilhas.');
    mudar(proxima);
  };
  const rotulo = emPlacas ? 'Placas no pino' : 'Peso no pino';
  // Uma vez à vista, o campo fica: digitar "39" passa pelo "3", e ele não pode sumir quando o número bate com uma placa.
  const comCampo = !pilha || digitando || pilha.foraDela || textoInvalido;
  const digitar = () => {
    setDigitando(true);
    setTimeout(() => (campo as RefObject<TextInput | null> | undefined)?.current?.focus(), 0);
  };
  return (
    <>
      {pilha ? (
        <>
          {pilha.desenho}
          <View style={estilos.acoes}>
            {comCampo ? null : <Botao rotulo="Digitar outro peso" rotuloAcessivel={`Digitar outro peso ${de}`} tipo="fantasma" tamanho="pequeno" Icone={Keyboard} aoTocar={digitar} />}
            <Botao rotulo="Corrigir os pesos" rotuloAcessivel="Corrigir os pesos da máquina" tipo="fantasma" tamanho="pequeno" Icone={Pencil} aoTocar={pilha.aoCorrigir} />
          </View>
        </>
      ) : null}
      {comCampo ? (
      <View style={estilos.grupo}>
        <View style={estilos.topo}>
          <Texto variante="rotulo" cor={cores.texto} style={estilos.rotulo}>{rotulo}</Texto>
          {emPlacas ? null : (
            <Escolha<UnidadeDeCarga> compacta descricao={`Unidade do peso ${de}`} opcoes={UNIDADES} valor={base.unidade} aoMudar={(u) => mudar(comUnidadeNoPino(carga, u))} />
          )}
        </View>
        <View style={estilos.linha}>
          {botao(-1)}
          <View style={estilos.campo}>
            {emPlacas ? (
              <CampoNumericoGrande ref={campo} rotulo={rotulo} rotuloOculto rotuloAcessivel={`Placas no pino ${de}`} inteiro sufixoColado sufixo={carga.placas === 1 ? 'placa' : 'placas'}
                valor={carga.placas} aoMudar={(v) => mudar({ ...carga, placas: v })} aoValidade={validar} ajuda={`Cada placa: ${textoDaCarga(pesoDaPlacaKg, 'kg')}`} />
            ) : (
              <CampoNumericoGrande ref={campo} rotulo={rotulo} rotuloOculto rotuloAcessivel={`Peso no pino ${de}, em ${nomeDaUnidade(base.unidade)}`} sufixoColado sufixo={base.unidade}
                mascara={mascaraDaCarga(base.unidade)} valor={base.valor} aoMudar={(v) => { setDigitando(true); mudar({ ...carga, base: { ...base, valor: v } }); }} aoValidade={validar} placeholder="—" />
            )}
          </View>
          {botao(1)}
        </View>
      </View>
      ) : null}
      {convite}
      {comAdicional && !carga.anilhas ? (
        <CampoNumericoGrande rotulo="Adicional digitado" rotuloAcessivel={`Adicional ${de}, em ${nomeDaUnidade(adicional.unidade)}`} sufixo={adicional.unidade} mascara={mascaraDaCarga(adicional.unidade)}
          valor={adicional.valor} aoMudar={(v) => mudar({ ...carga, adicional: { ...adicional, valor: v } })} aoValidade={validar} placeholder="—" />
      ) : null}
      {comAnilhas ? (
        <EscolhaDeAnilhas rotulo="Anilhas em cima da pilha" de={de} anilhas={carga.anilhas ?? []} aoTocar={naPilha} aoLimpar={() => mudar(semAdicional(carga))} />
      ) : null}
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {leitura.faltaABase && !erro ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{emPlacas ? 'Digite as placas para somar as anilhas.' : 'Digite o peso no pino para somar as anilhas.'}</Texto> : null}
    </>
  );
}

/**
 * Carga extra de uma etapa do Cluster ou do Rest-pause (`docs/planos/videos-plano-unico-23-12.md` E1), que grava a cada tecla.
 * Quem usa só o monta aberto, então ele parte sempre do que está gravado. "Remover carga extra" volta à base.
 */
export function BlocoDaCargaExtra({ de, cargaKg, cargaExtra, anterior, passoKg, aoRecolher, aoFechar, aoMudar }: {
  de: string;
  /** A carga de agora (kg): vira a base ao abrir. */
  cargaKg: number | null;
  cargaExtra: CargaExtra | null;
  /** A composição para repetir com um toque (bloco anterior de hoje ou o da última vez). */
  anterior: CargaExtra | null;
  passoKg: number;
  /** Fecha o bloco sem mexer na carga. */
  aoRecolher: () => void;
  aoFechar: () => void;
  aoMudar: (m: MudancaDaCarga) => void;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const [carga, setCarga] = useState(() => cargaDigitada(cargaKg, cargaExtra, unidade));
  // Repetir remonta os campos: o texto inválido que estava neles sai junto, e o adicional digitado aparece.
  const [vez, setVez] = useState(0);
  const extra = leituraDaCarga(carga).mudanca?.cargaExtra;
  const atual = extra ? textoDaCargaExtra(extra) : null;
  const mudar = (proxima: CargaDigitada) => {
    setCarga(proxima);
    const { mudanca } = leituraDaCarga(proxima);
    if (mudanca) aoMudar(mudanca);
  };
  const remover = () => {
    aoMudar(leituraDaCarga(semAdicional(carga)).mudanca ?? { carga: null, cargaExtra: null, placas: null });
    aoFechar();
  };
  return (
    <View style={[estilos.bloco, { borderColor: cores.divisor }]}>
      <Texto variante="bloco" nivel={3}>Carga extra</Texto>
      <CamposDoPino key={vez} de={de} carga={carga} passoKg={passoKg} aoMudar={mudar} />
      <View style={estilos.acoes}>
        {anterior && textoDaCargaExtra(anterior) !== atual ? (
          <Botao rotulo={`Usar ${textoDaCargaExtra(anterior)}`} rotuloAcessivel={`Usar a carga ${textoDaCargaExtra(anterior)} ${em(de)}`} tipo="fantasma" tamanho="pequeno" Icone={Repeat}
            aoTocar={() => { setVez(vez + 1); mudar(cargaParaRepetir(anterior)); }} />
        ) : null}
        <Botao rotulo="Pronto" rotuloAcessivel={`Pronto: fechar a carga extra ${de}`} tipo="secundario" tamanho="pequeno" aoTocar={aoRecolher} />
        <Botao rotulo="Remover carga extra" rotuloAcessivel={`Remover carga extra ${de}`} tipo="fantasma" tamanho="pequeno" Icone={X} aoTocar={remover} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  botao: { alignItems: 'flex-start' },
  bloco: { gap: espaco(1.5), borderTopWidth: 1, paddingTop: espaco(1) },
  grupo: { gap: espaco(0.5) },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  rotulo: { flexShrink: 1 },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  campo: { flex: 1, minWidth: 0 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  soma: { minHeight: 52, borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), justifyContent: 'center' },
  somaValor: { fontSize: 18, lineHeight: 24 },
});
