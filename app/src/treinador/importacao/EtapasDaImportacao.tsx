import { Check } from 'lucide-react-native';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { plural } from '../../dominio/formatos';
import { ETAPAS_DA_IMPORTACAO, type NumeroDaEtapa, type SituacaoDaEtapa } from '../../dominio/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

const TOTAL = ETAPAS_DA_IMPORTACAO.length;
const ESTADO = { concluida: 'concluída', atual: 'etapa atual', pendente: 'pendente' } as const;
/** "Etapa 3 de 5: Conferir termos e dúvidas, etapa atual, 2 pendências": o nome do botão de cada etapa. */
export const nomeDaEtapa = (n: number, s: SituacaoDaEtapa) =>
  `Etapa ${n} de ${TOTAL}: ${ETAPAS_DA_IMPORTACAO[n - 1].titulo}, ${ESTADO[s.estado]}${s.pendencias ? `, ${plural(s.pendencias, 'pendência', 'pendências')}` : ''}`;

/** Círculo da etapa: a atual cheia na cor de ação; a concluída com ✓ verde; a pendente só com o contorno. Só desenho. */
function Marcador({ n, s }: { n: number; s: SituacaoDaEtapa['estado'] }) {
  const { cores, fatorTexto } = useTema();
  const borda = s === 'atual' ? cores.acao : s === 'concluida' ? cores.sucesso : cores.bordaCampo;
  const fundo = s === 'atual' ? cores.acao : s === 'concluida' ? cores.sucessoSuave : 'transparent';
  return (
    <View aria-hidden style={[estilos.circulo, { borderColor: borda, backgroundColor: fundo }]}>
      {s === 'concluida'
        ? <Check size={14} color={cores.sucesso} strokeWidth={3} />
        : <Texto style={[estilos.numero, { fontSize: 12 / fatorTexto, lineHeight: 16 / fatorTexto, color: s === 'atual' ? cores.sobreAcao : cores.textoSuave }]}>{String(n)}</Texto>}
    </View>
  );
}

/**
 * Trilha das etapas no topo da página (10/12, no lugar da coluna lateral que grudava ao rolar): as cinco etapas numa linha,
 * ligadas por um fio que ocupa a largura toda. Da faixa normal em diante cada etapa mostra o nome e as pendências; no
 * celular (`compacta`), os números e o nome só da atual (a linha nunca quebra: é o nome que encolhe). A atual vai na cor de
 * ação, a concluída com ✓ verde; vermelho nunca (é só erro). Cada etapa é um botão que rola até a seção dela
 * (`aoEscolher`); a atual leva `aria-current="step"`.
 */
export function LinhaDasEtapas({ situacoes, compacta, aoEscolher }: {
  situacoes: readonly SituacaoDaEtapa[];
  compacta: boolean;
  aoEscolher: (n: NumeroDaEtapa) => void;
}) {
  const { cores } = useTema();
  return (
    <View role="list" aria-label="Etapas da importação" style={estilos.linha}>
      {ETAPAS_DA_IMPORTACAO.map((e, i) => {
        const n = (i + 1) as NumeroDaEtapa;
        const s = situacoes[i];
        const atual = s.estado === 'atual';
        const comNome = !compacta || atual;
        return (
          <Fragment key={e.titulo}>
            {i > 0 && !compacta ? <View aria-hidden style={[estilos.fio, { backgroundColor: cores.divisor }]} /> : null}
            <View role="listitem" {...(atual ? { 'aria-current': 'step' as const } : {})} style={compacta && !atual ? estilos.item : estilos.itemQueEncolhe}>
              <Pressable accessibilityRole="button" accessibilityLabel={nomeDaEtapa(n, s)} onPress={() => aoEscolher(n)}
                style={(estado) => [estilos.botao, { backgroundColor: sobre(estado) ? cores.superficie2 : 'transparent' }]}>
                <Marcador n={n} s={s.estado} />
                {comNome ? (
                  <Texto aria-hidden variante="bloco" numberOfLines={compacta ? 2 : 1} cor={atual ? cores.acao : s.estado === 'pendente' ? cores.textoSuave : cores.texto}
                    style={[estilos.nome, atual && estilos.nomeAtual]}>
                    {e.titulo}
                  </Texto>
                ) : null}
                {!compacta && s.pendencias ? <View aria-hidden><Selo texto={String(s.pendencias)} tipo="atencao" /></View> : null}
              </Pressable>
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // O fio ocupa a sobra entre as etapas: a trilha vai de uma borda à outra, sem faixa vazia.
  fio: { flex: 1, minWidth: espaco(2), height: 1 },
  item: { flexShrink: 0 },
  // Na largura apertada o nome encolhe com reticências (o nome inteiro está no botão), nunca a linha quebra.
  itemQueEncolhe: { flexShrink: 1, minWidth: 0 },
  botao: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), borderRadius: RAIO_CONTROLE },
  circulo: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fontes.semi },
  nome: { flexShrink: 1 },
  nomeAtual: { fontFamily: fontes.semi },
});
