import { Apple, UtensilsCrossed } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta } from '../../api/tipos';
import { itensSemValorNoTotal, textoDaAgua } from '../../dominio/dieta';
import { dataParaTela } from '../../dominio/formatos';
import { diasSemVariacao, secoesDaDieta, textoDosDiasCurtos } from '../../dominio/variacoesDaDieta';
import { espaco, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Vazio } from '../../ui/Estados';
import { AbasDasOpcoes } from '../../ui/MarcadorDeOpcao';
import { Texto } from '../../ui/Texto';
import { TituloComContagens } from '../plano/SeloContagem';
import { ComplementosEmLeitura } from './ComplementosEmLeitura';
import { RefeicaoEmLeitura } from './RefeicaoEmLeitura';
import { TotalDoDia } from './TotalDoDia';

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * A dieta só para ler (visualização da dieta do aluno e dos modelos de dieta e de refeição, Frente 4 passo 4), na ordem do
 * editor: o cartão do plano (o que a "Configuração do plano" guarda, "—" no que falta), as variações por dia em abas (a
 * mesma faixa do editor, sem "+ Nova variação"), o "Total do dia" da variação aberta, as refeições abertas uma embaixo da
 * outra (cada uma com as opções em abas e os alimentos) e os complementos. O modelo de uma refeição (`unica`) tem só a
 * refeição, como no editor. Só mostra o que veio da API: os Outros (medicação e ergogênicos) entram só pela `outros` de
 * quem pode vê-los (R2), e nada é completado pela biblioteca.
 */
export function DietaEmLeitura({ conteudo: c, titulo, dados, unica = false, outros }: {
  conteudo: ConteudoDieta;
  /** Título do primeiro cartão: "Plano" (do aluno) ou "Modelo". */
  titulo: 'Plano' | 'Modelo';
  /** Linhas do cartão do plano que só quem chama conhece (período do plano do aluno, descrição do modelo), antes das da dieta. */
  dados: [string, string][];
  /** Modelo de uma refeição: sem variações, total do dia nem complementos. */
  unica?: boolean;
  /** Medicação e ergogênicos de quem pode vê-los (lista da API); nulo, o cartão "Outros" não existe. */
  outros: NonNullable<ConteudoDieta['ergogenicos']> | null;
}) {
  const secoes = secoesDaDieta(c);
  const [abertaUid, setAbertaUid] = useState<string | null>(null);
  const secao = secoes.find((s) => s.uid === abertaUid) ?? secoes[0];
  const refs = secao.refeicoes;
  const descobertos = diasSemVariacao(c);
  const linhas: [string, string][] = unica ? dados : [
    ...dados,
    ['Objetivo', c.objetivo?.trim() || '—'],
    ...(c.dataInicio ? [['Data de início', dataParaTela(c.dataInicio)] as [string, string]] : []),
    ['Profissional', c.profissional?.trim() || '—'],
    ['Água por dia', textoDaAgua(c.aguaLitros) ?? '—'],
    ['Semana', c.variacoes.length === 0 ? 'Mesma dieta todos os dias' : contar(c.variacoes.length, 'variação por dia', 'variações por dia')],
  ];
  // O "Por refeição" e o "Mostrar o primeiro" só rolam até a refeição: aqui todas já estão abertas.
  const total = <TotalDoDia refeicoes={refs} rotulo={secao.rotulo} semValor={itensSemValorNoTotal(refs)} aoAbrirRefeicao={() => undefined} />;
  const itens = refs.reduce((n, r) => n + r.opcoes.reduce((m, o) => m + o.itens.length, 0), 0);

  return (
    <>
      {linhas.length ? (
        <Cartao titulo={titulo}>
          <View style={estilos.dados}>
            {linhas.map(([rotulo, valor]) => (
              <View key={rotulo} style={rotulo === 'Descrição' ? estilos.dadoLargo : estilos.dado}>
                <Texto variante="rotulo">{rotulo}</Texto>
                <Texto numerico={rotulo !== 'Descrição' && rotulo !== 'Objetivo'} style={estilos.leitura}>{valor}</Texto>
              </View>
            ))}
          </View>
        </Cartao>
      ) : null}

      {!unica && c.variacoes.length ? (
        <View style={estilos.variacoes}>
          <AbasDasOpcoes rotulo="Variações da dieta" aberta={secao.uid ?? ''} aoAbrir={setAbertaUid}
            abas={secoes.map((s, i) => {
              const nome = s.rotulo?.trim() || 'Variação sem nome';
              const dias = textoDosDiasCurtos(s.dias);
              return {
                valor: s.uid ?? '', letra: String(i + 1), titulo: nome, rotuloAcessivel: `${nome}, ${dias}`,
                detalhe: <Texto variante="suave" numberOfLines={1}>· {dias}</Texto>,
              };
            })} />
          {descobertos.length ? <Texto variante="pequeno">{`Sem dieta marcada: ${textoDosDiasCurtos(descobertos)}.`}</Texto> : null}
        </View>
      ) : null}

      {/* Sempre abaixo do plano: ao lado, o plano esticava até a altura do total e sobrava vazio dentro dele. */}
      {!unica && refs.length > 0 ? total : null}

      {unica ? null : (
        <TituloComContagens titulo="Refeições" contagens={[
          { texto: contar(refs.length, 'refeição', 'refeições'), Icone: UtensilsCrossed, cor: 'AZUL' },
          { texto: contar(itens, 'item', 'itens'), Icone: Apple, cor: 'CIANO' },
        ]} />
      )}
      {refs.length === 0 ? (
        <Vazio titulo="Sem refeições" texto={secao.rotulo ? 'Esta variação ainda não tem refeições.' : unica ? 'Este modelo ainda não tem a refeição.' : 'Esta dieta ainda não tem refeições.'} />
      ) : (
        <View style={estilos.refeicoes}>
          {refs.map((r, i) => <RefeicaoEmLeitura key={r.uid} refeicao={r} posicao={i} />)}
        </View>
      )}

      {unica ? null : <ComplementosEmLeitura conteudo={c} outros={outros} />}
    </>
  );
}

const estilos = StyleSheet.create({
  dados: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(4), rowGap: espaco(2) },
  dado: { gap: 2, minWidth: 160 },
  // A descrição do modelo é texto corrido: ocupa a linha toda, na medida de leitura.
  dadoLargo: { gap: 2, flexBasis: '100%' },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  variacoes: { gap: espaco(1) },
  // Uma refeição por linha: lado a lado, a mais curta esticava até a altura da vizinha e sobrava vazio dentro dela.
  refeicoes: { gap: espaco(2) },
});
