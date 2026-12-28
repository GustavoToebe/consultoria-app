import { router } from 'expo-router';
import { Check, Circle, SquareArrowOutUpRight, TimerOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { aluno as buscarAluno } from '../../api/rotas';
import { treinoAoVivoDoAluno, type AlunoTreinando, type TreinoAoVivoDetalhe } from '../../api/treinoAoVivo';
import { FORA_DO_AO_VIVO, SEM_ATUALIZACAO, textoDasSeries, textoDoUltimoSinal } from '../../dominio/treinandoAgora';
import { textoDaDuracaoAoVivo, textoDoVolumeAoVivo } from '../../dominio/treinoAoVivo';
import { numeroDaCarga, type UnidadeDeCarga } from '../../dominio/unidadeDeCarga';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { useCarregar } from '../../ui/useCarregar';
import { BotoesDeContato } from '../DadosDoAluno';
import { useCarregarAoVivo } from './useCarregarAoVivo';

/**
 * Detalhe do "Treinando agora": duração, séries, volume e a sequência das séries (atualiza a cada 30 s), com o contato da ficha
 * (copiar ou abrir o WhatsApp sem texto; nada é enviado sozinho). Sem fotos nem observações do aluno.
 */
export function FolhaTreinoAoVivo({ quem, aoFechar }: { quem: AlunoTreinando | null; aoFechar: () => void }) {
  return quem ? <Aberta quem={quem} aoFechar={aoFechar} /> : null;
}

function Aberta({ quem, aoFechar }: { quem: AlunoTreinando; aoFechar: () => void }) {
  const { alunoId, nome } = quem;
  const unidade = useUnidadeDeCarga();
  const r = useCarregarAoVivo(`ao-vivo:${alunoId}`, () => treinoAoVivoDoAluno(alunoId));
  const ficha = useCarregar(`ao-vivo:contato:${alunoId}`, () => buscarAluno(alunoId));
  const treino = r.dados?.treino;
  return (
    <Folha visivel lateral detalhe titulo={nome} subtitulo={treino?.sessao ?? quem.sessao} aoFechar={aoFechar}
      rodape={<Botao rotulo="Abrir ficha" tipo="secundario" Icone={SquareArrowOutUpRight}
        aoTocar={() => { aoFechar(); router.push(`/treinador/alunos/${alunoId}`); }} />}>
      <View style={estilos.corpo}>
        {r.semAtualizacao ? <Alerta tom="atencao" texto={SEM_ATUALIZACAO} /> : null}
        {r.dados === undefined ? (
          r.erro ? <MensagemErro texto="O treino não carregou." erro={r.erro} tentarDeNovo={r.recarregar} /> : <Esqueleto texto="Carregando o treino" cartoes={2} />
        ) : treino ? <Treino treino={treino} unidade={unidade} /> : <Vazio Icone={TimerOff} texto={FORA_DO_AO_VIVO} />}
        {ficha.dados && (ficha.dados.telefone || ficha.dados.email) ? (
          <View style={estilos.contato}>
            <Texto variante="bloco">Contato</Texto>
            {ficha.dados.telefone ? (
              <View style={estilos.linha}>
                <Texto numerico style={estilos.flex}>{ficha.dados.telefone}</Texto>
                <BotoesDeContato tipo="telefone" valor={ficha.dados.telefone} nome={nome} />
              </View>
            ) : null}
            {ficha.dados.email ? (
              <View style={estilos.linha}>
                <Texto style={estilos.flex}>{ficha.dados.email}</Texto>
                <BotoesDeContato tipo="email" valor={ficha.dados.email} nome={nome} />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </Folha>
  );
}

function Treino({ treino, unidade }: { treino: TreinoAoVivoDetalhe; unidade: UnidadeDeCarga }) {
  const { cores } = useTema();
  const numeros = [
    ['Duração', textoDaDuracaoAoVivo(treino.duracaoSegundos)],
    ['Séries', textoDasSeries(treino.seriesFeitas, treino.seriesTotal)],
    ['Volume de trabalho', textoDoVolumeAoVivo(treino.volumeKg === null ? null : { valor: treino.volumeKg, completo: true }, unidade)],
  ] as const;
  return (
    <>
      <View style={estilos.linha}>
        <Texto variante="suave" numerico style={estilos.flex}>Último sinal {textoDoUltimoSinal(treino.atualizadoHaSegundos)}</Texto>
        {treino.atrasado ? <Selo texto="Atrasado" tipo="atencao" /> : null}
      </View>
      <View style={[estilos.numeros, { borderColor: cores.divisor }]}>
        {numeros.map(([rotulo, valor]) => (
          <View key={rotulo} style={estilos.numero} accessible accessibilityLabel={`${rotulo}: ${valor}`}>
            <Texto variante="pequeno">{rotulo}</Texto>
            <Texto variante="bloco" numerico>{valor}</Texto>
          </View>
        ))}
      </View>
      {treino.exercicios.map((e, i) => (
        <View key={i} style={estilos.exercicio}>
          <View style={estilos.linha}>
            <Texto variante="bloco" style={estilos.flex}>{e.nome}</Texto>
            {e.atual ? <Selo texto="Agora" pilula /> : null}
          </View>
          <View role="list" aria-label={`Séries de ${e.nome}`}>
            {e.series.map((s, n) => {
              const feito = s.carga === null && s.repeticoes === null ? 'Feita'
                : `${s.carga === null ? '—' : `${numeroDaCarga(s.carga, unidade)} ${unidade}`} × ${s.repeticoes ?? '—'}`;
              const Icone = s.feita ? Check : Circle;
              return (
                <View key={n} role="listitem" style={[estilos.serie, { borderColor: cores.divisor }]} accessible
                  accessibilityLabel={`Série ${n + 1}, ${s.tipo}: ${s.feita ? feito : 'por fazer'}`}>
                  <Icone size={16} color={s.feita ? cores.sucesso : cores.textoSuave} aria-hidden />
                  <Texto variante="suave" style={estilos.flex}>{n + 1}. {s.tipo}</Texto>
                  <Texto variante={s.feita ? 'corpo' : 'suave'} numerico>{s.feita ? feito : 'Por fazer'}</Texto>
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  flex: { flex: 1, minWidth: 0 },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2), borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: espaco(1.5) },
  numero: { flexGrow: 1, flexBasis: 100, gap: 2 },
  exercicio: { gap: espaco(0.5) },
  serie: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(0.75), borderTopWidth: 1 },
  contato: { gap: espaco(0.5) },
});
