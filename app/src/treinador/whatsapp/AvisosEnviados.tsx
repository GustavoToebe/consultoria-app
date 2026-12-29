import { Bell, FileText, Link2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { listarAlunos } from '../../api/rotas';
import {
  chipsDeAvisos, opcoesDeTipo, OPCOES_DE_SITUACAO, PARA_COMECAR, pedidoDeAvisos, quandoDoAviso, SEM_FILTROS_DE_AVISOS, semOFiltroDeAvisos,
  SITUACOES_DO_AVISO, type ChaveDoFiltroDeAvisos, type FiltrosDeAvisos,
} from '../../dominio/avisosEnviados';
import { inteiroComMilhar } from '../../dominio/formatos';
import { TAMANHO_DA_PAGINA } from '../../dominio/paginacao';
import { ehWhatsAppIndisponivel, ROTULOS_TIPO_AVISO } from '../../dominio/whatsapp';
import { listarAvisosEnviados, type AvisoEnviado, type PaginaDeAvisosEnviados } from '../../servicos/whatsapp';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador } from '../../ui/CartaoDeIndicador';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinkTexto } from '../../ui/LinkTexto';
import { comIcones } from '../../ui/ListaComIcones';
import { InicioDaPaginacao, Paginacao } from '../../ui/Paginacao';
import { Selo } from '../../ui/Selo';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { CamposDePeriodo, UmaOpcao } from '../SeletoresDeFiltro';

const ALVO = 'inicio-dos-avisos-enviados';
/** Três números curtos numa linha só também em 390 px. */
const MINIMO_DO_TOTAL = 88;

/** Abaixo disso (largura da própria tabela) as linhas viram cartões. */
const LARGURA_EM_COLUNAS = 680;

const colunas = (emColunas: boolean): ColunaDaTabela<AvisoEnviado>[] => [
  {
    chave: 'aluno', titulo: 'Aluno', flex: 1.3, minimo: 160, principal: true,
    render: (a) => (a.alunoNome ? <LinkTexto texto={a.alunoNome} href={`/treinador/alunos/${encodeURIComponent(a.alunoId)}` as never} /> : <Texto>—</Texto>),
  },
  { chave: 'tipo', titulo: 'Aviso', flex: 1.3, render: (a) => <Texto>{ROTULOS_TIPO_AVISO[a.tipo] ?? a.tipo}</Texto> },
  { chave: 'quando', titulo: 'Data e hora', largura: 152, render: (a) => <Texto variante="suave" numerico>{quandoDoAviso(a)}</Texto> },
  { chave: 'situacao', titulo: 'Situação', flex: 1.8, render: (a) => <SituacaoDoAvisoEnviado aviso={a} emColunas={emColunas} /> },
];

function SituacaoDoAvisoEnviado({ aviso, emColunas }: { aviso: AvisoEnviado; emColunas: boolean }) {
  const { rotulo, tipo } = SITUACOES_DO_AVISO[aviso.situacao];
  // Em colunas, o selo com motivo fica mais alto que a linha de 48 e encostaria nos fios.
  return (
    <View style={[estilos.situacao, aviso.motivo && emColunas ? estilos.comMotivo : null]}>
      <Selo texto={rotulo} tipo={tipo} ponto />
      {aviso.motivo ? <Texto variante="suave">{aviso.motivo}</Texto> : null}
    </View>
  );
}

/**
 * Cartão "Avisos enviados" da tela do WhatsApp (`docs/planos/whatsapp-historico-dos-avisos.md`): totais do mês, filtros
 * no painel lateral e a lista paginada no servidor, só para leitura. Filtros e página são estado do cartão (P2, "Filtro
 * de cartão"). Exige também `ALUNO_LER`; sem `FINANCEIRO_LER` a API não manda aviso de cobrança e o filtro não o oferece.
 * Carga própria: não espera a conferência dos modelos na Meta. Telefone e texto da mensagem não vêm da API.
 */
