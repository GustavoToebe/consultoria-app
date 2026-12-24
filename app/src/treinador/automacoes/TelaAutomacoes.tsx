import { router, useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ativarRegra, excluirRegra, historicoDeEntregas, listarRegras, paraRevisar, pausarRegra, type RegraDeAutomacao,
} from '../../api/automacoes';
import { listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import { previaDaMensagem, resumoDaRegra, type ChaveDoModelo } from '../../dominio/automacoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Grade } from '../../ui/Grade';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { Paginacao } from '../../ui/Paginacao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoDaEntrega } from './CartaoDaEntrega';
import { CartoesDeModelo, PERGUNTA_DO_MODELO } from './CartoesDeModelo';
import { FolhaDaRegra } from './FolhaDaRegra';

const DESCRICAO = 'Avisos a partir do registro do aluno. Nada é enviado sem uma automação que você criou e ligou.';
type Aba = 'revisar' | 'regras' | 'historico';
/** `recemCriada`: a pergunta de ligar que abre sozinha depois de criar. */
type Pergunta = { acao: 'ligar' | 'pausar' | 'excluir'; regra: RegraDeAutomacao; recemCriada?: boolean };
/** O mesmo tamanho de página da API. */
const POR_PAGINA = 50;

/**
 * Automações (passo 3A): o que espera a equipe (avisos para revisar e respostas), as regras e o histórico. As regras são de quem
 * administra a marca (`MARCA_ALTERAR` e Administrador, o mesmo do reengajamento); a caixa segue as permissões de aluno e registro.
 */
export function TelaAutomacoes() {
  const { pode, perfilEquipe, marca } = useSessao();
  const podeRegras = !!perfilEquipe?.acessoTotal && pode('MARCA_ALTERAR');
  const parametros = useLocalSearchParams<{ aba?: string }>();
  const aba: Aba = parametros.aba === 'historico' ? 'historico' : parametros.aba === 'regras' && podeRegras ? 'regras' : 'revisar';
  const [editando, setEditando] = useState<{ regra: RegraDeAutomacao | null; modelo?: ChaveDoModelo } | null>(null);
  const [pergunta, setPergunta] = useState<Pergunta | null>(null);
  const [rodada, setRodada] = useState(0);
  const { avisar } = useAviso();

  const mudarAba = (a: Aba) => router.setParams({ aba: a === 'revisar' ? undefined : a });
  const salvou = (salva: RegraDeAutomacao) => {
    if (editando?.regra?.ativa && !salva.ativa) avisar('Automação salva e desligada. Ligue de novo para voltar a valer.', 'sucesso');
    if (!editando?.regra) setPergunta({ acao: 'ligar', regra: salva, recemCriada: true });
    setEditando(null); setRodada((n) => n + 1);
    // Com a folha ainda no histórico, a troca de aba cairia na entrada dela e seria desfeita ao fechar.
    depoisDeFecharAsFolhas(() => mudarAba('regras'));
  };

  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo="Automações" descricao={DESCRICAO} mostrarMarca="celular"
        acoes={podeRegras ? <Botao rotulo="Nova automação" Icone={Plus} aoTocar={() => setEditando({ regra: null })} /> : undefined} />
      <ChipsDeUmaOpcao<Aba> rotulo="Mostrar" valor={aba} aoMudar={mudarAba}
        opcoes={[{ valor: 'revisar', rotulo: 'Para revisar' }, ...(podeRegras ? [{ valor: 'regras' as const, rotulo: 'Automações' }] : []), { valor: 'historico', rotulo: 'Histórico' }]} />
      {aba === 'regras'
        ? <Regras key={rodada} aoEditar={setEditando} pergunta={pergunta} setPergunta={setPergunta} />
        : <Entregas key={aba} historico={aba === 'historico'} />}
      {editando ? (
        <FolhaDaRegra regra={editando.regra} modeloInicial={editando.modelo} consultoria={marca?.nome} aoFechar={() => setEditando(null)} aoSalvar={salvou} />
      ) : null}
    </Tela>
  );
}

function Entregas({ historico }: { historico: boolean }) {
  const { pode } = useSessao();
  const [pagina, setPagina] = useState(1);
  const lista = useCarregar(`automacoes-${historico ? 'historico' : 'revisar'}:${pagina}`, () => (historico ? historicoDeEntregas : paraRevisar)(pagina - 1));
  if (lista.erro) return <MensagemErro texto={`Não foi possível carregar os avisos. ${textoDoErro(lista.erro)}`} erro={lista.erro} tentarDeNovo={lista.recarregar} />;
  if (!lista.dados) return <Esqueleto texto="Carregando os avisos" cartoes={2} />;
  if (lista.dados.total === 0) {
    return <Vazio texto={historico ? 'Nenhum aviso ainda.' : 'Nada para revisar. Avisos e respostas dos alunos aparecem aqui.'} />;
  }
  return (
    <View style={estilos.lista} nativeID="lista-das-automacoes">
      <Grade gap={espaco(2)} ultimaLinha="esticar">
        {lista.dados.itens.map((e) => (
          <CartaoDaEntrega key={`${e.id}:${e.situacao}`} entrega={e} podeAgir={pode('REGISTRO_REAGIR')} aoMudar={lista.recarregar} />
        ))}
      </Grade>
      <Paginacao total={lista.dados.total} pagina={pagina} aoMudar={setPagina} tamanho={POR_PAGINA} rotulo="Avisos" alvo="lista-das-automacoes" />
    </View>
  );
}

