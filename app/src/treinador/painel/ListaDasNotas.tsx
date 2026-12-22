import { CheckCheck } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AvisoDeNotaNoTreino } from '../../api/avisosDeNota';
import { linhaDaNota, notasVistas, PERIODO_DAS_NOTAS, rotuloDaVista, secoesDasNotas, textoDaContagem, VAZIO_DAS_NOTAS } from '../../dominio/avisosDeNota';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { Grade } from '../../ui/Grade';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { GrupoDaNota } from './GrupoDaNota';

type Filtro = 'dor' | 'vistas';
const FILTROS = [{ valor: 'dor' as const, rotulo: 'Só dor' }, { valor: 'vistas' as const, rotulo: 'Mostrar vistas' }];

/**
 * A lista inteira das notas para ver, na `Folha` do bloco: o trecho de cada nota (com "Ver nota inteira" nas cortadas), os grupos
 * "Precisa de atenção" (menciona dor) e "Outras notas", o filtro "Só dor", "Marcar todas como vistas" (com confirmação curta, só
 * para o que está na tela) e, em "Mostrar vistas", o histórico de quem viu e quando ("Vista por Saraiva · hoje 15:02"). O estado
 * de visto vale para a equipe toda.
 */
export function ListaDasNotas({ avisos, hoje, contagem, abrindo, aoAbrir, aoMarcar, aoMarcarTodas, podeMarcar }: {
  avisos: readonly AvisoDeNotaNoTreino[];
  hoje: string;
  /** Texto da contagem de `contagemDasNotas` ("29", "50+"). */
  contagem: string;
  abrindo: string | null;
  aoAbrir: (chave: string) => void;
  aoMarcar: (chaves: string[]) => void;
  aoMarcarTodas: (chaves: string[]) => void;
  /** Com `REGISTRO_REAGIR`: sem ela não há "Marcar como vista" nem "Marcar todas". */
  podeMarcar: boolean;
}) {
  const { cores } = useTema();
  const [filtros, setFiltros] = useState<Filtro[]>([]);
  const [confirmando, setConfirmando] = useState(false);
  const soDor = filtros.includes('dor');
  const secoes = useMemo(() => secoesDasNotas(avisos, hoje)
    .map((s) => ({ ...s, grupos: soDor ? s.grupos.filter((g) => g.dor) : s.grupos })).filter((s) => s.grupos.length), [avisos, hoje, soDor]);
  const aVer = secoes.flatMap((s) => s.grupos.flatMap((g) => g.notas.map((n) => n.chave)));
  const vistas = useMemo(() => (filtros.includes('vistas') ? notasVistas(avisos) : []), [avisos, filtros]);
  return (
    <View style={estilos.corpo}>
      <Texto variante="suave" numerico>{`${textoDaContagem(contagem)} · ${PERIODO_DAS_NOTAS}`}</Texto>
      <ChipsMultiplos<Filtro> rotulo="Filtros das notas" rotuloVisivel={false} opcoes={FILTROS} marcados={filtros} aoMudar={setFiltros} />
      {podeMarcar ? (
        <Botao tipo="secundario" Icone={CheckCheck} rotulo="Marcar todas como vistas" desabilitado={!aVer.length}
          motivo={aVer.length ? undefined : 'Não há nota para marcar.'} aoTocar={() => setConfirmando(true)} style={estilos.todas} />
      ) : null}
      {secoes.length ? secoes.map((s) => (
        <View key={s.chave} style={estilos.secao}>
          <Texto variante="rotulo" nivel={3}>{`${s.titulo} (${s.grupos.reduce((n, g) => n + g.notas.length, 0)})`}</Texto>
          <View role="list">
            <Grade gap={espaco(1)} alinhar="inicio">
              {s.grupos.map((g) => <GrupoDaNota key={g.chave} grupo={g} modo="modal" abrindo={abrindo} aoAbrir={aoAbrir} aoMarcar={aoMarcar} podeMarcar={podeMarcar} />)}
            </Grade>
          </View>
        </View>
      )) : <Texto variante="suave">{soDor ? 'Nenhuma nota com dor para ver.' : VAZIO_DAS_NOTAS}</Texto>}
      {vistas.length ? (
        <View style={estilos.secao}>
          <Texto variante="rotulo" nivel={3}>{`Já vistas (${vistas.length})`}</Texto>
          <View role="list" style={estilos.historico}>
            {vistas.map((a) => {
              const l = linhaDaNota(a, hoje);
              return (
                <View key={a.id} role="listitem" style={[estilos.vista, { borderColor: cores.divisor }]}>
                  <Texto variante="bloco" numberOfLines={1}>{`${l.alunoNome} · ${l.exercicio}`}</Texto>
                  <Texto variante="pequeno" numerico>{rotuloDaVista(a.vistoPorNome, a.vistoEm!, hoje)}</Texto>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
      <PainelConfirmacao visivel={confirmando} titulo="Marcar todas como vistas?"
        mensagem={`${aVer.length === 1 ? 'A nota sai' : `As ${aVer.length} notas saem`} da lista para a equipe toda. Dá para desfazer logo depois.`}
        rotuloConfirmar="Marcar todas" aoCancelar={() => setConfirmando(false)}
        aoConfirmar={() => {
          setConfirmando(false);
          aoMarcarTodas(aVer);
        }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
  todas: { alignSelf: 'flex-start' },
  secao: { gap: espaco(1) },
  historico: { gap: 0 },
  vista: { borderTopWidth: 1, paddingVertical: espaco(0.75), gap: 2 },
});
