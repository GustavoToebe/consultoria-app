import { FileText, Pencil } from 'lucide-react-native';
import { useState, type ComponentProps } from 'react';
import { View } from 'react-native';

import { alterarReceita } from '../../api/rotas';
import type { Receita } from '../../api/tipos';
import type { SituacaoDoEditor } from '../../dominio/barraDoEditor';
import { textoDoResumo, trazerMobilidadeParaOEditor } from '../../dominio/importarMobilidadeDeTexto';
import { type ConteudoMobilidade, mobilidadeParaApi, mobilidadeValida, normalizarMobilidade } from '../../dominio/mobilidade';
import { resumoDasPendencias } from '../../dominio/pontosParaRevisar';
import { uidsDoPrimeiroProblema } from '../../dominio/problemasDoPlano';
import { problemasDaMobilidade, validarMobilidade } from '../../dominio/resumoDaMobilidade';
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
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import { BotaoDeEstadoDaValidacao } from '../plano/BotaoDeEstadoDaValidacao';
import { TelaDoEditor, useCabecalhoUnico } from '../plano/TelaDoEditor';
import { TopoDoModelo } from '../plano/TopoModelo';
import { FolhaColarMobilidade } from './FolhaColarMobilidade';
import { focarCampoDaMobilidade } from './irAoCampoDaMobilidade';
import { SecoesDeMobilidade } from './SecoesDeMobilidade';

const DESCRICAO = 'O molde que você reaproveita: monte aqui e aplique a um aluno, que recebe uma cópia sem ligação com o modelo.';
const MOTIVO_DO_CONTEUDO = 'Toda seção precisa de item, todo item de nome e o vídeo precisa ser do YouTube.';

/**
 * Editor do modelo de mobilidade do Planejamento (receita do treino, 30/11; antes um ramo do `EditorModelo`): o topo do
 * modelo de treino (`TopoDoModelo`, 10/12: voltar, trilha, o nome com o lápis, o aviso do molde no subtítulo e, na mesma linha,
 * "Aplicar ao aluno", o botão das pendências, o salvamento e "Salvar modelo"; no celular as ações seguem na barra à parte).
 * O cabeçalho rola com a página (`cabecalhoRola`). Sem histórico de alterações aqui (estado local, não o `usePlanoEditor`):
 * não há Desfazer/Refazer no topo. O corpo é o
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
  const [irPara, setIrPara] = useState<{ uids: string[]; vez: number } | null>(null);
  // Colar mobilidade (11/12): sem histórico aqui, o Desfazer é a faixa logo acima das seções, como no plano do aluno.
  const [colando, setColando] = useState(false);
  const [desfazer, setDesfazer] = useState<Desfazer<ConteudoMobilidade> | null>(null);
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
  const doModelo: ComponentProps<typeof Cabecalho> = {
    titulo: nome.trim() || tipo, subtitulo: SUBTITULO_DO_MODELO, descricao: DESCRICAO,
    trilha: [{ rotulo: 'Planejamento', href: '/treinador/planejamento' }, { rotulo: tipo }], voltar: '/treinador/planejamento',
    aoLadoDoTitulo: <LapisDoNome aoTocar={() => setPedidoDoNome((n) => n + 1)} />,
  };
  // O botão do modelo de treino (11/12): "Sem pendências" ou "N pendências" (erros e avisos) das regras de `validarMobilidade`,
  // as mesmas do Resumo, que lista cada uma; o toque leva à primeira (o erro antes do aviso): a seção, o item aberto e o foco
  // no campo. Nada se publica no modelo, então o botão não valida no servidor.
  const local = validarMobilidade(mob);
  const estadoDaValidacao = resumoDasPendencias({ erros: local.erros, pontos: problemasDaMobilidade(mob).filter((p) => !p.erro), modelo: true });
  const validacao = (
    <BotaoDeEstadoDaValidacao texto={estadoDaValidacao.texto} pronto={!estadoDaValidacao.alvo} validando={false}
      rotuloAcessivel={estadoDaValidacao.alvo ? `${estadoDaValidacao.texto} · Ir à primeira pendência` : estadoDaValidacao.texto}
      aoTocar={() => {
        const alvo = estadoDaValidacao.alvo;
        const caminho = !alvo ? undefined : alvo.tipo === 'ponto' ? alvo.ponto.caminho : local.erros[0].caminho;
        if (!caminho) return;
        setIrPara((p) => ({ uids: uidsDoPrimeiroProblema(mob, [{ caminho, mensagem: '' }]), vez: (p?.vez ?? 0) + 1 }));
        focarCampoDaMobilidade(mob.secoes, caminho);
      }} />
  );
  // O arranjo do editor de treino (10/12): na web a partir de 768 px, as ações na linha do título, que rola com a página.
  const topo = (comCabecalho: boolean) => <TopoDoModelo {...acoes} validacao={validacao} cabecalho={comCabecalho ? doModelo : undefined} />;
  return (
    <TelaDoEditor colunas tresDesde="larga" cabecalhoRola
      cabecalho={cabecalhoUnico ? topo(true) : <Cabecalho {...doModelo} />}
      barra={cabecalhoUnico ? null : topo(false)}>
      {erro ? <Botao rotulo="Recarregar modelo (descartar alterações)" tipo="secundario" aoTocar={aoRecarregar} /> : null}
      {desfazer ? (
        <BarraDesfazer desfazer={desfazer} aoFechar={() => setDesfazer(null)}
          aoDesfazer={() => { const anterior = desfazer.conteudo; setDesfazer(null); mudar(anterior); }} />
      ) : null}
      <SecoesDeMobilidade conteudo={mob} aoMudar={mudar} irPara={irPara}
        acoes={<Botao rotulo="Colar mobilidade (Docs / PDF)" tipo="secundario" Icone={FileText} aoTocar={() => setColando(true)} />}
        sobre={{
          pedidoDoNome,
          campos: {
            nome, descricao, maximoDaDescricao: LIMITE_DESCRICAO_DO_MODELO, erroDoNome,
            orientacoes: { valor: mob.orientacoes, aoMudar: (orientacoes) => mudar({ ...mob, orientacoes }) },
            aoMudarNome: (v) => { setNome(v); setPendente(true); },
            aoMudarDescricao: (v) => { setDescricao(v); setPendente(true); },
          },
        }} />
      {colando ? (
        <FolhaColarMobilidade
          conteudo={mob}
          aoFechar={() => setColando(false)}
          aoTrazer={(lidas) => {
            if (lidas.length === 0) return;
            setColando(false);
            setDesfazer({ rotulo: 'Mobilidade colada trazida para o editor.', conteudo: mob });
            mudar(trazerMobilidadeParaOEditor(mob, lidas));
            setIrPara((p) => ({ uids: [lidas[0].uid], vez: (p?.vez ?? 0) + 1 }));
            avisar(`Mobilidade trazida: ${textoDoResumo({ secoes: lidas.length, itens: lidas.reduce((n, s) => n + s.itens.length, 0) })}. Confira e salve o modelo.`, 'sucesso');
          }}
        />
      ) : null}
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