function Regras({ aoEditar, pergunta, setPergunta }: {
  aoEditar: (r: { regra: RegraDeAutomacao | null; modelo?: ChaveDoModelo }) => void; pergunta: Pergunta | null; setPergunta: (p: Pergunta | null) => void;
}) {
  const { avisar } = useAviso();
  const { marca } = useSessao();
  const regras = useCarregar('automacoes-regras', () => listarRegras());
  const tags = useCarregar('automacoes-tags', () => listarTagsDeAlunos());
  const [fazendo, setFazendo] = useState(false);

  const confirmar = () => {
    if (!pergunta || fazendo) return;
    setFazendo(true);
    const { acao, regra } = pergunta;
    const chamada = acao === 'ligar' ? ativarRegra(regra.id) : acao === 'pausar' ? pausarRegra(regra.id) : excluirRegra(regra.id);
    const terminar = () => { setFazendo(false); setPergunta(null); regras.recarregar(); };
    chamada.then(
      () => { avisar(acao === 'ligar' ? 'Automação ligada.' : acao === 'pausar' ? 'Automação pausada.' : 'Automação excluída.', 'sucesso'); terminar(); },
      (e: unknown) => { avisar(textoDoErro(e), 'perigo'); terminar(); },
    );
  };

  return (
    <View style={estilos.lista}>
      {regras.erro ? (
        <MensagemErro texto={`Não foi possível carregar as automações. ${textoDoErro(regras.erro)}`} erro={regras.erro} tentarDeNovo={regras.recarregar} />
      ) : !regras.dados ? <Esqueleto texto="Carregando as automações" cartoes={2} /> : regras.dados.length === 0 ? (
        <Cartao titulo={PERGUNTA_DO_MODELO} descricao="Nenhuma automação ainda. Escolha um modelo para começar: ela nasce desligada.">
          <CartoesDeModelo aoEscolher={(modelo) => aoEditar({ regra: null, modelo })} />
        </Cartao>
      ) : (
        <Grade gap={espaco(2)} ultimaLinha="esticar">
          {regras.dados.map((r) => (
            <Cartao key={r.id} titulo={r.nome} nivel={3} preencher style={estilos.cartao} descricao={resumoDaRegra(r, tags.dados?.find((t) => t.id === r.tagId)?.nome)}
              aoLadoDoTitulo={<Selo texto={r.ativa ? 'Ligada' : 'Desligada'} tipo={r.ativa ? 'sucesso' : 'neutro'} />}>
              <View style={estilos.corpo}>
                <Texto>{previaDaMensagem(r.texto, marca?.nome, String(r.dias ?? ''))}</Texto>
                <View style={estilos.acoes}>
                  <Botao rotulo={r.ativa ? 'Pausar' : 'Ligar'} tipo="secundario" rotuloAcessivel={`${r.ativa ? 'Pausar' : 'Ligar'} ${r.nome}`}
                    aoTocar={() => setPergunta({ acao: r.ativa ? 'pausar' : 'ligar', regra: r })} />
                  <Botao rotulo="Editar" tipo="secundario" rotuloAcessivel={`Editar ${r.nome}`} aoTocar={() => aoEditar({ regra: r })} />
                  <Botao rotulo="Excluir" tipo="perigoTexto" rotuloAcessivel={`Excluir ${r.nome}`} aoTocar={() => setPergunta({ acao: 'excluir', regra: r })} />
                </View>
              </View>
            </Cartao>
          ))}
        </Grade>
      )}
      <PainelConfirmacao visivel={!!pergunta} carregando={fazendo} perigo={pergunta?.acao === 'excluir'}
        titulo={pergunta?.acao === 'ligar' ? 'Ligar a automação?' : pergunta?.acao === 'pausar' ? 'Pausar a automação?' : 'Excluir a automação?'}
        mensagem={pergunta?.acao === 'ligar'
          ? (pergunta.regra.modo === 'AUTOMATICO' ? `A partir de agora os alunos do público recebem a mensagem quando o evento acontecer.${
            pergunta.regra.evento === 'SEM_TREINO' ? ' Quem já está sem treinar hoje não recebe.' : ''}`
            : 'A partir de agora a equipe recebe o aviso para revisar. O aluno só recebe o que alguém enviar.')
          : pergunta?.acao === 'pausar' ? 'Nada mais sai, e os avisos esperando revisão são cancelados.'
            : 'A automação e os avisos que não foram enviados são apagados.'}
        rotuloCancelar={pergunta?.recemCriada ? 'Deixar desligada' : undefined}
        rotuloConfirmar={pergunta?.recemCriada ? 'Ligar agora' : pergunta?.acao === 'ligar' ? 'Ligar' : pergunta?.acao === 'pausar' ? 'Pausar' : 'Excluir'}
        aoConfirmar={confirmar} aoCancelar={() => { if (!fazendo) setPergunta(null); }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(2) },
  cartao: { flexGrow: 1 },
  corpo: { gap: espaco(1.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
