import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Send } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  ativarRegra, excluirRegra, historicoDeEntregas, listarRegras, paraRevisar, pausarRegra, type FiltroDoHistorico, type RegraDeAutomacao,
} from '../../api/automacoes';
import { reengajamentoConfiguracao } from '../../api/rotas';
import { listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import { CANAL, MODOS, NOME_DO_TESTE, previaDaMensagem, quandoRecebe, quemRecebe, type ChaveDoModelo } from '../../dominio/automacoes';
import { lerFilaInteira, separarParaEnviar, type Editados } from '../../dominio/enviarAvisos';
import { dataHoraParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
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
import { FolhaEnviarAvisos } from './FolhaEnviarAvisos';
import { ProximosDestinatarios } from './ProximosDestinatarios';

const DESCRICAO = 'Quem recebe o quê e quando? Nada é enviado sem uma automação que você criou e ligou.';
type Aba = 'revisar' | 'regras' | 'historico';
/** `recemCriada`: a pergunta de ligar que abre sozinha depois de criar. */
type Pergunta = { acao: 'ligar' | 'pausar' | 'excluir'; regra: RegraDeAutomacao; recemCriada?: boolean };
type Regra = { regra: RegraDeAutomacao | null; modelo?: ChaveDoModelo };
/** O mesmo tamanho de página da API. */
const POR_PAGINA = 50;

/**
 * Automações (passos 3A e 3B): o que espera a equipe (avisos para revisar e respostas), as regras e o histórico. As regras são de
 * quem administra a marca (`MARCA_ALTERAR` e Administrador, o mesmo do reengajamento); a caixa segue as permissões de aluno e registro.
 */
export function TelaAutomacoes() {
  const { pode, perfilEquipe, marca } = useSessao();
  const podeRegras = !!perfilEquipe?.acessoTotal && pode('MARCA_ALTERAR');
  const parametros = useLocalSearchParams<{ aba?: string }>();
  const aba: Aba = parametros.aba === 'historico' ? 'historico' : parametros.aba === 'regras' && podeRegras ? 'regras' : 'revisar';
  const [editando, setEditando] = useState<Regra | null>(null);
  const [pergunta, setPergunta] = useState<Pergunta | null>(null);
  const [noWhatsapp, setNoWhatsapp] = useState<string[]>([]);
  const whatsapp = { abertos: noWhatsapp, abriu: (id: string) => setNoWhatsapp((ids) => [...ids, id]) };
  const { avisar } = useAviso();
  // No topo: a falha de uma regra aparece em qualquer aba.
  const regras = useCarregar(podeRegras ? 'automacoes-regras' : null, () => listarRegras());
  const comFalha = (regras.dados ?? []).filter((r) => r.ativa && r.falhouEm);

  const mudarAba = (a: Aba) => {
    if (a === 'regras') regras.recarregar();
    router.setParams({ aba: a === 'revisar' ? undefined : a });
  };
  const salvou = (salva: RegraDeAutomacao) => {
    if (editando?.regra?.ativa && !salva.ativa) avisar('Automação salva e desligada. Ligue de novo para voltar a valer.', 'sucesso');
    if (!editando?.regra) setPergunta({ acao: 'ligar', regra: salva, recemCriada: true });
    setEditando(null);
    // Com a folha ainda no histórico, a troca de aba cairia na entrada dela e seria desfeita ao fechar.
    depoisDeFecharAsFolhas(() => mudarAba('regras'));
  };

  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo="Automações" descricao={DESCRICAO} mostrarMarca="celular"
        acoes={podeRegras ? <Botao rotulo="Nova automação" Icone={Plus} aoTocar={() => setEditando({ regra: null })} /> : undefined} />
      <ChipsDeUmaOpcao<Aba> rotulo="Mostrar" valor={aba} aoMudar={mudarAba}
        opcoes={[{ valor: 'revisar', rotulo: 'Para revisar' }, ...(podeRegras ? [{ valor: 'regras' as const, rotulo: 'Automações' }] : []), { valor: 'historico', rotulo: 'Histórico' }]} />
      {comFalha.length ? (
        <Alerta tom="atencao" titulo={comFalha.length === 1 ? 'Uma automação falhou' : `${comFalha.length} automações falharam`}
          texto={`${comFalha.map((r) => `${r.nome} (${dataHoraParaTela(r.falhouEm)})`).join(', ')}. Nova tentativa entre a hora da automação e 21h; aniversário e pergunta semanal só no próprio dia.`} />
      ) : null}
      {aba === 'regras'
        ? <Regras regras={regras} aoEditar={setEditando} pergunta={pergunta} setPergunta={setPergunta} />
        : aba === 'historico' ? <Historico whatsapp={whatsapp} /> : <Entregas whatsapp={whatsapp} />}
      {editando ? (
        <FolhaDaRegra regra={editando.regra} modeloInicial={editando.modelo} consultoria={marca?.nome} aoFechar={() => setEditando(null)} aoSalvar={salvou} />
      ) : null}
    </Tela>
  );
}

const FILTROS: { valor: FiltroDoHistorico; rotulo: string }[] = [
  { valor: 'TODAS', rotulo: 'Tudo' },
  { valor: 'RESPOSTAS', rotulo: 'Com resposta' },
  { valor: 'NAO_ENVIADAS', rotulo: 'Não enviadas' },
];
const SEM_AVISOS: Record<FiltroDoHistorico, string> = {
  TODAS: 'Nenhum aviso ainda.',
  RESPOSTAS: 'Nenhum aluno respondeu ainda.',
  NAO_ENVIADAS: 'Nenhum aviso deixou de ser enviado.',
};

/** Os avisos que já foram abertos no WhatsApp nesta visita. */
type NoWhatsapp = { abertos: string[]; abriu: (id: string) => void };

function Historico({ whatsapp }: { whatsapp: NoWhatsapp }) {
  const [filtro, setFiltro] = useState<FiltroDoHistorico>('TODAS');
  return (
    <View style={estilos.lista}>
      <ChipsDeUmaOpcao<FiltroDoHistorico> rotulo="No histórico" valor={filtro} aoMudar={setFiltro} opcoes={FILTROS} />
      <Entregas key={filtro} filtro={filtro} whatsapp={whatsapp} />
    </View>
  );
}

const SEM_EDICAO: Editados = new Map();

/** Sem `filtro`, a fila para revisar, com o "Enviar todos no app". */
function Entregas({ filtro, whatsapp }: { filtro?: FiltroDoHistorico; whatsapp: NoWhatsapp }) {
  const { pode } = useSessao();
  const podeAgir = pode('REGISTRO_REAGIR');
  const [pagina, setPagina] = useState(1);
  const lista = useCarregar(`automacoes-${filtro ?? 'revisar'}:${pagina}`, () => (filtro ? historicoDeEntregas(filtro, pagina - 1) : paraRevisar(pagina - 1)));
  // O `total` da API conta também as respostas de alunos: com mais de uma página, o N do botão só sai lendo todas.
  const variasPaginas = !filtro && podeAgir && (lista.dados?.total ?? 0) > POR_PAGINA;
  const inteira = useCarregar(variasPaginas ? 'automacoes-fila-inteira' : null, () => lerFilaInteira(paraRevisar));
  const fila = variasPaginas ? inteira.dados : lista.dados?.itens;
  const quantos = filtro || !podeAgir || !fila ? 0 : separarParaEnviar(fila, whatsapp.abertos, SEM_EDICAO).vao.length;
  // Numa ref: digitar num cartão não redesenha os outros.
  const editados = useRef(new Map<string, { doServidor: string; texto: string }>());
  const [enviando, setEnviando] = useState<ReturnType<typeof separarParaEnviar> | null>(null);
  const recarregar = () => { lista.recarregar(); if (variasPaginas) inteira.recarregar(); };
  const irPara = (p: number) => {
    // Os cartões da outra página desmontam e perdem a edição: ela não pode sair escondida no envio de todos.
    if (p !== pagina) editados.current.clear();
    setPagina(p);
  };

  const conteudo = () => {
    if (lista.erro) return <MensagemErro texto={`Não foi possível carregar os avisos. ${textoDoErro(lista.erro)}`} erro={lista.erro} tentarDeNovo={lista.recarregar} />;
    if (!lista.dados) return <Esqueleto texto="Carregando os avisos" cartoes={2} />;
    if (lista.dados.total === 0) {
      return <Vazio texto={filtro ? SEM_AVISOS[filtro] : 'Nada para revisar. Avisos e respostas dos alunos aparecem aqui.'} />;
    }
    return (
      <View style={estilos.lista} nativeID="lista-das-automacoes">
        {variasPaginas && inteira.erro ? (
          <MensagemErro texto={`Não foi possível contar os avisos para enviar todos. ${textoDoErro(inteira.erro)}`} erro={inteira.erro} tentarDeNovo={inteira.recarregar} />
        ) : variasPaginas && !fila ? <View style={estilos.acoes}><Botao rotulo="Contando os avisos" tipo="secundario" carregando aoTocar={() => undefined} /></View>
          : quantos > 0 ? (
            <View style={estilos.acoes}>
              <Botao rotulo={`Enviar todos no app (${quantos})`} tipo="acao" Icone={Send}
                aoTocar={() => setEnviando(separarParaEnviar(fila ?? [], whatsapp.abertos, editados.current))} />
            </View>
          ) : null}
        <Grade gap={espaco(2)} ultimaLinha="esticar">
          {lista.dados.itens.map((e) => (
            // O texto na chave: o aviso que voltou com o mesmo id e outra mensagem mostra a nova.
            <CartaoDaEntrega key={`${e.id}:${e.situacao}:${e.texto}`} entrega={e} podeAgir={podeAgir} aoMudar={recarregar}
              aoEditar={(texto) => editados.current.set(e.id, { doServidor: e.texto, texto })}
              abriuWhatsapp={whatsapp.abertos.includes(e.id)} aoAbrirWhatsapp={() => whatsapp.abriu(e.id)} />
          ))}
        </Grade>
        <Paginacao total={lista.dados.total} pagina={pagina} aoMudar={irPara} tamanho={POR_PAGINA} rotulo="Avisos" alvo="lista-das-automacoes" />
      </View>
    );
  };
  return (
    <>
      {conteudo()}
      {/* Fora do conteúdo: a fila que zera vira o vazio e não leva junto o resultado do envio. */}
      {enviando ? (
        <FolhaEnviarAvisos avisos={enviando.vao} fora={enviando.fora} aoFechar={() => setEnviando(null)}
          aoEnviar={() => { irPara(1); recarregar(); }} />
      ) : null}
    </>
  );
}

/** Uma das perguntas da regra e a resposta. */
function Resposta({ pergunta, texto }: { pergunta: string; texto: string }) {
  return (
    <View style={estilos.resposta}>
      <Texto variante="rotulo">{pergunta}</Texto>
      <Texto>{texto}</Texto>
    </View>
  );
}

function Regras({ regras, aoEditar, pergunta, setPergunta }: {
  regras: { dados?: RegraDeAutomacao[]; erro: unknown; recarregar: () => void };
  aoEditar: (r: Regra) => void; pergunta: Pergunta | null; setPergunta: (p: Pergunta | null) => void;
}) {
  const { avisar } = useAviso();
  const { marca } = useSessao();
  const { height } = useWindowDimensions();
  const tags = useCarregar('automacoes-tags', () => listarTagsDeAlunos());
  const [fazendo, setFazendo] = useState(false);
  const [abertas, setAbertas] = useState<string[]>([]);
  const ligandoAusencia = pergunta?.acao === 'ligar' && pergunta.regra.evento === 'SEM_TREINO';
  // O "Aviso para quem sumiu" é outro canal da mesma ausência: ter os dois ligados é escolha explícita.
  const sumido = useCarregar(ligandoAusencia ? 'automacoes-sumido' : null, () => reengajamentoConfiguracao());
  const doisAvisos = ligandoAusencia && !!sumido.dados?.ligado;
  // Sem saber se o outro aviso está ligado não se liga: a escolha pelos dois tem de ser vista.
  const conferindo = ligandoAusencia && sumido.carregando;
  const naoConferido = ligandoAusencia && !!sumido.erro;
  const previa = (r: RegraDeAutomacao) => previaDaMensagem(r.texto, marca?.nome, String(r.dias ?? ''));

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
          {regras.dados.map((r) => {
            const aberta = abertas.includes(r.id);
            const verOuOcultar = aberta ? 'Ocultar destinatários' : 'Ver destinatários';
            return (
              <Cartao key={r.id} titulo={r.nome} nivel={3} preencher style={estilos.cartao}
                aoLadoDoTitulo={<Selo texto={r.ativa ? 'Ligada' : 'Desligada'} tipo={r.ativa ? 'sucesso' : 'neutro'} />}>
                <View style={estilos.corpo}>
                  <Resposta pergunta="Quem recebe" texto={quemRecebe(r, tags.dados?.find((t) => t.id === r.tagId)?.nome)} />
                  <Resposta pergunta={`O quê · ${MODOS.find((m) => m.valor === r.modo)!.titulo}`} texto={previa(r)} />
                  <Resposta pergunta="Quando" texto={quandoRecebe(r)} />
                  {aberta ? <ProximosDestinatarios regraId={r.id} versao={r.versao} evento={r.evento} maximo={20} /> : null}
                  <View style={estilos.acoes}>
                    <Botao rotulo={r.ativa ? 'Pausar' : 'Ligar'} tipo="secundario" rotuloAcessivel={`${r.ativa ? 'Pausar' : 'Ligar'} ${r.nome}`}
                      aoTocar={() => setPergunta({ acao: r.ativa ? 'pausar' : 'ligar', regra: r })} />
                    <Botao rotulo="Editar" tipo="secundario" rotuloAcessivel={`Editar ${r.nome}`} aoTocar={() => aoEditar({ regra: r })} />
                    <Botao rotulo={verOuOcultar} tipo="fantasma" rotuloAcessivel={`${verOuOcultar} de ${r.nome}`}
                      aoTocar={() => setAbertas((a) => (aberta ? a.filter((id) => id !== r.id) : [...a, r.id]))} />
                    <Botao rotulo="Excluir" tipo="perigoTexto" rotuloAcessivel={`Excluir ${r.nome}`} aoTocar={() => setPergunta({ acao: 'excluir', regra: r })} />
                  </View>
                </View>
              </Cartao>
            );
          })}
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
        rotuloConfirmar={pergunta?.acao === 'pausar' ? 'Pausar' : pergunta?.acao !== 'ligar' ? 'Excluir'
          : doisAvisos ? 'Ligar os dois' : pergunta.recemCriada ? 'Ligar agora' : 'Ligar'}
        desabilitado={conferindo || naoConferido}
        motivo={conferindo ? 'Conferindo o aviso para quem sumiu.' : naoConferido ? 'Não foi possível conferir o aviso para quem sumiu.' : undefined}
        aoConfirmar={confirmar} aoCancelar={() => { if (!fazendo) setPergunta(null); }}>
        {pergunta?.acao === 'ligar' ? (
          // Rola por dentro: em tela baixa os botões continuam à vista.
          <ScrollView style={{ maxHeight: height * 0.4 }} contentContainerStyle={estilos.corpo}>
            {naoConferido ? (
              <MensagemErro texto={`Não foi possível conferir o Aviso para quem sumiu. ${textoDoErro(sumido.erro)}`} erro={sumido.erro}
                tentarDeNovo={sumido.recarregar} />
            ) : null}
            {doisAvisos ? <Alerta tom="atencao" texto="O Aviso para quem sumiu também está ligado: o aluno ausente pode receber os dois." /> : null}
            <Resposta pergunta={`Exemplo com aluno fictício (${NOME_DO_TESTE})`} texto={previa(pergunta.regra)} />
            <Texto variante="suave">{CANAL}</Texto>
            <ProximosDestinatarios regraId={pergunta.regra.id} versao={pergunta.regra.versao} evento={pergunta.regra.evento} maximo={5} />
          </ScrollView>
        ) : null}
      </PainelConfirmacao>
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(2) },
  cartao: { flexGrow: 1 },
  corpo: { gap: espaco(1.5) },
  resposta: { gap: espaco(0.25) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
