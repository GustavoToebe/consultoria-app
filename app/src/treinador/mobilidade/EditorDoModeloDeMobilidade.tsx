import { Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { alterarReceita } from '../../api/rotas';
import type { Receita } from '../../api/tipos';
import type { SituacaoDoEditor } from '../../dominio/barraDoEditor';
import { type ConteudoMobilidade, mobilidadeParaApi, mobilidadeValida, normalizarMobilidade } from '../../dominio/mobilidade';
import { LIMITE_DESCRICAO_DO_MODELO } from '../../dominio/modelos';
import { SUBTITULO_DO_MODELO, tituloDoModelo } from '../../dominio/planoDoAluno';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { textoDoErro } from '../../ui/erros';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { IconeBotao } from '../../ui/IconeBotao';
import { TelaDoEditor, useCabecalhoUnico } from '../plano/TelaDoEditor';
import { BarraDoModelo } from '../plano/TopoModelo';
import { AcoesDoModelo } from '../treino/AcoesDoModelo';
import { SecoesDeMobilidade } from './SecoesDeMobilidade';

const DESCRICAO = 'O molde que você reaproveita: monte aqui e aplique a um aluno, que recebe uma cópia sem ligação com o modelo.';
const MOTIVO_DO_CONTEUDO = 'Toda seção precisa de item, todo item de nome e o vídeo precisa ser do YouTube.';

/**
 * Editor do modelo de mobilidade do Planejamento (receita do treino, 30/11; antes um ramo do `EditorModelo`): o cabeçalho
 * único do modelo de treino (voltar, trilha, o nome com o lápis, o aviso do molde no subtítulo e, na mesma linha, o estado,
 * "Aplicar ao aluno" e "Salvar modelo"; no celular as ações seguem na barra à parte), sem a faixa do "Salvo". O corpo é o
 * das seções (`SecoesDeMobilidade`), com "Sobre o modelo" na linha recolhível do topo do editor. Nada salva sozinho: sair
 * com alteração pergunta antes. Nome e descrição são da receita; as orientações e as seções, do conteúdo.
 */
export function EditorDoModeloDeMobilidade({ receita: r, aoRecarregar, salvoAs, aoSalvar }: {
  receita: Receita;
  aoRecarregar: () => void;
  salvoAs: Date | null;
  aoSalvar: (quando: Date) => void;
}) {
  const [nome, setNome] = useState(r.nome);
  const [descricao, setDescricao] = useState(r.descricao ?? '');
  const [mob, setMob] = useState<ConteudoMobilidade>(() => normalizarMobilidade(r.conteudo));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [pendente, setPendente] = useState(false);
  // O lápis do título abre "Sobre o modelo" e leva o foco ao Nome: cada toque é um pedido novo.
  const [pedidoDoNome, setPedidoDoNome] = useState(0);
  useGuardaDeSaida(pendente);
  const { avisar } = useAviso();
  const cabecalhoUnico = useCabecalhoUnico();
  const mudar = (c: ConteudoMobilidade) => { setMob(c); setPendente(true); };
  const erroDoNome = nome.trim() ? null : 'Informe o nome do modelo.';
  const motivo = erroDoNome ?? (mobilidadeValida(mob) ? null : MOTIVO_DO_CONTEUDO);
  const salvar = async () => {
    setSalvando(true); setErro(null);
    try {
      await alterarReceita(r.id, { ...r, nome: nome.trim(), descricao: descricao.trim() || null, conteudo: mobilidadeParaApi(mob) });
      setPendente(false); aoSalvar(new Date()); avisar('Modelo salvo.', 'sucesso'); aoRecarregar();
    } catch (e) { setErro(e); } finally { setSalvando(false); }
  };
  const situacao: SituacaoDoEditor = salvando ? 'salvando' : erro ? 'erro' : pendente ? 'pendente' : 'salvo';
  const acoes = {
    situacao, salvoAs, mensagemDeErro: erro ? textoDoErro(erro) : null, salvando, desabilitado: motivo !== null, motivo: motivo ?? undefined,
    aoSalvar: () => void salvar(), aoRecarregar, receita: r,
  };
  const tipo = tituloDoModelo(r.tipo);
  return (
    <TelaDoEditor colunas tresDesde="larga" cabecalhoGrudado
      cabecalho={<Cabecalho titulo={nome.trim() || tipo} subtitulo={SUBTITULO_DO_MODELO} descricao={DESCRICAO}
        trilha={[{ rotulo: 'Planejamento', href: '/treinador/planejamento' }, { rotulo: tipo }]} voltar="/treinador/planejamento"
        aoLadoDoTitulo={<LapisDoNome aoTocar={() => setPedidoDoNome((n) => n + 1)} />}
        acoesNaLinha={cabecalhoUnico} acoes={cabecalhoUnico ? <AcoesDoModelo {...acoes} /> : undefined} />}
      barra={cabecalhoUnico ? null : <BarraDoModelo {...acoes} />}>
      {erro ? <Botao rotulo="Recarregar modelo (descartar alterações)" tipo="secundario" aoTocar={aoRecarregar} /> : null}
      <SecoesDeMobilidade conteudo={mob} aoMudar={mudar}
        sobre={{
          pedidoDoNome,
          campos: {
            nome, descricao, maximoDaDescricao: LIMITE_DESCRICAO_DO_MODELO, erroDoNome,
            orientacoes: { valor: mob.orientacoes, aoMudar: (orientacoes) => mudar({ ...mob, orientacoes }) },
            aoMudarNome: (v) => { setNome(v); setPendente(true); },
            aoMudarDescricao: (v) => { setDescricao(v); setPendente(true); },
          },
        }} />
    </TelaDoEditor>
  );
}

/**
 * O lápis "Editar nome" ao lado do título (o do modelo de treino, `EditorDeTreino.LapisDoNome`, que é local de lá): o alvo
 * de 44 centrado na primeira linha do título (32 × tamanho do texto) com margens negativas, sem alongar a linha.
 */
function LapisDoNome({ aoTocar }: { aoTocar: () => void }) {
  const { fatorTexto } = useTema();
  return (
    <View style={{ marginVertical: (escalar(LINHA_DO_TITULO, fatorTexto) - ALVO_TOQUE) / 2 }}>
      <IconeBotao moldura Icone={Pencil} rotulo="Editar nome" aoTocar={aoTocar} />
    </View>
  );
}

const LINHA_DO_TITULO = 32;
