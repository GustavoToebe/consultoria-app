import { router, useLocalSearchParams } from 'expo-router';
import { Eye } from 'lucide-react-native';
import { useState } from 'react';

import type { ConteudoDieta, ConteudoTreino } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { normalizarTreino } from '../../dominio/editorTreino';
import { tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { LARGURA_EDITOR } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { AvisoDeLeitura } from '../mobilidade/MobilidadeSomenteLeitura';
import { metadadosDoModelo } from '../planejamento/modelos';
import { useNomeDoAluno } from './FaixaDoPlano';
import { FolhaVerComoAluno, type PreviaDoPlano } from './FolhaVerComoAluno';
import { trilhaDoPlano } from './trilha';
import { usePlanoEditor } from './usePlanoEditor';

const DESCRICAO = {
  treino: 'O treino do aluno como está no rascunho. O aluno só vê o que foi publicado.',
  dieta: 'A dieta do aluno como está no rascunho. O aluno só vê o que foi publicado.',
} as const;

/**
 * Treino ou dieta do aluno para quem tem `*_LER` sem `*_ALTERAR` (rotas `/treinador/treinos/[id]` e `/treinador/dietas/[id]`,
 * R1130-C26): o resumo do rascunho e "Ver como o aluno vê" (a mesma prévia do editor), sem nenhum controle de escrita. A
 * API recusa a escrita de qualquer forma.
 */
export function PlanoSomenteLeitura({ tipo }: { tipo: 'treino' | 'dieta' }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const editor = usePlanoEditor<ConteudoTreino | ConteudoDieta>(tipo, id, tipo === 'treino' ? normalizarTreino : normalizarDieta);
  const nomeDoAluno = useNomeDoAluno(editor.estado?.plano.alunoId);
  const [previa, setPrevia] = useState<PreviaDoPlano | null>(null);
  const estado = editor.estado;
  const titulo = tituloDoPlanoDoAluno(tipo, nomeDoAluno);
  if (!estado) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho titulo={titulo} voltar="/treinador/alunos" />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }
  const abrirPrevia = () => setPrevia(tipo === 'treino'
    ? { tipo: 'treino', estado: { ...estado, conteudo: estado.conteudo as ConteudoTreino } }
    : { tipo: 'dieta', estado: { ...estado, conteudo: estado.conteudo as ConteudoDieta } });
  return (
    <Tela bordas={['top']} largura={LARGURA_EDITOR}>
      <Cabecalho titulo={titulo} subtitulo={estado.plano.titulo} descricao={DESCRICAO[tipo]}
        trilha={trilhaDoPlano(false, estado.plano.alunoId, titulo)} voltar={`/treinador/alunos/${estado.plano.alunoId}`} />
      <AvisoDeLeitura oQue="este plano" />
      <Cartao titulo="Resumo">
        <Texto numerico>{metadadosDoModelo(tipo === 'treino' ? 'PLANO_TREINO' : 'PLANO_DIETA', estado.conteudo)}</Texto>
        {estado.inicio || estado.fim ? <Texto variante="suave" numerico>{`${estado.inicio || '—'} a ${estado.fim || '—'}`}</Texto> : null}
        <Botao rotulo="Ver como o aluno vê" tipo="secundario" Icone={Eye} aoTocar={abrirPrevia} />
      </Cartao>
      {previa ? <FolhaVerComoAluno previa={previa} aoFechar={() => setPrevia(null)} /> : null}
    </Tela>
  );
}
