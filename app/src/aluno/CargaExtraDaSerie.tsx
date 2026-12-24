import { Plus, Repeat, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AnilhaNoSuporte } from '../dominio/aparelho';
import { cargaDasPlacas, erroDasPlacas, placasExatas, textoDasPlacas, textoDoPesoDaPlaca } from '../dominio/cargaEmPlacas';
import {
  erroDaCargaExtra, kgParaTela, mascaraDaCarga, mudancaDaMontagem, nomeDaUnidade, somaDasAnilhas, telaParaKg, textoDaCarga, textoDaCargaExtra, textoDoComponente,
  type CargaExtra, type ComponenteDigitado, type UnidadeDeCarga,
} from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { MensagemDeErro } from '../ui/Campo';
import { CampoNumericoGrande } from '../ui/Campos';
import { Escolha } from '../ui/Escolha';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { EscolhaDeAnilhas } from './EscolhaDeAnilhas';

/** O que gravar: a soma em kg e a composição; em placas, também quantas são a base (senão nulo). */
type MudancaDaCargaExtra = { carga: number | null; cargaExtra: CargaExtra | null; placas: number | null };

/** O que está na tela: a base (ou as placas) e o adicional, digitado ou somado de `anilhas` (nulo = digitado). */
interface Montagem {
  placas: number | null;
  base: ComponenteDigitado;
  adicional: ComponenteDigitado;
  anilhas: AnilhaNoSuporte[] | null;
}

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

/** Fechada, a carga extra é só este botão: o registro simples não ganha toque nenhum. */
export function BotaoDaCargaExtra({ de, aoTocar }: { de: string; aoTocar: () => void }) {
  return (
    <View style={estilos.botao}>
      <Botao rotulo="Adicionar carga extra" rotuloAcessivel={`Adicionar carga extra ${em(de)}`} tipo="fantasma" tamanho="pequeno" Icone={Plus} aoTocar={aoTocar} />
    </View>
  );
}

/**
 * Carga extra da série ou da etapa (`docs/planos/registro-e-acompanhamento-21-12.md` P1 e `videos-plano-unico-23-12.md` E1): a
 * base (kg ou lb; em placas, as placas) e o adicional, digitado ou somado de anilhas, com a soma no lugar do campo da carga
 * (`SomaDaCargaExtra`). Quem usa só a monta aberta, então ela parte sempre do que está gravado. Corrigir é digitar de novo;
 * "Remover carga extra" volta à base; "Usar …" repete a montagem anterior com um toque.
 */
