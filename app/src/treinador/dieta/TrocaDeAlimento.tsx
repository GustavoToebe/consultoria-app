import { Palette, Scale, Soup, TriangleAlert } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ItemDieta } from '../../api/tipos';
import { SEM_DADO, numeroParaTela } from '../../dominio/formatos';
import { textoDaQuantidade } from '../../dominio/medidaCaseira';
import {
  AVISO_COZIDO_POR_CRU, AVISO_CRU_E_COZIDO, AVISO_CRU_POR_COZIDO, bloqueioDoItem, DICAS_DO_MANTER, diferencaNaTela, OPCOES_DE_MANTER,
  quantidadeDaTroca, textoDaDiferencaDeKcal, tomDaDiferenca, type Manter, type Troca,
} from '../../dominio/trocaPorEquivalencia';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { comIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { kcalNaTela, MACROS, MarcaDoMacro } from '../../ui/ValoresDaDieta';

const ITENS_DO_MANTER = comIcones(DICAS_DO_MANTER, [Scale, Palette, Soup] as const);

const numero = (v: number | null | undefined) => (v == null ? SEM_DADO : numeroParaTela(v, 0));

/** O "Manter: Calorias | Carboidrato | Proteína | Gordura | Quantidade", o mesmo na troca e no substituto. */
export function SeletorDoManter({ item, manter, aoMudar }: { item: ItemDieta; manter: Manter; aoMudar: (m: Manter) => void }) {
  const { cores } = useTema();
  return (
    <View style={estilos.manter}>
      <View style={estilos.rotuloDoManter}>
        <Texto variante="rotulo" cor={cores.texto}>Manter</Texto>
        <DicaDeTexto rotulo="Como funciona o Manter" texto={DICAS_DO_MANTER.join(' ')} itens={ITENS_DO_MANTER} />
      </View>
      <Escolha compacta descricao="Manter" valor={manter} aoMudar={aoMudar}
        opcoes={OPCOES_DE_MANTER.map((o) => ({ ...o, desabilitada: !!bloqueioDoItem(item, o.valor), motivo: bloqueioDoItem(item, o.valor) ?? undefined }))} />
    </View>
  );
}

/**
 * O topo do "Trocar alimento" (17/12): o cartão do item de hoje ("No lugar de: …") e o "Manter" (segmentado, com o ⓘ das três
 * regras) lado a lado e, na tela estreita, um embaixo do outro. Vai na `faixa` da folha: fica fixo enquanto a lista rola.
 * `substituto` (18/12, "Adicionar substituto"): o mesmo topo, com "Substitutos de:".
 */
export function TopoDaTroca({ item, manter, aoMudar, substituto = false }: { item: ItemDieta; manter: Manter; aoMudar: (m: Manter) => void; substituto?: boolean }) {
  const { cores } = useTema();
  const quantidade = textoDaQuantidade(item);
  const valores = [quantidade, `${numero(item.kcal)} kcal`, ...MACROS.map((m) => `${m.curto} ${numero(item[m.chave])}`)].join(' · ');
  return (
    <View style={estilos.topo}>
      <View style={[estilos.referencia, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]} role="group" aria-label={substituto ? 'Item que ganha os substitutos' : 'Item que será trocado'}>
        <Texto variante="pequeno" cor={cores.textoSuave}>{substituto ? 'Substitutos de:' : 'No lugar de:'}</Texto>
        <Texto style={estilos.nomeDaReferencia} numberOfLines={2}>{item.nome}</Texto>
        <Texto variante="pequeno" numerico>{valores}</Texto>
      </View>
      <SeletorDoManter item={item} manter={manter} aoMudar={aoMudar} />
    </View>
  );
}

/** Os avisos de cru e cozido viram uma frase só; os outros (3 vezes, 1 kg) seguem como estão. */
const avisosDoCartao = (avisos: readonly string[]) =>
  [...new Set(avisos.map((a) => (a === AVISO_COZIDO_POR_CRU || a === AVISO_CRU_POR_COZIDO ? AVISO_CRU_E_COZIDO : a)))];

/**
 * O cartão do candidato na troca (17/12): ícone, nome e selos na primeira linha; a quantidade grande com as kcal ao lado; os
 * chips P, C e G com a diferença (▲ vermelho acima de +10 g, ▼ verde abaixo de −10 g, neutro no meio) e a diferença de calorias;
 * o aviso âmbar quando há. `ativa` (a linha apontada pelo teclado ou pelo mouse, a que o Enter escolhe) ganha a borda de destaque.
 */
export function CartaoDoCandidato({ nome, icone, selos, troca, ativa, aviso }: {
  nome: string; icone: ReactNode; selos: readonly string[]; troca: Troca; ativa: boolean;
  /** O alerta de alérgeno do candidato. */
  aviso?: ReactNode;
}) {
  const { cores } = useTema();
  const kcal = textoDaDiferencaDeKcal(troca.diferenca.kcal);
  return (
    <View style={[estilos.cartao, { borderColor: ativa ? cores.texto : 'transparent', backgroundColor: ativa ? cores.superficie2 : 'transparent' }]}>
      {icone}
      <View style={estilos.corpo}>
        <View style={estilos.linhaDoNome}>
          <Texto style={estilos.nome}>{nome}</Texto>
          {selos.map((s) => <Selo key={s} texto={s} tipo="neutro" />)}
        </View>
        {aviso}
        {troca.bloqueio ? <Texto variante="pequeno">{troca.bloqueio}</Texto> : (
          <>
            <View style={estilos.destaque}>
              <Texto numerico style={estilos.quantidade}>{quantidadeDaTroca(troca)}</Texto>
              <Texto numerico variante="pequeno" cor={cores.textoSuave}>{`${kcalNaTela(troca.valores.kcal)} kcal`}</Texto>
            </View>
            <View style={estilos.chips}>
              {MACROS.map(({ chave, curto, cor }) => {
                const valor = troca.diferenca[chave];
                const tom = tomDaDiferenca(valor);
                const corDoTom = tom === 'neutro' ? cores.texto : cores[tom];
                return (
                  <View key={chave} style={[estilos.chip, { borderColor: tom === 'neutro' ? cores.divisor : corDoTom }]}>
                    <MarcaDoMacro cor={cor} />
                    <Texto variante="pequeno" numerico cor={corDoTom} style={tom === 'neutro' ? undefined : estilos.chipComTom}>{`${curto} ${diferencaNaTela(valor)}`}</Texto>
                    {tom === 'neutro' ? null : <Texto variante="pequeno" cor={corDoTom} aria-hidden style={estilos.seta}>{tom === 'perigo' ? '▲' : '▼'}</Texto>}
                  </View>
                );
              })}
              {kcal ? <Texto variante="pequeno" numerico cor={cores.textoSuave}>{kcal}</Texto> : null}
            </View>
            {avisosDoCartao(troca.avisos).map((aviso) => (
              <View key={aviso} role="note" style={[estilos.aviso, { backgroundColor: cores.atencaoSuave, borderColor: cores.atencao }]}>
                <TriangleAlert size={16} color={cores.atencao} strokeWidth={2} aria-hidden />
                <Texto variante="pequeno" cor={cores.texto} style={estilos.textoDoAviso}>{aviso}</Texto>
              </View>
            ))}
          </>
        )}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: espaco(2), rowGap: espaco(1.5) },
  referencia: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.25) },
  nomeDaReferencia: { fontFamily: fontes.semi },
  manter: { flexShrink: 1, maxWidth: '100%', gap: espaco(0.5) },
  rotuloDoManter: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  cartao: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), borderWidth: 2, borderRadius: RAIO, padding: espaco(1.5) },
  corpo: { flex: 1, minWidth: 0, gap: espaco(1) },
  linhaDoNome: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  nome: { fontFamily: fontes.semi, flexShrink: 1 },
  destaque: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1), rowGap: espaco(0.25) },
  quantidade: { fontFamily: fontes.negrito, fontSize: 20, lineHeight: 26 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.75) },
  chip: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1), paddingVertical: espaco(0.25) },
  chipComTom: { fontFamily: fontes.semi },
  seta: { fontSize: 10 },
  aviso: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.25), paddingVertical: espaco(0.75) },
  textoDoAviso: { flex: 1, minWidth: 0 },
});