export function AvisosEnviados({ conectada }: {
  /** Indefinido = a conexão ainda não chegou (ou falhou): o vazio não diz que falta conectar. */
  conectada: boolean | undefined;
}) {
  const { pode } = useSessao();
  // Sem o financeiro a API só manda os avisos de compromisso, e os textos dizem isso.
  const comCobranca = pode('FINANCEIRO_LER');
  const [filtros, setFiltros] = useState(SEM_FILTROS_DE_AVISOS);
  const [pagina, setPagina] = useState(1);
  const pedido = pedidoDeAvisos(filtros);
  const carga = useCarregar(pode('ALUNO_LER') ? `whatsapp-avisos:${pagina}:${JSON.stringify(pedido)}` : null,
    () => listarAvisosEnviados(pedido, pagina - 1, TAMANHO_DA_PAGINA));

  if (!pode('ALUNO_LER') || (carga.erro && ehWhatsAppIndisponivel(carga.erro))) return null;

  const { dados } = carga;
  const velha = carga.dadosDeOutraChave;
  const chips = chipsDeAvisos(filtros);
  const filtrado = chips.length > 0;
  const semHistorico = !!dados && dados.total === 0 && !filtrado && !velha;
  const aplicar = (novos: FiltrosDeAvisos) => { setFiltros(novos); setPagina(1); };

  return (
    <Cartao titulo="Avisos enviados" descricao={`${comCobranca ? 'O que saiu' : 'Os avisos de compromisso que saíram'} pelo WhatsApp e por que algo não saiu. O histórico guarda 180 dias.`}>
      {dados && !semHistorico ? <TotaisDoMes mes={dados.mes} /> : null}
      {semHistorico || (!dados && !filtrado) ? null : (
        <BarraDeFiltros valor={filtros} aoAplicar={aplicar} limpo={SEM_FILTROS_DE_AVISOS} chips={chips}
          aoTirar={(c) => aplicar(semOFiltroDeAvisos(filtros, c as ChaveDoFiltroDeAvisos))}
          painelLateral={{ titulo: 'Filtros de avisos' }}
          resultado={{ itens: { um: 'aviso', varios: 'avisos' }, total: velha ? undefined : dados?.total, buscar: (r) => listarAvisosEnviados(pedidoDeAvisos(r), 0, 1).then((p) => p.total) }}
          arranjo="linhaUnica"
          fim={(
            <View accessibilityLiveRegion="polite" aria-live="polite">
              {dados && !velha ? <Texto variante="suave" numerico>{`${inteiroComMilhar(dados.total)} ${dados.total === 1 ? 'aviso' : 'avisos'}${filtrado ? ' neste filtro' : ''}`}</Texto> : null}
            </View>
          )}
          seletores={(atuais, mudar) => (
            <>
              <GrupoDoPainel titulo="Identificação" primeiro>
                <FiltroDeAluno valor={atuais.aluno} aoMudar={(aluno) => mudar({ ...atuais, aluno })} />
                <UmaOpcao rotulo="Aviso" opcoes={opcoesDeTipo(comCobranca)} valor={atuais.tipo} aoMudar={(tipo) => mudar({ ...atuais, tipo })} />
              </GrupoDoPainel>
              <GrupoDoPainel titulo="Situação">
                <UmaOpcao rotulo="Situação" opcoes={OPCOES_DE_SITUACAO} valor={atuais.situacao} aoMudar={(situacao) => mudar({ ...atuais, situacao })} />
              </GrupoDoPainel>
              <GrupoDoPainel titulo="Datas">
                <CamposDePeriodo regra="PLANEJAMENTO" valor={atuais.periodo} aoMudar={(periodo) => mudar({ ...atuais, periodo })} />
              </GrupoDoPainel>
            </>
          )} />
      )}
      {carga.erro ? <MensagemErro texto={`Não foi possível carregar os avisos. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : null}
      {!dados && carga.carregando ? <Esqueleto texto="Carregando os avisos enviados" cartoes={2} /> : null}
      {dados ? (
        <View style={velha ? estilos.esmaecido : null} pointerEvents={velha ? 'none' : 'auto'}>
          <Lista dados={dados} pagina={pagina} filtrado={filtrado} comCobranca={comCobranca} conectada={conectada} aoLimpar={() => aplicar(SEM_FILTROS_DE_AVISOS)} aoPrimeira={() => setPagina(1)} />
        </View>
      ) : null}
      {dados && !velha ? <Paginacao total={dados.total} pagina={pagina} aoMudar={setPagina} rotulo="Paginação dos avisos enviados" alvo={ALVO} /> : null}
    </Cartao>
  );
}

function Lista({ dados, pagina, filtrado, comCobranca, conectada, aoLimpar, aoPrimeira }: {
  dados: PaginaDeAvisosEnviados; pagina: number; filtrado: boolean; comCobranca: boolean; conectada: boolean | undefined; aoLimpar: () => void; aoPrimeira: () => void;
}) {
  const { largura, aoMedir } = useFaixaDeLargura();
  if (dados.itens.length > 0) {
    const paginas = Math.ceil(dados.total / TAMANHO_DA_PAGINA);
    return (
      <InicioDaPaginacao chave={ALVO} texto={paginas > 1 ? `Avisos enviados, página ${pagina} de ${paginas}` : null}>
        <View onLayout={aoMedir}>
          <Tabela rotulo="Avisos enviados" colunas={colunas(largura >= LARGURA_EM_COLUNAS)} linhas={dados.itens} chave={(a) => a.id} larguraMinima={LARGURA_EM_COLUNAS} vao={espaco(2)} />
        </View>
      </InicioDaPaginacao>
    );
  }
  if (dados.total > 0) {
    return <Vazio titulo="Esta página ficou vazia" texto="Os avisos mudaram desde que você abriu a lista." acao={{ rotulo: 'Ir para a primeira página', aoTocar: aoPrimeira }} nivel={3} />;
  }
  if (filtrado) return <Vazio titulo="Sem avisos neste filtro" texto="Tente outro aluno, aviso, situação ou período." acao={{ rotulo: 'Limpar filtros', aoTocar: aoLimpar }} nivel={3} />;
  if (conectada === false) {
    return <Vazio titulo="Falta conectar o WhatsApp" texto="Para os avisos começarem a sair:" itens={comIcones(PARA_COMECAR, [Link2, FileText, Bell])} nivel={3} />;
  }
  return <Vazio titulo={comCobranca ? 'Nenhum aviso ainda' : 'Nenhum aviso de compromisso ainda'} texto="O primeiro aviso aparece aqui assim que entrar na fila de envio." nivel={3} />;
}

function TotaisDoMes({ mes }: { mes: PaginaDeAvisosEnviados['mes'] }) {
  const totais = [['Enviados', mes.enviados], ['Lidos', mes.lidos], ['Com falha', mes.comFalha]] as const;
  return (
    <View role="group" aria-label="Este mês" style={estilos.totais}>
      <View style={estilos.rotuloDosTotais}>
        <Texto variante="rotulo">Este mês</Texto>
        <DicaDeTexto rotulo="Sobre os totais do mês" texto="Enviados inclui os entregues e os lidos. Os filtros não mudam estes totais." />
      </View>
      <GradeDeIndicadores minimo={MINIMO_DO_TOTAL}>
        {totais.map(([rotulo, n]) => <CartaoDeIndicador key={rotulo} rotulo={rotulo} valor={inteiroComMilhar(n)} estado={n === 0 ? 'zero' : 'valor'} tamanho="medio" lugar="cartao" tabular />)}
      </GradeDeIndicadores>
    </View>
  );
}

/** Um aluno, com a busca na API. Inclui os inativos: "Aluno inativo" é um dos motivos de o aviso não sair. */
function FiltroDeAluno({ valor, aoMudar }: { valor: FiltrosDeAvisos['aluno']; aoMudar: (aluno: FiltrosDeAvisos['aluno']) => void }) {
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);
  const termo = useAtrasado(busca.trim());
  const alunos = useCarregar(`avisos-alunos:${termo}:${pagina}`, () => listarAlunos({ busca: termo, pagina, tamanho: TAMANHO_DA_PAGINA, situacao: 'TODOS' }));
  const itens = alunos.dados?.itens ?? [];
  const temMais = !!alunos.dados && (pagina + 1) * TAMANHO_DA_PAGINA < alunos.dados.total;
  return (
    <EscolhaEmFolha rotulo="Aluno" valor={valor?.id ?? ''} rotuloDoValor={valor?.nome ?? 'Todos os alunos'} carregando={alunos.carregando}
      opcoes={[...(termo || pagina ? [] : [{ valor: '', rotulo: 'Todos os alunos' }]), ...itens.map((a) => ({ valor: a.id, rotulo: a.nome }))]}
      aoMudar={(id) => { const a = itens.find((i) => i.id === id); aoMudar(a ? { id: a.id, nome: a.nome } : null); }}
      busca={{ valor: busca, rotulo: 'Buscar aluno', aoMudar: (v) => { setBusca(v); setPagina(0); } }}
      textoVazio="Nenhum aluno encontrado."
      rodape={(
        <>
          {pagina > 0 || temMais ? (
            <LinhaDeAcoes>
              {pagina > 0 ? <Botao rotulo="Alunos anteriores" tipo="secundario" aoTocar={() => setPagina(pagina - 1)} /> : null}
              {temMais ? <Botao rotulo="Próximos alunos" tipo="secundario" aoTocar={() => setPagina(pagina + 1)} /> : null}
            </LinhaDeAcoes>
          ) : null}
          {alunos.erro ? <MensagemErro texto={textoDoErro(alunos.erro)} erro={alunos.erro} tentarDeNovo={alunos.recarregar} /> : null}
        </>
      )} />
  );
}

const estilos = StyleSheet.create({
  situacao: { gap: espaco(0.5), alignItems: 'flex-start' },
  comMotivo: { paddingVertical: espaco(1) },
  totais: { gap: espaco(0.5) },
  rotuloDosTotais: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  esmaecido: { opacity: 0.6 },
});
