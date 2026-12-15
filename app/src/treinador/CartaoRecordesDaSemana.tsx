import { router } from 'expo-router';
import { Medal } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { recordesDaSemana, recordesDaSemanaDoAluno } from '../api/rotas';
import { dataRelativa } from '../dominio/datasRelativas';
import { textoDaSerieComRecorde, textoDoTotalDeRecordes } from '../dominio/retornoDoTreinador';
import { espaco } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { LinhaDaLista, ListaDeLinhas } from '../ui/LinhaDaLista';
import { useDestaques } from '../ui/NumeroDeDestaque';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { useCarregarDaFicha } from './cacheDaFicha';

/** Linhas no Início (o resto fica no total). */
const NO_INICIO = 5;

/**
 * "Recordes da semana" (Engajamento 0.5, P3): séries simples dos últimos 7 dias que bateram recorde pessoal, pela mesma
 * regra do aluno, calculadas no servidor. No Início (`meus` segue o filtro Todos/Meus; some sem recorde, como os
 * contadores) cada linha abre a ficha; na ficha (`alunoId`), as do aluno, com o vazio do padrão dos cartões (ícone e texto,
 * 11/12) e `esticar` (o último de uma pilha do Acompanhamento: cresce até a base, o vazio no meio da sobra). Quem renderiza
 * confere `REGISTRO_LER` e a chave do retorno.
 */
export function CartaoRecordesDaSemana(p: { alunoId: string; meus?: never; style?: object; esticar?: boolean } | { alunoId?: never; meus: boolean; style?: object; esticar?: never }) {
  // Recorde é medida, em violeta (`cores-de-destaque.md`, D6), a mesma do cartão Recordes do Início; o texto diz o que é.
  const violeta = useDestaques().violeta.cor;
  const unidade = useUnidadeDeCarga();
  const doAluno = !!p.alunoId;
  const { dados, erro, recarregar } = useCarregarDaFicha(doAluno ? `recordes-semana:${p.alunoId}` : `recordes-semana:${p.meus ? 'meus' : 'todos'}`,
    () => (doAluno ? recordesDaSemanaDoAluno(p.alunoId!) : recordesDaSemana(!!p.meus)));
  if (!doAluno && (!dados || dados.total === 0) && !erro) return null;
  const series = doAluno ? (dados?.series ?? []) : (dados?.series ?? []).slice(0, NO_INICIO);
  const medalha = <View style={estilos.medalha}><Medal size={20} color={violeta} aria-hidden /></View>;
  // Só na ficha (no Início o cartão some sem recorde): a frase uma vez só, no corpo (antes "0 séries…" e "Nenhum recorde…" repetiam).
  const vazio = doAluno && dados?.total === 0;
  return (
    <Cartao titulo="Recordes da semana" descricao={!dados ? 'Últimos 7 dias.' : vazio ? undefined : textoDoTotalDeRecordes(dados.total)}
      style={[p.style, p.esticar ? estilos.esticar : null]} preencher={p.esticar}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados === undefined && !erro ? <Esqueleto cartoes={1} /> : null}
      {series.length ? (
        <ListaDeLinhas>
          {series.map((s, i) =>
            doAluno ? (
              <LinhaDaLista key={`${s.data}:${s.exercicioId}:${i}`} titulo={textoDaSerieComRecorde(s, unidade)} metadados={dataRelativa(s.data)} inicio={medalha} />
            ) : (
              <LinhaDaLista key={`${s.alunoId}:${s.data}:${s.exercicioId}:${i}`} titulo={s.alunoNome} descricao={textoDaSerieComRecorde(s, unidade)}
                metadados={dataRelativa(s.data)} inicio={medalha} href={`/treinador/alunos/${s.alunoId}?aba=acompanhamento`}
                aoAbrir={() => router.push(`/treinador/alunos/${s.alunoId}?aba=acompanhamento`)}
                rotulo={`Abrir ${s.alunoNome}: ${textoDaSerieComRecorde(s, unidade)}, ${dataRelativa(s.data)}`} />
            ),
          )}
        </ListaDeLinhas>
      ) : null}
      {vazio ? (
        <View style={p.esticar ? estilos.noMeio : undefined}><Vazio Icone={Medal} texto="Nenhum recorde nos últimos 7 dias." /></View>
      ) : null}
      {!doAluno && dados && dados.total > series.length ? (
        <Texto variante="pequeno">E mais {dados.total - series.length}. Veja cada aluno na ficha.</Texto>
      ) : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  medalha: { width: 28, alignItems: 'center', justifyContent: 'center', gap: espaco(0.5) },
  esticar: { flexGrow: 1 },
  // Esticado, o corpo ocupa a sobra e o vazio fica no meio dela (como a Anamnese e os Contratos).
  noMeio: { flexGrow: 1, justifyContent: 'center' },
});
