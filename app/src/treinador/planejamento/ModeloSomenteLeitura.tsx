import { router } from 'expo-router';
import { Eye, Pencil } from 'lucide-react-native';
import { useState } from 'react';

import type { ConteudoDieta, ConteudoPastaModelo, ConteudoTreino, Receita } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { normalizarTreino } from '../../dominio/editorTreino';
import { normalizarMobilidade } from '../../dominio/mobilidade';
import { rotaDoEditorDoModelo } from '../../dominio/permissoes';
import { tituloDoModelo } from '../../dominio/planoDoAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { LARGURA_EDITOR } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { AvisoDeLeitura, MobilidadeEmLeitura } from '../mobilidade/MobilidadeSomenteLeitura';
import { FolhaVerComoAluno, type PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { metadadosDoModelo } from './modelos';

/** A prévia do aluno sobre o modelo salvo: sem período nem versão publicada (o modelo não tem). */
function previaDoModelo(r: Receita): PreviaDoPlano | null {
  const base = { plano: { id: r.id, versaoPublicada: 0 }, titulo: r.nome, inicio: '', fim: '' };
  if (r.tipo === 'PLANO_TREINO' || r.tipo === 'SESSAO_TREINO') return { tipo: 'treino', estado: { ...base, conteudo: normalizarTreino(r.conteudo) as ConteudoTreino } };
  if (r.tipo === 'PLANO_DIETA' || r.tipo === 'REFEICAO') return { tipo: 'dieta', estado: { ...base, conteudo: normalizarDieta(r.conteudo) as ConteudoDieta } };
  return null;
}

/**
 * Visualização do modelo do Planejamento (rota `/treinador/planejamento/modelo/[id]`, R1130-C26 e Frente 4): nada de editar,
 * salvar, arrastar ou adicionar; com `MODELO_ALTERAR`, "Editar" leva ao `…/editar` e, sem, fica o aviso de leitura. Mobilidade mostra os itens como o aluno vê; treino e dieta, o resumo e "Ver como o aluno vê" (a prévia do
 * editor); pacote, os planos dele; séries e metodologia, o resumo. A API recusa a escrita de qualquer forma.
 */
export function ModeloSomenteLeitura({ receita: r }: { receita: Receita }) {
  const [previa, setPrevia] = useState<PreviaDoPlano | null>(null);
  const podeEditar = useSessao().pode('MODELO_ALTERAR');
  const tipo = tituloDoModelo(r.tipo);
  const comoAluno = previaDoModelo(r);
  const planos = r.tipo === 'PASTA_PLANO' ? (r.conteudo as ConteudoPastaModelo | null)?.planos ?? [] : [];
  return (
    <Tela bordas={['top']} largura={LARGURA_EDITOR}>
      <Cabecalho titulo={r.nome || tipo} subtitulo={tipo} descricao="O molde que a equipe reaproveita: aplicar a um aluno cria uma cópia sem ligação com o modelo."
        trilha={[{ rotulo: 'Planejamento', href: '/treinador/planejamento' }, { rotulo: tipo }]} voltar="/treinador/planejamento"
        acoes={podeEditar ? <Botao rotulo="Editar" tipo="acao" Icone={Pencil} aoTocar={() => router.push(rotaDoEditorDoModelo(r.id))} /> : undefined} />
      {podeEditar ? null : <AvisoDeLeitura oQue="este modelo" />}
      <Cartao titulo="Sobre o modelo">
        <Texto variante="suave">{r.descricao?.trim() || '—'}</Texto>
        <Texto numerico>{metadadosDoModelo(r.tipo, r.conteudo)}</Texto>
        {comoAluno ? <Botao rotulo="Ver como o aluno vê" tipo="secundario" Icone={Eye} aoTocar={() => setPrevia(comoAluno)} /> : null}
      </Cartao>
      {r.tipo === 'MOBILIDADE' ? <MobilidadeEmLeitura conteudo={normalizarMobilidade(r.conteudo)} /> : null}
      {r.tipo === 'PASTA_PLANO' ? (
        <Cartao titulo="Planos do pacote">
          {planos.length ? planos.map((p, i) => (
            <Texto key={i} numerico>{`${i + 1}. ${p.titulo || '—'} · ${p.treino ? 'Semana de treino' : p.mobilidade ? 'Mobilidade' : 'Dieta'}`}</Texto>
          )) : <Texto variante="suave">Pacote vazio.</Texto>}
        </Cartao>
      ) : null}
      {previa ? <FolhaVerComoAluno previa={previa} aoFechar={() => setPrevia(null)} /> : null}
    </Tela>
  );
}
