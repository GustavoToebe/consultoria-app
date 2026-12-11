import { Eye } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta, ConteudoPastaModelo, ConteudoTreino, Receita } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { normalizarTreino } from '../../dominio/editorTreino';
import { type ConteudoMobilidade, normalizarMobilidade } from '../../dominio/mobilidade';
import { rotaDoEditorDoModelo } from '../../dominio/permissoes';
import { SUBTITULO_DO_MODELO, tituloDoModelo } from '../../dominio/planoDoAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { PreviaDaMobilidade } from '../mobilidade/PreviaDaMobilidade';
import { FolhaVerComoAluno, type PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { TelaDaVisualizacao } from '../plano/TelaDaVisualizacao';
import { metadadosDoModelo } from './modelos';

type PlanoDoPacote = ConteudoPastaModelo['planos'][number];
type Aberta = { tipo: 'plano'; previa: PreviaDoPlano } | { tipo: 'mobilidade'; conteudo: ConteudoMobilidade };

/** O que o toque em "Ver como o aluno vê" abre: a prévia do treino ou da dieta (a do editor) ou a da mobilidade. */
function leituraDoPlano(p: PlanoDoPacote, id: string): Aberta {
  const base = { plano: { id, versaoPublicada: 0 }, titulo: p.titulo, inicio: '', fim: '' };
  if (p.treino) return { tipo: 'plano', previa: { tipo: 'treino', estado: { ...base, conteudo: normalizarTreino(p.treino) as ConteudoTreino } } };
  if (p.mobilidade) return { tipo: 'mobilidade', conteudo: normalizarMobilidade(p.mobilidade) };
  return { tipo: 'plano', previa: { tipo: 'dieta', estado: { ...base, conteudo: normalizarDieta(p.dieta) as ConteudoDieta } } };
}

/**
 * Visualização do pacote de planos (rota `/treinador/planejamento/modelo/[id]`, tipo `PASTA_PLANO`; Frente 4 passo 5): a
 * casca das visualizações, a descrição e os planos do pacote, cada um com o tipo, o tamanho e o "Ver como o aluno vê", que
 * abre a leitura dele. Os planos do pacote são cópias guardadas dentro dele, sem endereço próprio: por isso a leitura abre
 * em painel, não noutra tela. "Editar" só com `MODELO_ALTERAR`.
 */
export function VisualizacaoDoPacote({ receita: r }: { receita: Receita }) {
  const { cores } = useTema();
  const podeEditar = useSessao().pode('MODELO_ALTERAR');
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const tipo = tituloDoModelo(r.tipo);
  const planos = (r.conteudo as ConteudoPastaModelo | null)?.planos ?? [];
  return (
    <TelaDaVisualizacao
      cabecalho={{
        titulo: r.nome.trim() || tipo, subtitulo: SUBTITULO_DO_MODELO,
        descricao: 'O molde que a equipe reaproveita: aplicar a um aluno cria uma cópia sem ligação com o modelo.',
        trilha: [{ rotulo: 'Planejamento', href: '/treinador/planejamento' }, { rotulo: tipo }], voltar: '/treinador/planejamento',
      }}
      editar={podeEditar ? rotaDoEditorDoModelo(r.id) : null}>
      <Cartao titulo="Sobre o modelo">
        <View style={estilos.dado}>
          <Texto variante="rotulo">Descrição</Texto>
          <Texto style={estilos.leitura}>{r.descricao?.trim() || '—'}</Texto>
        </View>
      </Cartao>
      <Cartao titulo="Planos do pacote" descricao="Cópias dos modelos de semana, dieta e mobilidade, guardadas no pacote.">
        {planos.length === 0 ? <Texto variante="suave">Pacote vazio: ainda não há semana de treino, dieta nem mobilidade nele.</Texto> : (
          <View role="list" aria-label="Planos do pacote" style={estilos.lista}>
            {planos.map((p, i) => {
              const nomeDoTipo = p.treino ? 'Semana de treino' : p.mobilidade ? 'Mobilidade' : 'Dieta';
              const titulo = p.titulo.trim() || nomeDoTipo;
              const tamanho = metadadosDoModelo(p.treino ? 'PLANO_TREINO' : p.mobilidade ? 'MOBILIDADE' : 'PLANO_DIETA', p.treino ?? p.mobilidade ?? p.dieta);
              return (
                <View key={i} role="listitem" style={[estilos.item, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
                  <View style={estilos.textos}>
                    <Texto style={estilos.titulo}>{`${i + 1}. ${titulo}`}</Texto>
                    <Texto variante="pequeno" numerico>{`${nomeDoTipo} · ${tamanho}`}</Texto>
                  </View>
                  <Botao rotulo="Ver como o aluno vê" rotuloAcessivel={`Ver como o aluno vê: ${titulo}`} tipo="secundario" Icone={Eye}
                    aoTocar={() => setAberta(leituraDoPlano(p, `${r.id}-${i}`))} />
                </View>
              );
            })}
          </View>
        )}
      </Cartao>
      {aberta?.tipo === 'plano' ? <FolhaVerComoAluno previa={aberta.previa} aoFechar={() => setAberta(null)} /> : null}
      {aberta?.tipo === 'mobilidade' ? <PreviaDaMobilidade conteudo={aberta.conteudo} aoFechar={() => setAberta(null)} /> : null}
    </TelaDaVisualizacao>
  );
}

const estilos = StyleSheet.create({
  dado: { gap: 2 },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  lista: { gap: espaco(1) },
  item: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1),
    borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 240, gap: 2 },
  titulo: { fontFamily: fontes.semi },
});