export function BlocoDaCargaExtra({ de, cargaKg, emPlacas = null, cargaExtra, anterior, aoRecolher, aoFechar, aoMudar }: {
  /** De quem é a carga: "da série 1", "do bloco 2 da série 1". */
  de: string;
  /** A carga de agora (kg): vira a base ao abrir. */
  cargaKg: number | null;
  /** Em placas a base são elas, com o peso da placa que vale na série; nulo = base digitada em kg ou lb. */
  emPlacas?: { placas: number | null; pesoKg: number } | null;
  cargaExtra: CargaExtra | null;
  /** Montagem para repetir com um toque (série anterior de hoje ou a mesma série da última vez). */
  anterior: CargaExtra | null;
  /** Fecha o bloco sem mexer na carga (na etapa, em que ele não some com o ✓ da série). */
  aoRecolher?: () => void;
  aoFechar: () => void;
  aoMudar: (m: MudancaDaCargaExtra) => void;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const [montagem, setMontagem] = useState<Montagem>(() => ({
    placas: emPlacas?.placas ?? null,
    base: cargaExtra ? cargaExtra.base : { valor: kgParaTela(cargaKg, unidade), unidade },
    adicional: cargaExtra ? cargaExtra.adicional : { valor: null, unidade },
    anilhas: cargaExtra?.anilhas ?? null,
  }));
  const [textoInvalido, setTextoInvalido] = useState(false);

  const { anilhas } = montagem;
  const baseDe = (m: Montagem): ComponenteDigitado => (emPlacas ? { valor: cargaDasPlacas(m.placas, emPlacas.pesoKg), unidade: 'kg' } : m.base);
  const adicionalDe = (m: Montagem): ComponenteDigitado => (m.anilhas ? { valor: somaDasAnilhas(m.anilhas), unidade: 'kg' } : m.adicional);
  const mudar = (parcial: Partial<Montagem>) => {
    const proxima = { ...montagem, ...parcial };
    setMontagem(proxima);
    const m = mudancaDaMontagem(baseDe(proxima), adicionalDe(proxima), proxima.anilhas ?? undefined);
    if (m) aoMudar({ ...m, placas: emPlacas ? proxima.placas : null });
  };
  const base = baseDe(montagem);
  const adicional = adicionalDe(montagem);
  const erroDaBase = emPlacas && montagem.placas != null ? erroDasPlacas(montagem.placas, emPlacas.pesoKg) : null;
  const completa = base.valor != null && adicional.valor != null
    ? { base: { valor: base.valor, unidade: base.unidade }, adicional: { valor: adicional.valor, unidade: adicional.unidade }, ...(anilhas && { anilhas }) }
    : null;
  const erro = textoInvalido ? 'Use só números na base e no adicional.' : erroDaBase ?? erroDaCargaExtra(completa);
  const faltaABase = !erro && base.valor == null && adicional.valor != null;

  // Em placas, só repete a base que fecha em placas do peso de agora (arredondar inventaria uma carga).
  const placasDoAnterior = emPlacas && anterior?.base.unidade === 'kg' ? placasExatas(anterior.base.valor, emPlacas.pesoKg) : null;
  const repetir = anterior && (!emPlacas || placasDoAnterior != null) && (!cargaExtra || textoDaCargaExtra(anterior) !== textoDaCargaExtra(cargaExtra)) ? anterior : null;
  const textoDoRepetir = !repetir ? '' : placasDoAnterior != null ? `${textoDasPlacas(placasDoAnterior)} + ${textoDoComponente(repetir.adicional)}` : textoDaCargaExtra(repetir);
  const remover = () => {
    aoMudar({ carga: base.valor == null ? null : telaParaKg(base.valor, base.unidade), cargaExtra: null, placas: emPlacas && base.valor != null ? montagem.placas : null });
    aoFechar();
  };
  const linha = (chave: 'base' | 'adicional', rotulo: string) => {
    const c = montagem[chave];
    return (
      <View style={estilos.linha}>
        <View style={estilos.campo}>
          <CampoNumericoGrande
            rotulo={rotulo}
            rotuloAcessivel={`${rotulo} ${de}, em ${nomeDaUnidade(c.unidade)}`}
            sufixo={c.unidade}
            mascara={mascaraDaCarga(c.unidade)}
            valor={c.valor}
            aoMudar={(v) => mudar({ [chave]: { ...c, valor: v } })}
            aoValidade={(v) => setTextoInvalido(!v)}
            placeholder="—"
          />
        </View>
        <Escolha<UnidadeDeCarga> compacta descricao={`Unidade d${chave === 'base' ? 'a base' : 'o adicional'} ${de}`} opcoes={UNIDADES} valor={c.unidade}
          aoMudar={(u) => mudar({ [chave]: { ...c, unidade: u } })} />
      </View>
    );
  };
  return (
    <View style={[estilos.bloco, { borderColor: cores.divisor }]}>
      <Texto variante="bloco" nivel={3}>Carga extra</Texto>
      {emPlacas ? (
        <CampoNumericoGrande rotulo="Base" rotuloAcessivel={`Placas ${de}`} inteiro sufixo={montagem.placas === 1 ? 'placa' : 'placas'} valor={montagem.placas}
          aoMudar={(v) => mudar({ placas: v })} aoValidade={(v) => setTextoInvalido(!v)} ajuda={`Conta ${textoDoPesoDaPlaca(emPlacas.pesoKg, 'kg')}.`} />
      ) : linha('base', 'Base')}
      <Escolha descricao={`Como é o adicional ${de}`} distribuida valor={anilhas ? 'anilhas' : 'valor'}
        opcoes={[{ valor: 'valor' as const, rotulo: 'Digitar o adicional' }, { valor: 'anilhas' as const, rotulo: 'Somar anilhas' }]}
        aoMudar={(v) => {
          setTextoInvalido(false);
          // Voltar a digitar parte da soma das anilhas, quando há.
          mudar(v === 'anilhas' ? { anilhas: anilhas ?? [] } : { anilhas: null, ...(anilhas?.length && { adicional }) });
        }} />
      {anilhas ? (
        <>
          <EscolhaDeAnilhas anilhas={anilhas} de={`do adicional ${de}`} aoMudar={(a) => mudar({ anilhas: a })} />
          <Texto numerico variante="rotulo" accessibilityLiveRegion="polite">Adicional: {adicional.valor == null ? '—' : textoDaCarga(adicional.valor, 'kg')}</Texto>
        </>
      ) : linha('adicional', 'Adicional')}
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {faltaABase ? <Texto variante="pequeno">{emPlacas ? 'Digite as placas para somar o adicional.' : 'Digite a base para somar o adicional.'}</Texto> : null}
      <View style={estilos.acoes}>
        {aoRecolher ? <Botao rotulo="Pronto" rotuloAcessivel={`Pronto: fechar a carga extra ${de}`} tipo="secundario" tamanho="pequeno" aoTocar={aoRecolher} /> : null}
        {repetir ? (
          <Botao rotulo={`Usar ${textoDoRepetir}`} rotuloAcessivel={`Usar a montagem ${textoDoRepetir} ${em(de)}`} tipo="fantasma" tamanho="pequeno" Icone={Repeat}
            aoTocar={() => mudar({ placas: placasDoAnterior, base: repetir.base, adicional: repetir.adicional, anilhas: repetir.anilhas ?? null })} />
        ) : null}
        <Botao rotulo="Remover carga extra" rotuloAcessivel={`Remover carga extra ${de}`} tipo="fantasma" tamanho="pequeno" Icone={X} aoTocar={remover} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  botao: { alignItems: 'flex-start' },
  bloco: { gap: espaco(1), borderTopWidth: 1, paddingTop: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  campo: { flex: 1, minWidth: 0 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  soma: { minHeight: 52, borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), justifyContent: 'center' },
  somaValor: { fontSize: 18, lineHeight: 24 },
});
