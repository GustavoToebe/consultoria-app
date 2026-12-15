import { QrCode } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View, type TextStyle } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { lerDetalhesAsaasMinhaConta } from '../../api/minhaContaAsaas';

import type { CobrancaDaConta, ConsumoDoPlano, ItemDoConsumo, MinhaConta } from '../../api/tipos';
import { calcularResumoAbatimentoSplit, type ResumoAbatimentoSplit } from '../../dominio/checkoutTransparente';
import { oferecerPlanos } from '../../dominio/assinatura';
import { avisoSemEmail, mailtoDoSuporte } from '../../dominio/emailDeEntrada';
import { plataformaDoApp } from '../../dominio/financeiro';
import { centavosParaTela, dataCurta, dataParaTela, dataHoraParaTela, moedaParaTela, SEM_DADO } from '../../dominio/formatos';
import {
  competenciaParaTela,
  contatosOrdenados,
  enderecoParaTela,
  estadoDoConsumoParaTela,
  faturasDaMaisRecente,
  fracaoDoConsumo,
  mostrarPagarNaConta,
  nomeDoContato,
  periodicidadeParaTela,
  resumoFinanceiro,
  situacaoComercialParaTela,
  situacaoDaCobrancaParaTela,
  tomDoUso,
  usoParaTela,
  valorDaAssinatura,
} from '../../dominio/minhaConta';
import { CONTATO_DO_SUPORTE } from '../../dominio/produto';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { abrirEmailDoSuporte } from '../../ui/abrirEmailDoSuporte';
import { useAviso } from '../../ui/Aviso';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Divisor } from '../../ui/Divisor';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { BotaoPagarLinkExterno } from './BotaoPagarLinkExterno';
import { CartaoAssinar } from './CartaoAssinar';
import { FolhaPagamentoCentralAsaas } from './FolhaPagamentoCentralAsaas';

/** Números na fonte do app com algarismos tabulares (14/12), nunca a mono do `numerico`. */
const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };

