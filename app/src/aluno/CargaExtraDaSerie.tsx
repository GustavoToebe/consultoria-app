import { Plus, Repeat, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  erroDaCargaExtra, kgParaTela, mascaraDaCarga, mudancaDaMontagem, nomeDaUnidade, telaParaKg, textoDaCarga, textoDaCargaExtra,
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

type Componente = ComponenteDigitado;
type MudancaDaCargaExtra = NonNullable<ReturnType<typeof mudancaDaMontagem>>;

const UNIDADES = [{ valor: 'kg' as const, rotulo: 'kg' }, { valor: 'lb' as const, rotulo: 'lb' }];

/** O campo da carga no lugar do de sempre enquanto há carga extra: só leitura, com a soma (é ela que o ✓ grava). */
export function SomaDaCargaExtra({ numero, cargaKg }: { numero: number; cargaKg: number | null }) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const texto = cargaKg == null ? '—' : textoDaCarga(cargaKg, unidade);

  return (
    <View accessible accessibilityLabel={`Carga da série ${numero}, soma da base com o adicional: ${cargaKg == null ? 'não informada' : texto}`}
      style={[estilos.soma, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <Texto numerico style={estilos.somaValor} cor={cores.texto}>{texto}</Texto>
      <Texto variante="pequeno">soma</Texto>
    </View>
  );
}

/**
 * "Adicionar carga extra" da série (passo 1 de `docs/planos/registro-e-acompanhamento-21-12.md`): base e adicional, cada um
 * com o próprio kg ou lb (começam na unidade do aluno), e a soma no lugar do campo da carga (`SomaDaCargaExtra`). Fechado, é
 * só o botão: o registro simples não ganha toque nenhum. Corrigir é digitar de novo; "Remover carga extra" volta à base;
 * "Usar …" repete a montagem da série anterior (ou da última vez) com um toque. Não aparece em placas nem em série com etapas.
 */
export function CargaExtraDaSerie({ numero, aberto, cargaKg, cargaExtra, anterior, aoAbrir, aoFechar, aoMudar }: {
  numero: number;
  aberto: boolean;
  /** A carga de agora (kg): vira a base ao abrir. */
  cargaKg: number | null;
  cargaExtra: CargaExtra | null;
  /** Montagem para repetir com um toque (série anterior de hoje ou a mesma série da última vez). */
  anterior: CargaExtra | null;
  aoAbrir: () => void;
  aoFechar: () => void;
  aoMudar: (m: MudancaDaCargaExtra) => void;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const inicial = (): { base: Componente; adicional: Componente } => cargaExtra
    ? { base: { ...cargaExtra.base }, adicional: { ...cargaExtra.adicional } }
    : { base: { valor: kgParaTela(cargaKg, unidade), unidade }, adicional: { valor: null, unidade } };
  const [montagem, setMontagem] = useState(inicial);
  const [textoInvalido, setTextoInvalido] = useState(false);

  if (!aberto) {
    return (
      <View style={estilos.botao}>
        <Botao rotulo="Adicionar carga extra" rotuloAcessivel={`Adicionar carga extra na série ${numero}`} tipo="fantasma" tamanho="pequeno" Icone={Plus}
          aoTocar={() => { setMontagem(inicial()); aoAbrir(); }} />
      </View>
    );
  }

  const mudar = (proxima: { base: Componente; adicional: Componente }) => {
    setMontagem(proxima);
    const m = mudancaDaMontagem(proxima.base, proxima.adicional);
    if (m) aoMudar(m);
  };
  const completa = montagem.base.valor != null && montagem.adicional.valor != null
    ? { base: { valor: montagem.base.valor, unidade: montagem.base.unidade }, adicional: { valor: montagem.adicional.valor, unidade: montagem.adicional.unidade } }
    : null;
  const erro = textoInvalido ? 'Use só números na base e no adicional.' : completa ? erroDaCargaExtra(completa) : null;
  const repetir = anterior && (!cargaExtra || textoDaCargaExtra(anterior) !== textoDaCargaExtra(cargaExtra)) ? anterior : null;
  const remover = () => {
    const base = montagem.base.valor;
    aoMudar({ carga: base == null ? null : telaParaKg(base, montagem.base.unidade), cargaExtra: null });
    aoFechar();
  };
  const linha = (chave: 'base' | 'adicional', rotulo: string) => {
    const c = montagem[chave];
    return (
      <View style={estilos.linha}>
        <View style={estilos.campo}>
          <CampoNumericoGrande
            rotulo={rotulo}
            rotuloAcessivel={`${rotulo} da série ${numero}, em ${nomeDaUnidade(c.unidade)}`}
            sufixo={c.unidade}
            mascara={mascaraDaCarga(c.unidade)}
            valor={c.valor}
            aoMudar={(v) => mudar({ ...montagem, [chave]: { ...c, valor: v } })}
            aoValidade={(v) => setTextoInvalido(!v)}
            placeholder="—"
          />
        </View>
        <Escolha<UnidadeDeCarga> compacta descricao={`Unidade d${chave === 'base' ? 'a base' : 'o adicional'} da série ${numero}`} opcoes={UNIDADES} valor={c.unidade}
          aoMudar={(u) => mudar({ ...montagem, [chave]: { ...c, unidade: u } })} />
      </View>
    );
  };
  return (
    <View testID={`carga-extra-${numero}`} style={[estilos.bloco, { borderColor: cores.divisor }]}>
      <Texto variante="bloco" nivel={3}>Carga extra</Texto>
      {linha('base', 'Base')}
      {linha('adicional', 'Adicional')}
      {erro ? <MensagemDeErro erro={erro} /> : null}
      <View style={estilos.acoes}>
        {repetir ? (
          <Botao rotulo={`Usar ${textoDaCargaExtra(repetir)}`} rotuloAcessivel={`Usar a montagem ${textoDaCargaExtra(repetir)} na série ${numero}`} tipo="fantasma" tamanho="pequeno" Icone={Repeat}
            aoTocar={() => mudar({ base: { ...repetir.base }, adicional: { ...repetir.adicional } })} />
        ) : null}
        <Botao rotulo="Remover carga extra" rotuloAcessivel={`Remover carga extra da série ${numero}`} tipo="fantasma" tamanho="pequeno" Icone={X} aoTocar={remover} />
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
