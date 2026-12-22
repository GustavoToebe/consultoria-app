import { FileText, UserX } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { InscricaoDetalhe } from '../../api/inscricoesTipos';
import { dataHoraParaTela } from '../../dominio/formatos';
import {
  INTERESSES,
  type LinhaDaResposta,
  linhasDoQueEscreveu,
  MODALIDADES_DESEJADAS,
  ORIGENS_INFORMADAS,
  PREVISOES,
  rotuloDaOrigem,
  rotuloOpcional,
  secoesDasRespostas,
} from '../../dominio/inscricoes';
import { planoEscolhidoNaPagina } from '../../dominio/planosDaInscricao';
import { rotuloDoSexo } from '../../dominio/sexo';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { comIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';

/** Há o que mostrar na aba Inscrição: o cadastro à mão sempre tem (objetivo e origem); o do link, só se a página perguntou algo. */
export const temRespostas = (dados: InscricaoDetalhe) => dados.origemCadastro === 'MANUAL' || secoesDaPagina(dados).length > 0;

function secoesDaPagina(dados: InscricaoDetalhe) {
  // Plano da lista ou o texto de "Outro" da página completa (V116).
  const planoDaPagina = planoEscolhidoNaPagina(dados);
  const quais = linhasDoQueEscreveu(dados, planoDaPagina);
  const linha = (id: string, pergunta: string, resposta: string | null): LinhaDaResposta =>
    (resposta === null ? { id, pergunta, estado: 'semResposta', resposta: 'Não respondeu' } : { id, pergunta, estado: 'respondida', resposta });
  const fixas: LinhaDaResposta[] = [
    ...(quais.sexo ? [linha('sexo', 'Sexo', dados.sexo ? rotuloDoSexo(dados.sexo) : null)] : []),
    ...(quais.objetivo ? [linha('objetivo', 'Objetivo', dados.objetivo)] : []),
    ...(planoDaPagina ? [linha('plano', 'Plano escolhido na página', planoDaPagina)] : []),
    // A "Observação" deixou de ser campo fixo (virou pergunta do treinador); só as inscrições de antes a têm.
    ...(dados.observacao ? [linha('observacao', 'Observação', dados.observacao)] : []),
    ...(quais.interesse ? [linha('interesse', 'O que procura', opcional(rotuloOpcional(INTERESSES, dados.interesse)))] : []),
    ...(quais.modalidade ? [linha('modalidade', 'Acompanhamento', opcional(rotuloOpcional(MODALIDADES_DESEJADAS, dados.modalidadeDesejada)))] : []),
    ...(quais.previsao ? [linha('previsao', 'Quando quer começar', opcional(rotuloOpcional(PREVISOES, dados.previsaoInicio)))] : []),
    ...(quais.origem ? [linha('origem', 'Como conheceu', dados.origemInformada || dados.origemLink
      ? `${rotuloOpcional(ORIGENS_INFORMADAS, dados.origemInformada)}${dados.origemLink ? ` · Link: ${dados.origemLink}` : ''}` : null)] : []),
    ...(dados.indicadoPorAluno ? [linha('indicadoPorAluno', 'Indicado por', dados.indicadoPorAluno)] : []),
    ...(dados.indicadoPor ? [linha('indicadoPor', 'Informado pela pessoa, não conferido', dados.indicadoPor)] : []),
    ...(quais.ciencia ? [linha('ciencia', 'Ciência do texto da consultoria',
      dados.cienciaEm ? `Marcada em ${dataHoraParaTela(dados.cienciaEm)}` : 'Não marcada')] : []),
  ];
  return [
    ...(fixas.length ? [{ titulo: 'O que a pessoa escreveu', linhas: fixas }] : []),
    ...(dados.respostas ? secoesDasRespostas(dados.respostas.modelo, dados.respostas.respostas) : []),
  ];
}

/**
 * O que a pessoa respondeu na página, só leitura: os campos fixos que o formulário perguntou ("Sobre a pessoa") e as
 * perguntas do treinador, na versão respondida, uma seção por grupo com a pergunta à esquerda e a resposta à direita.
 * Campo que o formulário não perguntou não aparece; pergunta sem resposta diz "Não respondeu". O aceite não copia nada
 * disto para o cadastro (o ⓘ do título diz). `null` = nada para mostrar. No cadastro à mão ninguém respondeu a página:
 * ficam o objetivo e a origem que a equipe anotou.
 */
export function RespostasDaInscricao({ dados }: { dados: InscricaoDetalhe }) {
  if (dados.origemCadastro === 'MANUAL') {
    return (
      <Cartao titulo="Cadastro manual" nivel={3}>
        <CampoLeitura rotulo="Objetivo" valor={dados.objetivo} />
        <CampoLeitura rotulo="Origem" valor={rotuloDaOrigem(dados.origem)} />
      </Cartao>
    );
  }
  const secoes = secoesDaPagina(dados);
  if (!secoes.length) return null;
  const versao = dados.respostas?.questionarioVersaoNumero;
  // Duas ideias (a versão e o aceite) viram lista com ícones no ⓘ; sem versão, fica a frase do aceite.
  const sobre = [...(versao ? [`Versão ${versao} das perguntas.`] : []), 'Não vão para o cadastro do aluno no aceite.'];
  return (
    <Cartao titulo="Respostas às perguntas da página" nivel={3}
      aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre as respostas" texto={sobre.join(' ')}
        itens={versao ? comIcones(sobre as [string, string], [FileText, UserX]) : undefined} />}>
      {secoes.map((s, i) => (
        <View key={`${i}:${s.titulo}`} style={estilos.secao}>
          {s.titulo ? <Texto variante="secao">{s.titulo}</Texto> : null}
          {s.linhas.map((l) => <Linha key={l.id} linha={l} />)}
        </View>
      ))}
    </Cartao>
  );
}

/** "—" de um rótulo opcional vira "Não respondeu" (a pessoa podia responder e não respondeu). */
const opcional = (texto: string) => (texto === '—' ? null : texto);

function Linha({ linha }: { linha: LinhaDaResposta }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.linha, { borderTopColor: cores.divisor }]}>
      <Texto variante="suave" style={estilos.pergunta}>{linha.pergunta}</Texto>
      {linha.estado === 'respondida'
        ? <Texto selectable style={estilos.resposta}>{linha.resposta}</Texto>
        : <Texto variante="suave" style={estilos.resposta}>{linha.resposta}</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: 0 },
  // Pergunta à esquerda e resposta à direita; em largura curta a resposta desce para baixo da pergunta.
  linha: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: 2, paddingVertical: espaco(1), borderTopWidth: StyleSheet.hairlineWidth },
  pergunta: { flexGrow: 1, flexBasis: 160, minWidth: 0 },
  resposta: { flexGrow: 1.4, flexBasis: 200, minWidth: 0 },
});
