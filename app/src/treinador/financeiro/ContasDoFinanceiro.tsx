import { router } from 'expo-router';
import { Archive, Copy, Ellipsis, Pencil, Trash2, WalletCards } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ContaFinanceira, Contas, OrigemDoRecebimento, Transferencia } from '../../api/financeiroTipos';
import { arquivarConta, definirContaPadrao, excluirConta, listarTransferencias } from '../../api/rotas';
import { detalheDaConta, temDadosGuardados } from '../../dominio/contaBancaria';
import { SEM_CONTA } from '../../dominio/filtrosDoFinanceiro';
import { centavosParaTela, dataParaTela } from '../../dominio/formatos';
import { contagemParaTela, contasParaEscolher, origensParaEscolher, ROTULO_DA_ORIGEM } from '../../dominio/movimentacoes';
import { paginar, textoDaPagina } from '../../dominio/paginacao';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { InicioDaPaginacao, Paginacao } from '../../ui/Paginacao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { CampoDaConta } from './CampoDaConta';
import { avisoDeConflito, ehConflito } from './comum';
import { FolhaDaConta } from './FolhaDaConta';
import { FolhaDaTransferencia } from './FolhaDaTransferencia';
import { FolhaDosDadosDaConta } from './FolhaDosDadosDaConta';
import { FolhaSemConta } from './FolhaSemConta';
import { depoisDoMenu } from './MenuDaCobranca';
import { SeloDoBanco } from './SeloDoBanco';

const POR_PAGINA = 50;
const LISTA = 'transferencias';

/**
 * Contas de Movimentações: o saldo registrado de cada uma, onde cai cada recebimento e as transferências. O saldo vem pronto da API
 * e é o do app, não o do banco. Conta com movimentação só arquiva; sem conta, nada é adivinhado: o aviso leva a definir.
 */
