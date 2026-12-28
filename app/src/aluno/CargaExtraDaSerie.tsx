import { Plus, Repeat, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { cargaDigitada, cargaParaRepetir, leituraDaCarga, semAdicional, textoDaComposicao, type CargaDigitada, type MudancaDaCarga } from '../dominio/cargaDigitada';
import { textoDoPesoDaPlaca } from '../dominio/cargaEmPlacas';
import { mascaraDaCarga, nomeDaUnidade, textoDaCarga, type CargaExtra, type UnidadeDeCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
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
 * Os campos da carga extra: a base (kg ou lb; em placas, as placas) e o adicional, digitado ou somado de anilhas, com o erro e o
 * "Usar …" da montagem anterior. Na série ficam na folha "Montagem" (`FolhaDoAparelho`); na etapa, em `BlocoDaCargaExtra`.
 */
export function CamposDaCargaExtra({ de, carga, pesoDaPlacaKg = null, anterior, aoMudar, aoValidade }: {
  /** De quem é a carga: "da série 1", "do bloco 2 da série 1". */
  de: string;
  carga: CargaDigitada;
  /** Em placas a base são elas, com o peso da placa que vale na série; nulo = base digitada em kg ou lb. */
  pesoDaPlacaKg?: number | null;
  /** Montagem para repetir com um toque (série anterior de hoje ou a mesma série da última vez). */
  anterior: CargaExtra | null;
  aoMudar: (carga: CargaDigitada) => void;
  /** Texto que não é número na base ou no adicional: quem salva não pode ignorá-lo. */
  aoValidade?: (ok: boolean) => void;
}) {
  const [textoInvalido, setTextoInvalido] = useState(false);
  const { anilhas } = carga;
  const { adicional, erro: erroDaCarga, faltaABase, mudanca } = leituraDaCarga(carga, pesoDaPlacaKg);
  const erro = textoInvalido ? 'Use só números na base e no adicional.' : erroDaCarga;
  const mudar = (parcial: Partial<CargaDigitada>) => aoMudar({ ...carga, ...parcial });
  const validar = (ok: boolean) => {
    setTextoInvalido(!ok);
    aoValidade?.(ok);
  };
  const textoDoAnterior = anterior && textoDaComposicao(anterior, pesoDaPlacaKg);
  const atual = mudanca?.cargaExtra ? textoDaComposicao(mudanca.cargaExtra, pesoDaPlacaKg) : null;
  const linha = (chave: 'base' | 'adicional', rotulo: string) => {
    const c = carga[chave];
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
            aoValidade={validar}
            placeholder="—"
          />
        </View>
        <Escolha<UnidadeDeCarga> compacta descricao={`Unidade d${chave === 'base' ? 'a base' : 'o adicional'} ${de}`} opcoes={UNIDADES} valor={c.unidade}
          aoMudar={(u) => mudar({ [chave]: { ...c, unidade: u } })} />
      </View>
    );
  };
  return (
    <>
      {pesoDaPlacaKg != null ? (
        <CampoNumericoGrande rotulo="Base" rotuloAcessivel={`Placas ${de}`} inteiro sufixo={carga.placas === 1 ? 'placa' : 'placas'} valor={carga.placas}
          aoMudar={(v) => mudar({ placas: v })} aoValidade={validar} ajuda={`Conta ${textoDoPesoDaPlaca(pesoDaPlacaKg, 'kg')}.`} />
      ) : linha('base', 'Base')}
      <Escolha descricao={`Como é o adicional ${de}`} distribuida valor={anilhas ? 'anilhas' : 'valor'}
        opcoes={[{ valor: 'valor' as const, rotulo: 'Digitar o adicional' }, { valor: 'anilhas' as const, rotulo: 'Somar anilhas' }]}
        aoMudar={(v) => {
          validar(true);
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
      {faltaABase && !erro ? <Texto variante="pequeno">{pesoDaPlacaKg != null ? 'Digite as placas para somar o adicional.' : 'Digite a base para somar o adicional.'}</Texto> : null}
      {anterior && textoDoAnterior && textoDoAnterior !== atual ? (
        <View style={estilos.acoes}>
          <Botao rotulo={`Usar ${textoDoAnterior}`} rotuloAcessivel={`Usar a montagem ${textoDoAnterior} ${em(de)}`} tipo="fantasma" tamanho="pequeno" Icone={Repeat}
            aoTocar={() => { validar(true); aoMudar(cargaParaRepetir(anterior, pesoDaPlacaKg)); }} />
        </View>
      ) : null}
    </>
  );
}

/**
 * Carga extra de uma etapa do Cluster ou do Rest-pause (`docs/planos/videos-plano-unico-23-12.md` E1), que grava a cada tecla.
 * Quem usa só o monta aberto, então ele parte sempre do que está gravado. "Remover carga extra" volta à base.
 */
export function BlocoDaCargaExtra({ de, cargaKg, cargaExtra, anterior, aoRecolher, aoFechar, aoMudar }: {
  de: string;
  /** A carga de agora (kg): vira a base ao abrir. */
  cargaKg: number | null;
  cargaExtra: CargaExtra | null;
  anterior: CargaExtra | null;
  /** Fecha o bloco sem mexer na carga. */
  aoRecolher: () => void;
  aoFechar: () => void;
  aoMudar: (m: MudancaDaCarga) => void;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const [carga, setCarga] = useState(() => cargaDigitada(cargaKg, cargaExtra, unidade));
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
      <CamposDaCargaExtra de={de} carga={carga} anterior={anterior} aoMudar={mudar} />
      <View style={estilos.acoes}>
        <Botao rotulo="Pronto" rotuloAcessivel={`Pronto: fechar a carga extra ${de}`} tipo="secundario" tamanho="pequeno" aoTocar={aoRecolher} />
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
