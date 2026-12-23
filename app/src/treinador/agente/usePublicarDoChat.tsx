import type { Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { textoDoResultado, type ResultadoDoItem } from '../../dominio/editorDaPasta';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useAgente } from './agente';
import { publicarRascunho } from './rascunhoNaTela';
import { useIrPara } from './useIrPara';

type Problemas = Extract<ResultadoDoItem, { tipo: 'avisos' | 'erros' }>;

/**
 * O Publicar dos cartões do assistente: pergunta antes, mostra os avisos e os erros do validador e só então publica, pela rota
 * comum. `versao`: publica só o rascunho que o cartão mostrou; mudou depois, `conflito` fica verdadeiro e nada é publicado.
 */
export function usePublicarDoChat({ tipo, planoId, mensagemId, versao, destino, nestaTela, pergunta }: {
  tipo: 'treino' | 'dieta'; planoId: string; mensagemId: string; versao?: number; destino: string; nestaTela: boolean; pergunta: string;
}): { perguntar: () => void; conflito: boolean; painel: ReactNode } {
  const agente = useAgente()!;
  const { avisar } = useAviso();
  const irPara = useIrPara();
  const [passo, setPasso] = useState<'perguntar' | 'enviando' | 'conflito' | Problemas | null>(null);
  const resultado = passo && typeof passo === 'object' ? passo : null;
  const problemas = resultado?.tipo === 'avisos' ? resultado.avisos : resultado?.erros ?? [];
  const comErros = resultado?.tipo === 'erros';

  const publicar = async (confirmarAvisos: boolean) => {
    setPasso('enviando');
    const r = await publicarRascunho(tipo, planoId, confirmarAvisos, { mensagemId, versao }).catch((e: unknown): ResultadoDoItem => ({ tipo: 'falha', mensagem: textoDoErro(e) }));
    if (r.tipo === 'avisos' || r.tipo === 'erros') {
      setPasso(r);
      return;
    }
    if (r.tipo === 'conflito' && versao !== undefined) {
      setPasso('conflito');
      return;
    }
    setPasso(null);
    if (r.tipo === 'publicado') agente.marcarPublicado(planoId);
    avisar(textoDoResultado(r), r.tipo === 'publicado' ? 'sucesso' : 'perigo');
  };
  const confirmar = () => {
    if (!comErros) {
      void publicar(resultado !== null);
      return;
    }
    setPasso(null);
    if (!nestaTela) irPara(destino as Href);
  };

  return {
    perguntar: () => setPasso('perguntar'),
    conflito: passo === 'conflito',
    painel: (
      <PainelConfirmacao visivel={passo !== null && passo !== 'conflito'} titulo={comErros ? 'Corrija antes de publicar' : `Publicar ${tipo}?`}
        mensagem={comErros ? 'O rascunho tem erros que impedem a publicação:' : resultado ? 'O rascunho tem avisos. Confira antes de publicar:' : pergunta}
        rotuloConfirmar={comErros ? (nestaTela ? 'Entendi' : 'Abrir rascunho') : resultado ? 'Publicar mesmo assim' : `Publicar ${tipo}`}
        carregando={passo === 'enviando'} aoCancelar={() => setPasso(null)} aoConfirmar={confirmar}>
        {problemas.length ? (
          <View role="list" style={estilos.problemas}>
            {problemas.slice(0, 5).map((p, i) => <Texto key={i} role="listitem">• {p.mensagem}</Texto>)}
            {problemas.length > 5 ? <Texto variante="suave">E mais {problemas.length - 5}, no editor.</Texto> : null}
          </View>
        ) : null}
      </PainelConfirmacao>
    ),
  };
}

const estilos = StyleSheet.create({ problemas: { gap: espaco(1) } });
