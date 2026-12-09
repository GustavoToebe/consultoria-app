import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Atualizacao } from '../api/tipos';
import { dataDaAtualizacaoDaPasta, seloDaAtualizacaoDaPasta } from '../dominio/atualizacao';
import { SEM_DADO } from '../dominio/formatos';
import { ArrowLeftRight } from 'lucide-react-native';
import { ALVO_TOQUE, espaco } from '../tema/tokens';
import type { GatilhoDaEscolha } from '../ui/EscolhaSuspensa';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Selo } from '../ui/Selo';
import { Esqueleto } from '../ui/Esqueleto';
import { Texto } from '../ui/Texto';
import { ICONE_DO_SELO } from './iconesDosSelos';

type Gatilho = GatilhoDaEscolha & { ocupado: boolean };

/**
 * Fecho do período na folha da pasta, logo abaixo das ações. Cabeçalho: o título e o selo do estado em pílula (aguardando
 * envio, enviada para revisar, revisada; o neutro também, para não parecer texto solto, 08/12). Corpo: "Data" (com quanto
 * falta) e "Questionário" (o nome, "o mesmo do aluno" quando a pasta não tem o seu, e o "Trocar questionário" secundário ao
 * lado), uma vez só, numa grade de rótulo fixo e linhas de 44. A ação vem por estado: enviada → "Revisar atualização"
 * (`destaque`: principal da folha); revisada → "Ver atualização"; ainda não enviada → "Ver questionário do período" (a
 * tela abre o questionário e o prescrito, sem respostas). `seletor` é o questionário do período (bloco F): com o
 * `gatilho` vira o "Trocar questionário"; sem atualização registrada fica sozinho, como campo.
 */
export function AtualizacaoDaPasta({atualizacao,carregando,aoAbrir,destaque=false,herdaDoAluno,seletor}:{atualizacao:Atualizacao|null;carregando:boolean;aoAbrir:(a:Atualizacao)=>void;destaque?:boolean;herdaDoAluno:boolean;seletor:(gatilho?:(g:Gatilho)=>ReactNode)=>ReactNode}) {
  const registrada = !carregando && atualizacao?.dataAtualizacao ? atualizacao : null;
  const selo = registrada ? seloDaAtualizacaoDaPasta(registrada) : null;
  if (!registrada) {
    return (
      <Cartao titulo="Atualização do período">
        {carregando ? <Esqueleto texto="Carregando atualização" cartoes={1} /> : <Texto variante="suave">Nenhuma atualização registrada nesta pasta.</Texto>}
        {seletor()}
      </Cartao>
    );
  }
  const enviada = registrada.fase === 'ENVIADA';
  const revisada = registrada.fase === 'REVISADA';
  return (
    <Cartao titulo="Atualização do período" acoes={selo ? <Selo texto={selo.texto} tipo={selo.tipo} Icone={ICONE_DO_SELO[selo.tipo]} pilula /> : undefined}>
      <View style={estilos.dados}>
        <Linha rotulo="Data"><Texto numerico>{dataDaAtualizacaoDaPasta(registrada)}</Texto></Linha>
        <Linha rotulo="Questionário">
          <Texto style={estilos.encolhe}>{registrada.questionarioNome ?? SEM_DADO}{herdaDoAluno ? <Texto variante="suave"> (o mesmo do aluno)</Texto> : null}</Texto>
          {seletor((g) => <Botao rotulo="Trocar questionário" rotuloAcessivel="Trocar questionário deste período" tipo="secundario" Icone={ArrowLeftRight} aoTocar={g.abrir} carregando={g.ocupado} />)}
        </Linha>
        {registrada.feedback ? <Linha rotulo="Feedback"><Texto>{registrada.feedback.naoLido ? 'Enviado · o aluno ainda não leu' : 'Enviado · lido pelo aluno'}</Texto></Linha> : null}
      </View>
      <View style={estilos.acao}>
        <Botao rotulo={enviada ? 'Revisar atualização' : revisada ? 'Ver atualização' : 'Ver questionário do período'}
          tipo={enviada && destaque ? 'primario' : 'secundario'} aoTocar={() => aoAbrir(registrada)} />
      </View>
    </Cartao>
  );
}

/** Rótulo pequeno à esquerda (largura fixa, os valores alinham) e o valor; toda linha tem a altura do alvo de toque (a do botão). */
function Linha({rotulo,children}:{rotulo:string;children:ReactNode}) {
  return (
    <View style={estilos.linha}>
      <View style={estilos.rotulo}><Texto variante="pequeno">{rotulo}</Texto></View>
      <View style={estilos.valor}>{children}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  dados: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE },
  rotulo: { width: espaco(12) },
  valor: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  encolhe: { flexShrink: 1 },
  acao: { flexDirection: 'row' },
});