export function ContasDoFinanceiro({ podeAlterar, contas, acao, aoMudarAcao }: {
  podeAlterar: boolean;
  contas: { dados?: Contas; erro?: unknown; carregando: boolean; recarregar: () => void };
  /** "Nova conta" e "Transferir" ficam em cima, na linha do Extrato e das Contas. */
  acao: 'nova' | 'transferir' | null;
  aoMudarAcao: (a: 'nova' | 'transferir' | null) => void;
}) {
  const { avisar } = useAviso();
  const { recebimentoOnlineHabilitado, overtrainingPayHabilitado, kiwifyHabilitada, suporte } = useSessao();
  // A sessão de suporte da Central não cria, edita, copia, arquiva nem exclui conta (a API recusa): trocar o número desviaria um pagamento.
  const podeMexer = podeAlterar && !suporte;
  const [menu, setMenu] = useState<ContaFinanceira | null>(null);
  const [copiando, setCopiando] = useState<ContaFinanceira | null>(null);
  const [editando, setEditando] = useState<ContaFinanceira | null>(null);
  const [confirmando, setConfirmando] = useState<{ que: 'arquivar' | 'excluir'; conta: ContaFinanceira } | null>(null);
  const [transferencia, setTransferencia] = useState<Transferencia | null>(null);
  const [definindo, setDefinindo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [pagina, setPagina] = useState(0);
  const transferencias = useCarregar(`${LISTA}|${pagina}`, () => listarTransferencias(pagina));
  const dados = contas.dados;
  const recarregar = () => { contas.recarregar(); transferencias.recarregar(); };

  const agir = (que: 'arquivar' | 'desarquivar' | 'excluir', conta: ContaFinanceira) => {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    (que === 'excluir' ? excluirConta(conta.id, conta.versao) : arquivarConta(conta.id, que === 'arquivar')).then(
      () => {
        setEnviando(false);
        setConfirmando(null);
        avisar(que === 'excluir' ? 'Conta excluída.' : que === 'arquivar' ? `${conta.nome} arquivada.` : `${conta.nome} voltou para a lista.`, 'sucesso');
        recarregar();
      },
      (e: unknown) => {
        setEnviando(false);
        if (ehConflito(e)) { setConfirmando(null); avisar(avisoDeConflito('A conta foi alterada'), 'neutro'); recarregar(); return; }
        if (que === 'desarquivar') avisar(textoDoErro(e), 'perigo');
        else setErro(e);
      },
    );
  };

  const lista = (dados: Contas) => {
    const ativas = contasParaEscolher(dados.contas);
    const arquivadas = dados.contas.filter((c) => c.arquivada);
    const paginas = paginar(transferencias.dados?.total ?? 0, pagina + 1, POR_PAGINA);
    const nomeDa = (id: string) => dados.contas.find((c) => c.id === id)?.nome ?? '—';
    const semConta = contagemParaTela(dados.semConta);
    const origens = origensParaEscolher(dados.padroes, { OVERTRAINING_PAY: overtrainingPayHabilitado, INFINITEPAY: recebimentoOnlineHabilitado, KIWIFY: kiwifyHabilitada });
    if (dados.contas.length === 0) {
      return (
        <Vazio Icone={WalletCards} titulo="Nenhuma conta" texto={podeMexer
          ? 'Cadastre o banco, o dinheiro em mãos e a conta de recebimento para ver quanto há em cada lugar.' : 'As contas cadastradas pela equipe aparecem aqui.'}
          acao={podeMexer ? { rotulo: 'Cadastrar a primeira conta', aoTocar: () => aoMudarAcao('nova'), tipo: 'secundario' } : undefined} />
      );
    }

    return (
      <View style={estilos.coluna}>
        {semConta ? (
          <Alerta tom="atencao" titulo={`${semConta} sem conta`} texto="Ficam fora dos saldos até você dizer em que conta entraram ou saíram.">
            {podeAlterar && ativas.length > 0 ? (
              <View style={estilos.acaoDoAlerta}>
                <Botao rotulo="Definir conta" tipo="secundario" aoTocar={() => setDefinindo(true)} />
                {/* Um a um: o Extrato de todos os meses, só com o que está sem conta, com a caixa de marcar. */}
                <Botao rotulo="Escolher um a um" tipo="secundario" aoTocar={() => router.setParams({ parte: undefined, conta: SEM_CONTA, mes: 'todos', de: undefined, ate: undefined, tipo: undefined, categoria: undefined, busca: undefined })} />
              </View>
            ) : null}
          </Alerta>
        ) : null}
        <View style={estilos.saldo} accessible accessibilityLabel={`Saldo somado: ${centavosParaTela(dados.saldoSomadoCentavos)}. Calculado pelo que está registrado no app, não pelo banco.`}>
          <Texto variante="rotulo">Saldo somado</Texto>
          <Texto variante="destaque" numerico>{centavosParaTela(dados.saldoSomadoCentavos)}</Texto>
          <Texto variante="suave">Calculado pelo que está registrado no app, não pelo banco.</Texto>
        </View>
        {ativas.length > 0 ? (
          <Grade gap={espaco(1.5)} ultimaLinha="esticar">
            {ativas.map((c) => <CartaoDaConta key={c.id} conta={c} aoAbrirMenu={podeMexer ? () => setMenu(c) : undefined} />)}
          </Grade>
        ) : <Texto variante="suave">Todas as contas estão arquivadas.</Texto>}
        <OndeCai dados={dados} origens={origens} podeAlterar={podeAlterar && ativas.length > 0} aoMudar={contas.recarregar} nomeDa={nomeDa} />
        {transferencias.erro ? <MensagemErro texto={textoDoErro(transferencias.erro)} erro={transferencias.erro} tentarDeNovo={transferencias.recarregar} /> : null}
        {transferencias.dados && transferencias.dados.total > 0 ? (
          <InicioDaPaginacao chave={LISTA} texto={paginas.totalDePaginas > 1 ? `Transferências, ${textoDaPagina(paginas).toLowerCase()}` : null}>
            <Cartao titulo="Transferências" descricao="Entre as suas contas. Não entram como receita nem despesa.">
              <View role="list" aria-label="Transferências" style={estilos.lista}>
                {transferencias.dados.itens.map((t) => {
                  const texto = { titulo: `${nomeDa(t.origemId)} para ${nomeDa(t.destinoId)}`, detalhe: `${centavosParaTela(t.valorCentavos)} · ${dataParaTela(t.data)}${t.descricao ? ` · ${t.descricao}` : ''}` };
                  return podeAlterar ? <ItemDeLista key={t.id} {...texto} rotulo={`Abrir transferência de ${texto.titulo}, ${centavosParaTela(t.valorCentavos)}`} aoTocar={() => setTransferencia(t)} />
                    : <CampoLeitura key={t.id} rotulo={texto.titulo} valor={texto.detalhe} />;
                })}
              </View>
              <Paginacao total={transferencias.dados.total} pagina={pagina + 1} tamanho={POR_PAGINA} aoMudar={(p) => setPagina(p - 1)} rotulo="Paginação das transferências" alvo={LISTA} />
            </Cartao>
          </InicioDaPaginacao>
        ) : null}
        {arquivadas.length > 0 ? (
          <Cartao titulo={`Arquivadas (${arquivadas.length})`} recolhivel>
            <View role="list" aria-label="Contas arquivadas" style={estilos.lista}>
              {arquivadas.map((c) => (
                <View key={c.id} role="listitem" style={estilos.linha}>
                  <View style={estilos.textos}><Texto variante="bloco" numberOfLines={2}>{c.nome}</Texto><Texto variante="suave" numerico>{centavosParaTela(c.saldoCentavos)}</Texto></View>
                  {podeAlterar ? <Botao rotulo="Desarquivar" rotuloAcessivel={`Desarquivar ${c.nome}`} tipo="secundario" tamanho="pequeno" aoTocar={() => agir('desarquivar', c)} desabilitado={enviando} /> : null}
                </View>
              ))}
            </View>
          </Cartao>
        ) : null}
        {menu ? (
          <FolhaDeAcoes titulo={menu.nome} aoFechar={() => setMenu(null)} acoes={[
            { rotulo: 'Editar conta', Icone: Pencil, aoTocar: () => depoisDoMenu(() => setEditando(menu)) },
            temDadosGuardados(menu) ? { rotulo: 'Copiar dados da conta', detalhe: 'Titular, agência e número. Fica na auditoria.', Icone: Copy, aoTocar: () => depoisDoMenu(() => setCopiando(menu)) } : null,
            { rotulo: 'Arquivar conta', detalhe: 'Sai das escolhas e do saldo somado. O histórico fica.', Icone: Archive, aoTocar: () => depoisDoMenu(() => setConfirmando({ que: 'arquivar', conta: menu })) },
            menu.temMovimentacao ? null : { rotulo: 'Excluir conta', Icone: Trash2, perigo: true, aoTocar: () => depoisDoMenu(() => setConfirmando({ que: 'excluir', conta: menu })) },
          ]} />
        ) : null}
        <PainelConfirmacao visivel={confirmando !== null} titulo={`${confirmando?.que === 'excluir' ? 'Excluir' : 'Arquivar'} ${confirmando?.conta.nome ?? ''}?`}
          mensagem={confirmando?.que === 'excluir' ? 'Esta conta não tem movimentação. Esta ação não pode ser desfeita.'
            : 'O que já foi registrado nela fica. Ela sai das escolhas, de “Onde cai cada recebimento”, das repetições e do que ainda está a pagar, que ficam sem conta.'}
          rotuloConfirmar={confirmando?.que === 'excluir' ? 'Excluir conta' : 'Arquivar conta'} rotuloCancelar="Voltar" perigo={confirmando?.que === 'excluir'} carregando={enviando}
          aoConfirmar={() => { if (confirmando) agir(confirmando.que, confirmando.conta); }} aoCancelar={() => { setConfirmando(null); setErro(null); }}>
          {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
        </PainelConfirmacao>
        {definindo ? <FolhaSemConta contas={ativas} semConta={dados.semConta} origens={origens} aoMudar={recarregar} aoFechar={() => setDefinindo(false)} /> : null}
      </View>
    );
  };

  // As folhas ficam sempre no mesmo lugar da árvore, com ou sem a lista: a recarga que falha, ou a primeira conta que aparece, não as
  // monta de novo. Remontar perderia o que foi digitado e o `pedidoId`, e "Criar conta" de novo faria duas contas.
  return (
    <>
      {dados ? lista(dados) : contas.erro ? <MensagemErro texto={textoDoErro(contas.erro)} erro={contas.erro} tentarDeNovo={contas.recarregar} /> : <Esqueleto texto="Carregando as contas" />}
      {acao === 'nova' || editando ? <FolhaDaConta comAtalho key={editando?.id ?? 'nova'} conta={editando} contas={dados?.contas} aoMudar={recarregar} aoFechar={() => { aoMudarAcao(null); setEditando(null); }} /> : null}
      {acao === 'transferir' || transferencia ? (
        <FolhaDaTransferencia key={transferencia?.id ?? 'nova'} contas={dados?.contas} original={transferencia} aoMudar={recarregar} aoFechar={() => { aoMudarAcao(null); setTransferencia(null); }} />
      ) : null}
      {copiando ? <FolhaDosDadosDaConta conta={copiando} aoFechar={() => setCopiando(null)} /> : null}
    </>
  );
}

function CartaoDaConta({ conta: c, aoAbrirMenu }: { conta: ContaFinanceira; aoAbrirMenu?: () => void }) {
  return (
    <Cartao style={estilos.cresce}>
      <View style={estilos.linha}>
        <SeloDoBanco codigo={c.bancoCodigo} tipo={c.tipo} />
        <View style={estilos.textos}>
          <Texto variante="bloco" numberOfLines={2} accessibilityRole="header" aria-level={2}>{c.nome}</Texto>
          <Texto variante="pequeno">{detalheDaConta(c)}</Texto>
        </View>
        {aoAbrirMenu ? <IconeBotao Icone={Ellipsis} rotulo={`Ações de ${c.nome}`} aoTocar={aoAbrirMenu} /> : null}
      </View>
      <View>
        <Texto variante="titulo" numerico>{centavosParaTela(c.saldoCentavos)}</Texto>
        <Texto variante="pequeno">{`Desde ${dataParaTela(c.dataInicial)}, com ${centavosParaTela(c.saldoInicialCentavos)}`}</Texto>
      </View>
    </Cartao>
  );
}

/** A conta padrão de cada forma de recebimento; muda na hora e só vale daqui em diante. */
function OndeCai({ dados, origens, podeAlterar, aoMudar, nomeDa }: {
  dados: Contas; origens: readonly OrigemDoRecebimento[]; podeAlterar: boolean; aoMudar: () => void; nomeDa: (id: string) => string;
}) {
  const { avisar } = useAviso();
  // A escolha aparece na hora; se a API recusar, volta ao que está gravado.
  const [mudando, setMudando] = useState<{ origem: OrigemDoRecebimento; contaId: string | null } | null>(null);
  const contaDa = (o: OrigemDoRecebimento) => dados.padroes.find((p) => p.origem === o)?.contaId ?? null;
  const mudar = (origem: OrigemDoRecebimento, contaId: string | null) => {
    if (mudando || contaId === contaDa(origem)) return;
    setMudando({ origem, contaId });
    definirContaPadrao({ origem, contaId }).then(
      () => { avisar('Salvo. Vale para os próximos recebimentos.', 'sucesso'); aoMudar(); },
      (e: unknown) => avisar(textoDoErro(e), 'perigo'),
    ).finally(() => setMudando(null));
  };
  return (
    <Cartao titulo="Onde cai cada recebimento" descricao="Vale para os próximos. O que já entrou não muda de conta.">
      <Grade gap={espaco(2)} ultimaLinha="esticar">
        {origens.map((o) => (podeAlterar ? (
          <CampoDaConta key={o} rotulo={ROTULO_DA_ORIGEM[o]} contas={dados.contas} valor={mudando?.origem === o ? mudando.contaId : contaDa(o)} aoMudar={(id) => mudar(o, id)}
            desabilitado={mudando !== null} />
        ) : <CampoLeitura key={o} rotulo={ROTULO_DA_ORIGEM[o]} valor={contaDa(o) ? nomeDa(contaDa(o) as string) : 'Sem conta'} />))}
      </Grade>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  saldo: { gap: espaco(0.25) },
  acaoDoAlerta: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), marginTop: espaco(1) },
  cresce: { flexGrow: 1 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  lista: { gap: espaco(1) },
});
