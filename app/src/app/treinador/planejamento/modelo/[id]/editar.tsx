import { LARGURA_LISTA } from '../../../../../tema/tokens';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { receita } from '../../../../../api/rotas';
import EditorDeDieta from '../../../../../treinador/dieta/EditorDeDieta';
import { EditorDoModeloDeMobilidade } from '../../../../../treinador/mobilidade/EditorDoModeloDeMobilidade';
import { EditorModelo } from '../../../../../treinador/planejamento/EditorModelo';
import EditorDeTreino from '../../../../../treinador/treino/EditorDeTreino';
import { Cabecalho } from '../../../../../ui/Cabecalho';
import { Esqueleto } from '../../../../../ui/Esqueleto';
import { MensagemErro } from '../../../../../ui/Estados';
import { textoDoErro } from '../../../../../ui/erros';
import { Tela } from '../../../../../ui/Tela';
import { useCarregar } from '../../../../../ui/useCarregar';

/** Editor do modelo, em qualquer tipo: a guarda pede `MODELO_ALTERAR`; quem só vê é levado à visualização (`../[id]`, D4). */
export default function EditarModelo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const carga = useCarregar(`modelo:${id}`, () => receita(id));
  // O editor remonta a cada versão salva (a chave leva a versão); a hora do último salvamento mora aqui para sobreviver.
  const [salvo, setSalvo] = useState<{ id: string; quando: Date } | null>(null);
  if (!carga.dados) return <Tela bordas={['top']} largura={LARGURA_LISTA}><Cabecalho titulo="Modelo" voltar="/treinador/planejamento" />{carga.erro ? <MensagemErro texto={textoDoErro(carga.erro)} tentarDeNovo={carga.recarregar} /> : <Esqueleto />}</Tela>;
  if (carga.dados.tipo === 'PLANO_TREINO' || carga.dados.tipo === 'SESSAO_TREINO') return <EditorDeTreino key={id} modelo unica={carga.dados.tipo === 'SESSAO_TREINO'} receita={carga.dados} />;
  if (carga.dados.tipo === 'PLANO_DIETA' || carga.dados.tipo === 'REFEICAO') return <EditorDeDieta key={id} modelo unica={carga.dados.tipo === 'REFEICAO'} receita={carga.dados} />;
  if (carga.dados.tipo === 'MOBILIDADE') return <EditorDoModeloDeMobilidade key={`${id}:${carga.dados.versao}`} receita={carga.dados} aoRecarregar={carga.recarregar}
    salvoAs={salvo?.id === id ? salvo.quando : null} aoSalvar={(quando) => setSalvo({ id, quando })} />;
  return <EditorModelo key={`${id}:${carga.dados.versao}`} receita={carga.dados} aoRecarregar={carga.recarregar}
    salvoAs={salvo?.id === id ? salvo.quando : null} aoSalvar={(quando) => setSalvo({ id, quando })} />;
}