/** Rótulo pequeno em cima, valor embaixo; ausência de dado é "—". */
function Fato({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  return (
    <View style={estilos.fato}>
      <Texto variante="pequeno" cor="suave">{rotulo}</Texto>
      <Texto style={TABULAR}>{valor ? valor : SEM_DADO}</Texto>
    </View>
  );
}

/** "Teste até 20/12" enquanto dura; "Seu teste terminou em 20/12" depois (o `vigenteAte` é o último dia valendo). */
function textoDoTeste(c: MinhaConta['contratacao'], testeEncerrado: boolean): string | undefined {
  if (testeEncerrado) return c.vigenteAte ? `Seu teste terminou em ${dataCurta(c.vigenteAte)}.` : 'Seu teste terminou.';
  return c.situacaoComercial === 'TRIAL' && c.vigenteAte ? `Teste até ${dataCurta(c.vigenteAte)}.` : undefined;
}

/**
 * Sua assinatura: plano e situação, valor, datas da contratação e os adicionais (quando a Minha conta existe) e, enquanto há
 * teste ou ainda não há contratação (404), a escolha do plano (`CartaoAssinar`, logo abaixo, na mesma coluna).
 */
export function SuaAssinatura({ conta, aoAtualizar }: { conta: MinhaConta | null; aoAtualizar: () => void }) {
  const { testeEncerrado } = useSessao();
  const oferecer = oferecerPlanos({ situacaoComercial: conta?.contratacao.situacaoComercial, testeEncerrado, contaExiste: conta !== null });
  return (
    <View style={[estilos.coluna, estilos.cresce]}>
      {conta ? <CartaoAssinatura conta={conta} testeEncerrado={testeEncerrado} semAdicionais={oferecer && (conta.contratacao.adicionais ?? []).length === 0} /> : null}
      {oferecer ? <CartaoAssinar conta={conta} recarregarConta={aoAtualizar} /> : null}
    </View>
  );
}

function CartaoAssinatura({ conta, testeEncerrado, semAdicionais }: { conta: MinhaConta; testeEncerrado: boolean; semAdicionais: boolean }) {
  const c = conta.contratacao;
  const situacao = situacaoComercialParaTela(c.situacaoComercial);
  const adicionais = c.adicionais ?? [];
  const teste = textoDoTeste(c, testeEncerrado);
  return (
    <Cartao titulo="Sua assinatura" preencher style={estilos.cresce}>
      <View style={estilos.planoESelo}>
        <Texto variante="titulo">{c.planoNome ?? SEM_DADO}</Texto>
        <Selo texto={situacao.texto} tipo={situacao.tipo} />
      </View>
      {teste ? <Texto style={TABULAR}>{teste}</Texto> : null}
      {c.nomeInstancia ? <Texto variante="suave">{`Consultoria: ${c.nomeInstancia}`}</Texto> : null}
      <Texto variante="titulo" style={TABULAR}>{valorDaAssinatura(c.valor, c.periodicidade)}</Texto>
      <View style={estilos.fatos}>
        <Fato rotulo="Periodicidade" valor={periodicidadeParaTela(c.periodicidade)} />
        <Fato rotulo="Vencimento" valor={c.diaVencimento ? `todo dia ${c.diaVencimento}` : null} />
        <Fato rotulo="Início" valor={dataParaTela(c.inicio)} />
        <Fato rotulo="Vigente até" valor={c.vigenteAte ? dataParaTela(c.vigenteAte) : 'Sem data de término'} />
      </View>
      {semAdicionais ? null : (
        <>
          <Divisor />
          <View style={estilos.bloco}>
            <Texto variante="secao" nivel={3}>Adicionais</Texto>
            {adicionais.length === 0 ? <Texto variante="suave">Nenhum adicional contratado.</Texto> : adicionais.map((a) => (
              <View key={a.nome} style={estilos.linhaEntre}>
                <Texto>{a.nome}</Texto>
                <Texto variante="suave" style={TABULAR}>{`Quantidade: ${a.quantidade}`}</Texto>
              </View>
            ))}
          </View>
        </>
      )}
    </Cartao>
  );
}

/** Seção sem os dados comerciais ainda (404: consultoria em teste, antes de assinar). */
export function SemContaAinda({ titulo }: { titulo: string }) {
  return (
    <Cartao titulo={titulo} preencher style={estilos.cresce}>
      <Vazio titulo="Conta ainda não disponível" texto="Os dados comerciais aparecem aqui depois que você assinar um plano, em Sua assinatura." />
    </Cartao>
  );
}

function ItemDeConsumo({ item }: { item: ItemDoConsumo }) {
  const { cores } = useTema();
  const estado = estadoDoConsumoParaTela(item.estado);
  const fracao = fracaoDoConsumo(item);
  const tom = tomDoUso(item.estado);
  return (
    <View testID={`consumo-${item.codigo}`} style={estilos.bloco}>
      <Texto variante="rotulo">{item.nome}</Texto>
      <View style={estilos.numeroESelo}>
        <Texto variante="titulo" style={TABULAR}>{String(item.usado)}</Texto>
        {item.limite === null ? <Selo texto="Sem limite" tipo="neutro" /> : null}
      </View>
      {fracao === null ? null : (
        <>
          <BarraProgresso feitas={Math.round(fracao * 1000)} total={1000} cor={tom ? cores[tom] : undefined}
            rotulo={`Uso de ${item.nome}`} valorEmTexto={`${usoParaTela(item)}, ${estado.texto.toLowerCase()}`} />
          <View style={estilos.linhaEntre}>
            <Texto variante="suave" style={TABULAR}>{usoParaTela(item)}</Texto>
            <Texto variante="suave">{estado.texto}</Texto>
          </View>
        </>
      )}
    </View>
  );
}

/** Consumo do plano (uma vez só na página): uso real contra os limites. Sem limite configurado: só o número e "Sem limite". */
export function CartaoConsumo({ consumo, erro, recarregar }: { consumo: ConsumoDoPlano | undefined; erro: unknown; recarregar: () => void }) {
  return (
    <Cartao titulo="Consumo do plano" preencher style={estilos.cresce}
      rodape={consumo ? <Texto variante="suave" style={TABULAR}>{`Atualizado em ${dataHoraParaTela(consumo.consultadoEm)}`}</Texto> : undefined}>
      {/* 404: sem contratação ainda não há consumo a mostrar (não é erro). */}
      {erro instanceof ErroApi && erro.status === 404 ? <Texto variante="suave">O consumo aparece aqui depois que você assinar um plano.</Texto>
        : erro ? <MensagemErro texto={textoDoErro(erro)} tentarDeNovo={recarregar} erro={erro} />
        : !consumo ? <Esqueleto />
          : consumo.itens.map((i, n) => (
            <View key={i.codigo} style={estilos.bloco}>
              {n > 0 ? <Divisor /> : null}
              <ItemDeConsumo item={i} />
            </View>
          ))}
    </Cartao>
  );
}

function BlocoDoSplit({ resumo }: { resumo: ResumoAbatimentoSplit }) {
  const { cores } = useTema();
  return (
    <View style={estilos.bloco}>
      <View style={estilos.linhaEntre}>
        <Texto variante="secao" nivel={3}>{resumo.tituloModo}</Texto>
        <Selo
          texto={resumo.quitadoNoMes ? 'Fatura quitada pelo Split' : `Split ${resumo.percentualFormatado}`}
          tipo={resumo.quitadoNoMes ? 'sucesso' : 'neutro'}
        />
      </View>
      <Texto variante="suave">{resumo.descricaoModo}</Texto>
      {resumo.modo === 'ABATER_MENSALIDADE' ? (
        <>
          <View style={estilos.fatos}>
            <Fato rotulo="Fatura mensal" valor={centavosParaTela(resumo.metaMensalCentavos)} />
            <Fato rotulo="Abatido pelas cobranças no mês" valor={centavosParaTela(resumo.abatidoMesCentavos)} />
            <Fato rotulo="Saldo restante no mês" valor={centavosParaTela(resumo.restanteAbaterCentavos)} />
          </View>
          <View style={estilos.linhaEntre}>
            <Texto variante="pequeno">Progresso do abatimento automático</Texto>
            <Texto variante="pequeno" style={TABULAR}>{`${resumo.progressoPercentual}%`}</Texto>
          </View>
          <BarraProgresso
            feitas={resumo.progressoPercentual}
            total={100}
            cor={resumo.quitadoNoMes ? cores.sucesso : cores.acao}
            rotulo="Progresso do abatimento da mensalidade pelo Split"
            valorEmTexto={`${resumo.progressoPercentual}% abatido`}
          />
        </>
      ) : (
        <Fato rotulo="Percentual retido por cobrança" valor={resumo.percentualFormatado} />
      )}
      <Divisor />
    </View>
  );
}

/** Faturas: Split (quando ativo) e a tabela das cobranças, da mais recente para a mais antiga. */
export function CartaoFaturas({ conta, aoAtualizar }: { conta: MinhaConta; aoAtualizar?: () => void }) {
  const [cobrancaCheckout, setCobrancaCheckout] = useState<CobrancaDaConta | null>(null);
  const { overtrainingPayHabilitado, pagarNoIos, pagarNoAndroid } = useSessao();
  const detalhesAsaas = lerDetalhesAsaasMinhaConta(conta);
  const resumoSplit = calcularResumoAbatimentoSplit(detalhesAsaas.politicaSplit);
  const resumo = resumoFinanceiro(conta.cobrancas);
  const faturas = faturasDaMaisRecente(conta.cobrancas);
  // Sem o Overtraining Pay ligado no servidor (sem credenciais do Asaas), nada dele aparece: só o "Pagar" pelo checkout da Central.
  const noApp = detalhesAsaas.suportaCheckoutTransparente && overtrainingPayHabilitado;
  // No celular o "Pagar" segue a chave da plataforma; sem ela a linha só informa vencimento e pagamento.
  const pagavel = (c: CobrancaDaConta) => mostrarPagarNaConta(c, conta.previa, plataformaDoApp(Platform.OS), { pagarNoIos, pagarNoAndroid });
  const colunas: ColunaDaTabela<CobrancaDaConta>[] = [
    { chave: 'competencia', titulo: 'Competência', principal: true, flex: 1.3, render: (c) => <Texto style={TABULAR}>{competenciaParaTela(c.competenciaInicio, c.competenciaFim)}</Texto> },
    { chave: 'vencimento', titulo: 'Vencimento', render: (c) => <Texto style={TABULAR}>{dataParaTela(c.vencimento) || SEM_DADO}</Texto> },
    { chave: 'valor', titulo: 'Valor', alinhar: 'direita', render: (c) => <Texto style={TABULAR}>{moedaParaTela(c.valor)}</Texto> },
    {
      chave: 'situacao', titulo: 'Situação', flex: 1.2, render: (c) => {
        const situacao = situacaoDaCobrancaParaTela(c);
        return (
          <View style={estilos.situacao}>
            <Selo texto={situacao.texto} tipo={situacao.tipo} />
            {c.pagoEm ? <Texto variante="pequeno" cor="suave" style={TABULAR}>{`Paga em ${dataParaTela(c.pagoEm)}`}</Texto> : null}
          </View>
        );
      },
    },
  ];
  if (faturas.some(pagavel)) {
    colunas.push({
      chave: 'acoes', titulo: 'Ações', acao: true, largura: 150, render: (c) => !pagavel(c) ? null : noApp
        ? <Botao rotulo="Pagar no app" Icone={QrCode} tipo="secundario" aoTocar={() => setCobrancaCheckout(c)} />
        : <BotaoPagarLinkExterno cobrancaId={c.id} />,
    });
  }
  return (
    <Cartao titulo="Faturas" preencher style={estilos.cresce}
      acoes={(
        <View style={estilos.selos}>
          {resumo.vencidas > 0 ? <Selo texto={`${resumo.vencidas} ${resumo.vencidas === 1 ? 'vencida' : 'vencidas'}`} tipo="perigo" /> : null}
          <Selo texto={`${resumo.emAberto} em aberto`} tipo={resumo.emAberto > 0 ? 'atencao' : 'neutro'} />
        </View>
      )}>
      {resumoSplit ? <BlocoDoSplit resumo={resumoSplit} /> : null}
      {faturas.length === 0
        ? <Vazio titulo="Sem faturas" texto="Nenhuma fatura registrada para esta consultoria." />
        : <Tabela rotulo="Faturas" colunas={colunas} linhas={faturas} chave={(c) => c.id} />}
      <FolhaPagamentoCentralAsaas
        cobranca={cobrancaCheckout}
        documentoPadrao={conta.cliente.documento}
        aoFechar={() => setCobrancaCheckout(null)}
        aoConfirmarPagamento={() => aoAtualizar?.()}
      />
    </Cartao>
  );
}

/** Cadastro da consultoria como a Central o tem (aqui só consulta); para alterar, o e-mail do suporte. */
export function CartaoCadastro({ conta }: { conta: MinhaConta }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { cliente } = conta;
  const endereco = enderecoParaTela(cliente.endereco);
  const contatos = contatosOrdenados(cliente.contatos);
  // Sem um endereço de suporte válido o botão não aparece (nada que não leve a lugar nenhum).
  const suporte = mailtoDoSuporte(CONTATO_DO_SUPORTE) ? CONTATO_DO_SUPORTE : null;
  return (
    <Cartao titulo="Cadastro" preencher style={estilos.cresce}
      rodape={suporte ? (
        <Botao rotulo="Falar com o suporte" rotuloAcessivel="Falar com o suporte (abre o seu e-mail)" tipo="secundario"
          aoTocar={() => void abrirEmailDoSuporte().then((ok) => { if (!ok) avisar(avisoSemEmail(suporte), 'perigo'); })} />
      ) : undefined}>
      <View style={estilos.bloco}>
        <Texto variante="secao" nivel={3}>Consultoria</Texto>
        <ListaDeDados arranjo={{ rotulo: { fracao: 0.34, maximo: 120 }, empilharAbaixoDe: 240 }}>
          <LinhaDeDado rotulo="Nome" valor={cliente.nome} />
          <LinhaDeDado rotulo="Documento" valor={cliente.documento}
            conteudo={<Texto style={TABULAR}>{cliente.documento}</Texto>} />
          <LinhaDeDado rotulo="Endereço" valor={endereco.join(', ')}
            conteudo={<View>{endereco.map((l) => <Texto key={l} style={TABULAR}>{l}</Texto>)}</View>} />
        </ListaDeDados>
      </View>
      <View style={estilos.bloco}>
        <Texto variante="secao" nivel={3}>Contatos</Texto>
        {contatos.length === 0 ? <Texto variante="suave">Nenhum contato cadastrado.</Texto> : contatos.map((c, i) => {
          const nome = nomeDoContato(c);
          return (
            <View key={`${c.email ?? c.nome ?? i}`} role="group" aria-label={nome ?? (c.principal ? 'Contato principal' : 'Contato')}
              style={[estilos.contato, i > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
              {nome || c.principal ? (
                <View style={estilos.numeroESelo}>
                  {nome ? <Texto variante="rotulo">{nome}</Texto> : null}
                  {c.principal ? <Selo texto="Principal" tipo="neutro" /> : null}
                </View>
              ) : null}
              <Texto variante="suave">{c.email ?? SEM_DADO}</Texto>
              <Texto variante="suave" style={TABULAR}>{c.telefone ?? SEM_DADO}</Texto>
            </View>
          );
        })}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  cresce: { flexGrow: 1 },
  coluna: { gap: espaco(3) },
  bloco: { gap: espaco(1) },
  fato: { gap: 2, minWidth: 120 },
  fatos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(4), rowGap: espaco(1.5) },
  planoESelo: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1.5) },
  numeroESelo: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  linhaEntre: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
  situacao: { gap: 2, alignItems: 'flex-start' },
  selos: { flexDirection: 'row', gap: espaco(1), flexWrap: 'wrap' },
  contato: { gap: 2, paddingTop: espaco(1) },
});
