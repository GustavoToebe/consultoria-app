import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { versaoPlano } from '../../api/rotas';
import type { ConteudoDieta, Receita } from '../../api/tipos';
import { rotuloDaPasta, subtituloVisivel } from '../../dominio/cabecalhoDoEditor';
import { normalizarDieta } from '../../dominio/dieta';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { periodoCurto } from '../../dominio/periodoCurto';
import { PERMISSOES_DO_PLANO, rotaDoEditor, rotaDoEditorDoModelo } from '../../dominio/permissoes';
import { SUBTITULO_DO_MODELO, tituloDoModelo, tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { LARGURA_EDITOR } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { FolhaPdfDieta } from '../../ui/FolhaPdfDieta';
import { Tela } from '../../ui/Tela';
import { gerarPdfDoPlano } from '../gerarPdf';
import { useNomeDoAluno } from '../plano/FaixaDoPlano';
import { TelaDaVisualizacao, visibilidadeDoEstado } from '../plano/TelaDaVisualizacao';
import { trilhaDoPlano } from '../plano/trilha';
import { usePlanoEditor } from '../plano/usePlanoEditor';
import { useVoltarParaAPasta } from '../plano/VoltarParaAPasta';
import { DietaEmLeitura } from './DietaEmLeitura';

/**
 * Visualização da dieta do aluno (rota `/treinador/dietas/[id]`, Frente 4 passo 4): o rascunho atual (D10) inteiro, só para
 * ler, para quem só vê e para quem edita. "Editar" (só com `DIETA_ALTERAR`) leva ao `…/editar`; "Ver como o aluno" mostra o
 * que ele recebe. O PDF abre a mesma folha do editor (Simples ou Detalhado, variações) sobre a versão publicada ou, nunca
 * publicado, sobre o rascunho carregado, e baixa sem salvar nada (R1: o editor salva antes; aqui não há o que salvar).
 * Outros (medicação e ergogênicos) só com `ERGOGENICO_LER` e só a lista que a API mandou (R2).
 */
export function VisualizacaoDaDieta() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const editor = usePlanoEditor<ConteudoDieta>('dieta', id, normalizarDieta);
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const nomeDoAluno = useNomeDoAluno(editor.estado?.plano.alunoId);
  const pasta = useVoltarParaAPasta(editor.estado?.plano.alunoId ?? '', editor.estado?.plano.pastaId);
  // A folha do PDF e o conteúdo dela (nulo enquanto a versão publicada chega: a folha mostra o esqueleto).
  const [folhaPdf, setFolhaPdf] = useState(false);
  const [conteudoPdf, setConteudoPdf] = useState<ConteudoDieta | null>(null);
  const titulo = tituloDoPlanoDoAluno('dieta', nomeDoAluno);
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
  const abrirPdf = async () => {
    setFolhaPdf(true);
    if (p.versaoPublicada === 0) return setConteudoPdf(estado.conteudo);
    setConteudoPdf(null);
    versaoPlano<unknown>('dieta', p.id, p.versaoPublicada)
      .then((v) => setConteudoPdf(normalizarDieta(v.conteudo)))
      .catch((erro: unknown) => { setFolhaPdf(false); avisar(textoDoErro(erro), 'perigo'); });
  };
  return (
    <TelaDaVisualizacao
      colunas
      cabecalho={{
        titulo,
        subtitulo: subtituloVisivel(titulo, p.titulo),
        descricao: 'A dieta como está agora no rascunho, só para ler. O aluno só vê o que foi publicado: use "Ver como o aluno" para conferir.',
        trilha: trilhaDoPlano(false, p.alunoId, titulo, pasta ? { rotulo: rotuloDaPasta({ inicio: p.inicio, fim: p.fim }), href: pasta.href, aoTocar: pasta.voltar } : undefined),
        voltar: pasta?.href ?? `/treinador/alunos/${p.alunoId}`,
        aoVoltar: pasta?.voltar,
      }}
      visibilidade={visibilidadeDoEstado(estado)}
      previa={() => ({ tipo: 'dieta', estado })}
      pdf={{ versao: p.versaoPublicada, gerar: abrirPdf }}
      editar={pode(PERMISSOES_DO_PLANO.dieta.alterar) ? rotaDoEditor('dieta', id) : null}>
      <DietaEmLeitura conteudo={estado.conteudo} titulo="Plano" dados={[['Período', periodoCurto(p, hojeEmBrasilia()) || '—']]}
        outros={pode('ERGOGENICO_LER') ? estado.conteudo.ergogenicos : null} />
      <FolhaPdfDieta visivel={folhaPdf} aoFechar={() => setFolhaPdf(false)} conteudo={conteudoPdf}
        versao={p.versaoPublicada > 0 ? p.versaoPublicada : null}
        aoBaixar={(lista, variacaoUid) => gerarPdfDoPlano('dieta', p, estado.conteudo, lista, undefined, variacaoUid)} />
    </TelaDaVisualizacao>
  );
}

/**
 * Visualização do modelo de dieta ou de refeição do Planejamento (rota `/treinador/planejamento/modelo/[id]`, Frente 4
 * passo 4): o molde salvo inteiro, só para ler. "Editar" só com `MODELO_ALTERAR`; "Ver como o aluno" mostra a dieta (ou só
 * a refeição) como o aluno a receberia. Modelo não tem PDF nem o que o aluno vê, e nunca leva Outros.
 */
export function VisualizacaoDoModeloDeDieta({ receita: r }: { receita: Receita }) {
  const { pode } = useSessao();
  const unica = r.tipo === 'REFEICAO';
  const tipo = tituloDoModelo(r.tipo);
  const conteudo = normalizarDieta(r.conteudo);
  const nome = r.nome.trim() || tipo;
  return (
    <TelaDaVisualizacao
      colunas={!unica}
      cabecalho={{
        titulo: nome,
        subtitulo: subtituloVisivel(nome, SUBTITULO_DO_MODELO),
        descricao: 'O molde que a equipe reaproveita, só para ler: aplicar a um aluno cria uma cópia sem ligação com o modelo.',
        trilha: trilhaDoPlano(true, null, tipo),
        voltar: '/treinador/planejamento',
      }}
      previa={() => ({ tipo: 'dieta', estado: { plano: { id: r.id, versaoPublicada: 0 }, titulo: r.nome, inicio: '', fim: '', conteudo }, refeicao: unica })}
      editar={pode('MODELO_ALTERAR') ? rotaDoEditorDoModelo(r.id) : null}>
      <DietaEmLeitura conteudo={conteudo} titulo="Modelo" unica={unica} dados={[['Descrição', r.descricao?.trim() || '—']]} outros={null} />
    </TelaDaVisualizacao>
  );
}
