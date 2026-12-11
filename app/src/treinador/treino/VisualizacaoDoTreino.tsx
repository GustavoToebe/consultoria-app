import { router, useLocalSearchParams } from 'expo-router';

import { listarExercicios } from '../../api/rotas';
import type { ConteudoTreino } from '../../api/tipos';
import { rotuloDaPasta, subtituloVisivel } from '../../dominio/cabecalhoDoEditor';
import { normalizarTreino } from '../../dominio/editorTreino';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { periodoCurto } from '../../dominio/periodoCurto';
import { PERMISSOES_DO_PLANO, rotaDoEditor } from '../../dominio/permissoes';
import { tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { LARGURA_EDITOR } from '../../tema/tokens';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { gerarPdfDoPlano } from '../gerarPdf';
import { useNomeDoAluno } from '../plano/FaixaDoPlano';
import { TelaDaVisualizacao, visibilidadeDoEstado } from '../plano/TelaDaVisualizacao';
import { trilhaDoPlano } from '../plano/trilha';
import { usePlanoEditor } from '../plano/usePlanoEditor';
import { useVoltarParaAPasta } from '../plano/VoltarParaAPasta';
import { TreinoEmLeitura } from './TreinoEmLeitura';

/**
 * Visualização do treino do aluno (rota `/treinador/treinos/[id]`, Frente 4 passo 2): o rascunho atual (D10) inteiro, só
 * para ler, para quem só vê e para quem edita. "Editar" (só com `TREINO_ALTERAR`) leva ao `…/editar`; "Ver como o aluno"
 * mostra o que ele recebe; o PDF sai da versão publicada ou, nunca publicado, do rascunho carregado, sem salvar (R1).
 */
export function VisualizacaoDoTreino() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const editor = usePlanoEditor<ConteudoTreino>('treino', id, normalizarTreino);
  const { pode } = useSessao();
  const unidade = useUnidadeDeCarga();
  const nomeDoAluno = useNomeDoAluno(editor.estado?.plano.alunoId);
  const pasta = useVoltarParaAPasta(editor.estado?.plano.alunoId ?? '', editor.estado?.plano.pastaId);
  // Grupo muscular da biblioteca, só para quem pode lê-la (sem a permissão, a linha e o resumo ficam sem o grupo).
  const biblioteca = useCarregar(pode('BIBLIOTECA_LER') ? 'biblioteca-exercicios' : null, () => listarExercicios());
  const grupos = new Map((biblioteca.dados ?? []).map((x) => [x.id, x.grupoMuscular ?? null]));
  const titulo = tituloDoPlanoDoAluno('treino', nomeDoAluno);
  const estado = editor.estado;
  if (!estado) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho titulo={titulo} voltar="/treinador/alunos" />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }
  const p = estado.plano;
  return (
    <TelaDaVisualizacao
      colunas
      cabecalho={{
        titulo,
        subtitulo: subtituloVisivel(titulo, p.titulo),
        descricao: 'O treino como está agora no rascunho, só para ler. O aluno só vê o que foi publicado: use "Ver como o aluno" para conferir.',
        trilha: trilhaDoPlano(false, p.alunoId, titulo, pasta ? { rotulo: rotuloDaPasta({ inicio: p.inicio, fim: p.fim }), href: pasta.href, aoTocar: pasta.voltar } : undefined),
        voltar: pasta?.href ?? `/treinador/alunos/${p.alunoId}`,
        aoVoltar: pasta?.voltar,
      }}
      visibilidade={visibilidadeDoEstado(estado)}
      previa={() => ({ tipo: 'treino', estado })}
      pdf={{ versao: p.versaoPublicada, gerar: () => gerarPdfDoPlano('treino', p, estado.conteudo, undefined, unidade) }}
      editar={pode(PERMISSOES_DO_PLANO.treino.alterar) ? rotaDoEditor('treino', id) : null}>
      <TreinoEmLeitura conteudo={estado.conteudo} periodo={periodoCurto(p, hojeEmBrasilia()) ?? ''}
        grupoMuscular={(e) => (e.exercicioId ? grupos.get(e.exercicioId) ?? null : null)} />
    </TelaDaVisualizacao>
  );
}
