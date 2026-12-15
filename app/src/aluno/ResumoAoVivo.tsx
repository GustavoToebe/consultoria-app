import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Sessao } from '../api/tipos';
import { duracaoDoTreino } from '../dominio/conclusaoDoTreino';
import { somarDias } from '../dominio/formatos';
import { configDoTreino } from '../dominio/metodologia';
import { duracaoDaFaixa, duracaoFalada, seriesMarcadas, textoDaDuracaoAoVivo, textoDoVolumeAoVivo, volumeDaSessao, type RegistroDoVolume } from '../dominio/treinoAoVivo';
import { useAluno } from '../offline/AlunoProvider';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { DicaDeTexto } from '../ui/DicaDeTexto';
import { useEmPrevia } from '../ui/emPrevia';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';

export const AJUDA_DO_VOLUME = 'Volume = carga × repetições das séries de trabalho feitas. Aquecimento, feeder e exercícios sem carga não entram.';

interface Props {
  versaoId: string;
  /** A sessão como vale no dia (`diaDe`: a alternativa no lugar do principal), para o volume seguir o exercício feito. */
  sessao: Pick<Sessao, 'uid' | 'exercicios'>;
  data: string;
  hoje: string;
  registroDe: (serieUid: string) => RegistroDoVolume | undefined;
}

/**
 * Resumo do treino ao vivo, fixo abaixo do cabeçalho da execução (lista do dia e cada exercício): Duração, Volume e Séries.
 * A duração é sempre agora − início ("Começar treino" ou a 1ª série marcada; `duracaoDaFaixa`), nunca um contador: segundo
 * plano, tela bloqueada e app reaberto dão o mesmo número. O relógio de 1 s mora aqui para só esta linha redesenhar. O
 * volume e as séries (todas as marcadas, D9) saem de `dominio/treinoAoVivo` e mudam a cada ✓ e a cada carga editada numa
 * série feita (o registro é regravado). Concluído (ou outro dia), a duração declarada. Só com "Concluir treino" ligado.
 */
export function ResumoAoVivo(props: Props) {
  // "Ver como o aluno": sem o aparelho do aluno, o resumo de quem ainda não começou (nada é lido nem gravado).
  return useEmPrevia() ? <FaixaDoResumo {...props} duracao={null} metodologia={null} /> : <ResumoDoAluno {...props} />;
}

function ResumoDoAluno(props: Props) {
  const { pacote } = useAluno();
  const duracao = useDuracaoAoVivo(props.versaoId, props.sessao.uid, props.data, props.hoje);
  // A metodologia da versão do treino diz quais tipos são aquecimento e preparação, que ficam fora do volume (como `useSessaoDoDia`).
  const treino = pacote?.pacote.treino;
  const metodologia = treino ? configDoTreino(treino.conteudo, pacote.pacote.configuracao ?? { arredondamentoKg: 0.5, tipoTrabalho: 'WS' }).metodologia : null;
  return <FaixaDoResumo {...props} duracao={duracao} metodologia={metodologia} />;
}

function FaixaDoResumo({ sessao, registroDe, duracao, metodologia }: Props & { duracao: number | null; metodologia: Parameters<typeof volumeDaSessao>[2] }) {
  const { retornoHabilitado } = useSessao();
  const unidade = useUnidadeDeCarga();
  const { cores } = useTema();
  if (!retornoHabilitado) return null;
  const volume = textoDoVolumeAoVivo(volumeDaSessao(sessao, registroDe, metodologia), unidade);
  const series = seriesMarcadas(sessao, registroDe, metodologia);
  const itens = [
    { rotulo: 'Duração', valor: textoDaDuracaoAoVivo(duracao), falado: duracao === null ? 'Duração do treino: ainda não começou' : `Duração do treino: ${duracaoFalada(duracao)}`, tempo: true },
    { rotulo: 'Volume', valor: volume, falado: `Volume: ${volume === '—' ? 'sem carga registrada' : volume}`, tempo: false },
    { rotulo: 'Séries', valor: String(series), falado: `${series} ${series === 1 ? 'série feita' : 'séries feitas'}`, tempo: false },
  ];
  return (
    <View style={estilos.faixa} accessibilityRole="summary" accessibilityLabel="Resumo do treino" testID="resumo-ao-vivo">
      {itens.map((i) => (
        // O relógio não é região viva: o leitor de tela lê o valor (em minutos) quando o foco chega, sem anunciar cada segundo.
        <View key={i.rotulo} style={estilos.item} accessible accessibilityLabel={i.falado}>
          <Texto variante="pequeno" numberOfLines={1}>{i.rotulo}</Texto>
          <Texto numerico numberOfLines={1} style={[estilos.valor, i.tempo && duracao !== null ? { fontFamily: fontes.monoSemi, color: cores.acao } : { color: cores.texto }]}>
            {i.valor}
          </Texto>
        </View>
      ))}
      <DicaDeTexto rotulo="Como o volume é contado" texto={AJUDA_DO_VOLUME} />
    </View>
  );
}

/**
 * Segundos do treino agora (a mesma conta no resumo e na barra do treino em andamento): agora − início ("Começar treino"
 * ou a 1ª série), ou a duração declarada se já concluído; `null` sem início. O relógio de 1 s mora em quem usa, só enquanto
 * conta (hoje ou a véspera, com início e sem conclusão), então a tela de fora não redesenha. Só com "Concluir treino" ligado.
 */
export function useDuracaoAoVivo(versaoId: string, sessaoUid: string, data: string, hoje: string): number | null {
  const { retornoHabilitado } = useSessao();
  const { inicioDoTreino, sessaoConcluidaDe } = useAluno();
  const [agora, setAgora] = useState(() => Date.now());
  const inicio = retornoHabilitado ? inicioDoTreino(versaoId, sessaoUid, data) : null;
  const conclusao = retornoHabilitado ? sessaoConcluidaDe(versaoId, sessaoUid, data) : null;
  // O início recém-gravado pode ser posterior ao último tique: conta a partir dele (0:00), não "—", até o próximo segundo.
  const instante = Math.max(agora, (inicio && Date.parse(inicio)) || 0);
  const contando = retornoHabilitado && !!inicio && !conclusao?.concluida && (data === hoje || data === somarDias(hoje, -1));
  useEffect(() => {
    if (!contando) return;
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [contando]);
  return duracaoDaFaixa({
    concluida: conclusao?.concluida ? conclusao : null,
    data,
    hoje,
    contada: duracaoDoTreino(inicio, new Date(instante)),
  }).segundos;
}

const estilos = StyleSheet.create({
  faixa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  item: { flex: 1, minWidth: 0, gap: 2 },
  valor: { fontFamily: fontes.semi, fontSize: 18, lineHeight: 24 },
});
