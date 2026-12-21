import { Copy, QrCode } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View, type TextStyle } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { lerDetalhesAsaasMinhaConta } from '../../api/minhaContaAsaas';

import type { CobrancaDaConta, ConsumoDoPlano, ItemDoConsumo, MinhaConta } from '../../api/tipos';
import { calcularResumoAbatimentoSplit, type ResumoAbatimentoSplit } from '../../dominio/checkoutTransparente';
import { oferecerPlanos } from '../../dominio/assinatura';
import { avisoSemEmail, mailtoDoSuporte } from '../../dominio/emailDeEntrada';
import { centavosParaTela, dataCurta, dataParaTela, dataHoraParaTela, moedaParaTela, SEM_DADO } from '../../dominio/formatos';
import {
  competenciaParaTela,
  contatosOrdenados,
  enderecoParaTela,
  estadoDoConsumoParaTela,
  faturasDaMaisRecente,
  fracaoDoConsumo,
  nomeDoContato,
  periodicidadeParaTela,
  mostrarPagarNaConta,
  podePagar,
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
import { CartaoDeIndicador } from '../../ui/CartaoDeIndicador';
import { Divisor } from '../../ui/Divisor';
import { Esqueleto } from '../../ui/Esqueleto';
import { IconeBotao } from '../../ui/IconeBotao';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { BotaoWhatsAppDaConta, CartaoAssinar, CONTRATAR_E_PAGAR_NO_APP } from './CartaoAssinar';
import { CartaoAssinarOnline } from './CartaoAssinarOnline';
import { BotaoPagarLinkExterno } from './BotaoPagarLinkExterno';
import { FolhaPagamentoCentralAsaas } from './FolhaPagamentoCentralAsaas';
import { plataformaDoApp } from '../../dominio/financeiro';
import { copiarTexto } from '../financeiro/comum';
import { ultimoDiaDoTeste } from '../../dominio/prazoTeste';

/** Números na fonte do app com algarismos tabulares (14/12), nunca a mono do `numerico`. */
const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };
/** Os dois limites lado a lado na coluna de 1/3 (a célula padrão da grade, 250, só cabe sozinha ali). */
const MINIMO_DO_MINI_CARTAO = 130;

/** Rótulo pequeno em cima, valor embaixo; ausência de dado é "—". */
function Fato({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  return (
    <View style={estilos.fato}>
      <Texto variante="pequeno" cor="suave">{rotulo}</Texto>
      <Texto style={TABULAR}>{valor ? valor : SEM_DADO}</Texto>
    </View>
  );
}

function contaEmTeste(conta: MinhaConta | null, emTeste: boolean, testeEncerrado: boolean) {
  const situacao = conta?.contratacao.situacaoComercial;
  return situacao === 'TRIAL' || (situacao !== 'ATIVA' && (testeEncerrado || (situacao == null && emTeste)));
}

export function SuaAssinatura({ conta, aoAtualizar }: { conta: MinhaConta | null; aoAtualizar: () => void }) {
  const { emTeste, testeEncerrado, prazoTeste, suporte } = useSessao();
  const free = contaEmTeste(conta, emTeste, testeEncerrado);
  const oferecer = oferecerPlanos({ situacaoComercial: conta?.contratacao.situacaoComercial,
    testeEncerrado: testeEncerrado && free, contaExiste: conta !== null });
  const c = conta?.contratacao;
  const fim = prazoTeste ? ultimoDiaDoTeste(prazoTeste.fim) : c?.vigenteAte ? dataCurta(c.vigenteAte) : null;
  return (
    <View style={estilos.coluna}>
      {free ? (
        <Cartao titulo="Sua assinatura">
          <View style={estilos.planoESelo}>
            <Texto variante="titulo">Free</Texto>
            <Selo texto={testeEncerrado ? 'Teste encerrado' : 'Teste grátis'} tipo="neutro" />
          </View>
          <Texto variante="titulo" style={TABULAR}>{moedaParaTela(0)}</Texto>
          {fim ? <Texto style={TABULAR}>{testeEncerrado ? `Seu teste terminou em ${fim}.` : `Teste até ${fim}.`}</Texto> : null}
          {c?.inicio ? <Fato rotulo="Início" valor={dataParaTela(c.inicio)} /> : null}
        </Cartao>
      ) : conta ? <CartaoAssinatura conta={conta} /> : null}
      {oferecer && !suporte ? CONTRATAR_E_PAGAR_NO_APP
        ? <CartaoAssinarOnline conta={conta} recarregarConta={aoAtualizar} />
        : <CartaoAssinar /> : null}
    </View>
  );
}

function CartaoAssinatura({ conta }: { conta: MinhaConta }) {
  const c = conta.contratacao;
  const situacao = situacaoComercialParaTela(c.situacaoComercial);
  const adicionais = c.adicionais ?? [];
  return (
    <Cartao titulo="Sua assinatura">
      <View style={estilos.planoESelo}>
        <Texto variante="titulo">{c.planoNome ?? SEM_DADO}</Texto>
        <Selo texto={situacao.texto} tipo={situacao.tipo} />
      </View>
      {c.nomeInstancia ? <Texto variante="suave">{`Consultoria: ${c.nomeInstancia}`}</Texto> : null}
      <Texto variante="titulo" style={TABULAR}>{valorDaAssinatura(c.valor, c.periodicidade)}</Texto>
      <View style={estilos.fatos}>
        <Fato rotulo="Periodicidade" valor={periodicidadeParaTela(c.periodicidade)} />
        <Fato rotulo="Vencimento" valor={c.diaVencimento ? `todo dia ${c.diaVencimento}` : null} />
        <Fato rotulo="Início" valor={dataParaTela(c.inicio)} />
        <Fato rotulo="Vigente até" valor={c.vigenteAte ? dataParaTela(c.vigenteAte) : 'Sem data de término'} />
      </View>
      {(
        <>
          <Divisor />
          <View style={estilos.bloco}>
            <Texto variante="bloco" nivel={3}>Adicionais</Texto>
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
    <Cartao titulo={titulo}>
      <Vazio titulo="Conta ainda não disponível" texto="Os dados comerciais aparecem aqui depois que você assinar um plano, em Sua assinatura." />
    </Cartao>
  );
}

/** Mini cartão de um limite (15/12): número grande; com limite, a barra de uso e "160 de 200"; sem limite, o selo "Sem limite". */
function ItemDeConsumo({ item }: { item: ItemDoConsumo }) {
  const { cores } = useTema();
  const estado = estadoDoConsumoParaTela(item.estado);
  const fracao = fracaoDoConsumo(item);
  const tom = tomDoUso(item.estado);
  return (
    <View testID={`consumo-${item.codigo}`} style={estilos.cresce}>
      <CartaoDeIndicador rotulo={item.nome} valor={String(item.usado)} tabular lugar="cartao"
        rotuloAcessivel={`${item.nome}: ${usoParaTela(item)}. ${item.limite === null ? 'Sem limite' : estado.texto}`}
        abaixo={item.limite === null ? (
          <View style={estilos.inicio}><Selo texto="Sem limite" tipo="neutro" /></View>
        ) : (
          <View style={estilos.uso}>
            {fracao === null ? null : (
              <BarraProgresso feitas={Math.round(fracao * 1000)} total={1000} cor={tom ? cores[tom] : undefined}
                rotulo={`Uso de ${item.nome}`} valorEmTexto={`${usoParaTela(item)}, ${estado.texto.toLowerCase()}`} />
            )}
            <Texto variante="pequeno" cor="suave" style={TABULAR}>{usoParaTela(item)}</Texto>
          </View>
        )} />
    </View>
  );
}

/**
 * Consumo do plano (uma vez só na página): os limites em mini cartões lado a lado e "Atualizado em" logo abaixo. O cartão tem a
 * altura do conteúdo: se a coluna vizinha for mais alta, a diferença fica no fim da coluna, nunca dentro do cartão.
 */
export function CartaoConsumo({ consumo, erro, recarregar }: { consumo: ConsumoDoPlano | undefined; erro: unknown; recarregar: () => void }) {
  return (
    <Cartao titulo="Consumo do plano">
      {/* 404: sem contratação ainda não há consumo a mostrar (não é erro). */}
      {erro instanceof ErroApi && erro.status === 404 ? <Texto variante="suave">O consumo aparece aqui depois que você assinar um plano.</Texto>
        : erro ? <MensagemErro texto={textoDoErro(erro)} tentarDeNovo={recarregar} erro={erro} />
        : !consumo ? <Esqueleto />
          : (
            <View style={estilos.bloco}>
              <GradeDeIndicadores minimo={MINIMO_DO_MINI_CARTAO}>
                {consumo.itens.map((i) => <ItemDeConsumo key={i.codigo} item={i} />)}
              </GradeDeIndicadores>
              <Texto variante="suave" style={TABULAR}>{`Atualizado em ${dataHoraParaTela(consumo.consultadoEm)}`}</Texto>
            </View>
          )}
    </Cartao>
  );
}

function BlocoDoSplit({ resumo }: { resumo: ResumoAbatimentoSplit }) {
  const { cores } = useTema();
  return (
    <View style={estilos.bloco}>
      <View style={estilos.linhaEntre}>
        <Texto variante="bloco" nivel={3}>{resumo.tituloModo}</Texto>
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
export function CartaoFaturas({ conta, aoAtualizar }: { conta: MinhaConta | null; aoAtualizar?: () => void }) {
  const { emTeste, testeEncerrado, suporte, overtrainingPayHabilitado, pagarNoIos, pagarNoAndroid } = useSessao();
  const [cobrancaCheckout, setCobrancaCheckout] = useState<CobrancaDaConta | null>(null);
  const online = CONTRATAR_E_PAGAR_NO_APP;
  const free = !online && contaEmTeste(conta, emTeste, testeEncerrado);
  const cobrancas = conta?.cobrancas ?? [];
  const faturas = faturasDaMaisRecente(free ? cobrancas.filter((c) => c.situacao === 'PAGA') : cobrancas);
  const detalhesAsaas = conta && !free ? lerDetalhesAsaasMinhaConta(conta) : null;
  const resumoSplit = detalhesAsaas ? calcularResumoAbatimentoSplit(detalhesAsaas.politicaSplit) : null;
  const resumo = resumoFinanceiro(faturas);
  const previa = conta?.previa ?? true;
  const pagavel = (c: CobrancaDaConta) => !free && !suporte && (online
    ? mostrarPagarNaConta(c, previa, plataformaDoApp(Platform.OS), { pagarNoIos, pagarNoAndroid })
    : podePagar(c, previa));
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
      chave: 'acoes', titulo: 'Ações', acao: true, largura: online ? 150 : 200, render: (c) => {
        if (!pagavel(c)) return null;
        if (!online) return <BotaoWhatsAppDaConta rotulo="Pagar pelo WhatsApp" />;
        return detalhesAsaas?.suportaCheckoutTransparente && overtrainingPayHabilitado
          ? <Botao rotulo="Pagar no app" Icone={QrCode} tipo="secundario" aoTocar={() => setCobrancaCheckout(c)} />
          : <BotaoPagarLinkExterno cobrancaId={c.id} />;
      },
    });
  }
  return (
    <Cartao titulo="Faturas"
      acoes={!free && conta ? (
        <View style={estilos.selos}>
          {resumo.vencidas > 0 ? <Selo texto={`${resumo.vencidas} ${resumo.vencidas === 1 ? 'vencida' : 'vencidas'}`} tipo="perigo" /> : null}
          <Selo texto={`${resumo.emAberto} em aberto`} tipo={resumo.emAberto > 0 ? 'atencao' : 'neutro'} />
        </View>
      ) : null}>
      {resumoSplit ? <BlocoDoSplit resumo={resumoSplit} /> : null}
      {faturas.length === 0
        ? <Vazio titulo="Sem faturas" texto="Nenhuma fatura registrada para esta consultoria." />
        : <Tabela rotulo="Faturas" colunas={colunas} linhas={faturas} chave={(c) => c.id} />}

      {online && conta ? (
        <FolhaPagamentoCentralAsaas cobranca={cobrancaCheckout} documentoPadrao={conta.cliente.documento}
          aoFechar={() => setCobrancaCheckout(null)} aoConfirmarPagamento={() => aoAtualizar?.()} />
      ) : null}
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
    <Cartao titulo="Cadastro"
      rodape={suporte ? (
        <View style={estilos.direita}>
          <Botao rotulo="Falar com o suporte" rotuloAcessivel="Falar com o suporte (abre o seu e-mail)" tipo="secundario"
            aoTocar={() => void abrirEmailDoSuporte().then((ok) => { if (!ok) avisar(avisoSemEmail(suporte), 'perigo'); })} />
        </View>
      ) : undefined}>
      <View style={estilos.bloco}>
        <Texto variante="bloco" nivel={3}>Consultoria</Texto>
        <ListaDeDados arranjo={ARRANJO_DO_CADASTRO}>
          <LinhaDeDado rotulo="Nome" valor={cliente.nome} />
          <LinhaDeDado rotulo="Documento" valor={cliente.documento}
            conteudo={<Texto style={TABULAR}>{cliente.documento}</Texto>} />
          <LinhaDeDado rotulo="Endereço" valor={endereco.join(', ')}
            conteudo={<View>{endereco.map((l) => <Texto key={l} style={TABULAR}>{l}</Texto>)}</View>} />
        </ListaDeDados>
      </View>
      <View style={estilos.bloco}>
        <Texto variante="bloco" nivel={3}>Contatos</Texto>
        {contatos.length === 0 ? <Texto variante="suave">Nenhum contato cadastrado.</Texto> : contatos.map((c, i) => {
          const nome = nomeDoContato(c);
          const quem = nome ?? (c.principal ? 'contato principal' : 'contato');
          return (
            <View key={`${c.email ?? c.nome ?? i}`} role="group" aria-label={nome ?? (c.principal ? 'Contato principal' : 'Contato')}
              style={[estilos.contato, i > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
              {nome || c.principal ? (
                <View style={estilos.numeroESelo}>
                  {nome ? <Texto variante="rotulo">{nome}</Texto> : null}
                  {c.principal ? <Selo texto="Principal" tipo="neutro" /> : null}
                </View>
              ) : null}
              {/* A linha de contato da ficha (Redes sociais e Contato): rótulo, valor e o "Copiar" à direita. */}
              <ListaDeDados arranjo={ARRANJO_DO_CADASTRO}>
                <LinhaDeDado rotulo="E-mail" valor={c.email} acoes={<CopiarContato oQue="E-mail" valor={c.email} quem={quem} />} />
                <LinhaDeDado rotulo="Telefone" valor={c.telefone}
                  conteudo={c.telefone ? <Texto style={TABULAR}>{c.telefone}</Texto> : undefined}
                  acoes={<CopiarContato oQue="Telefone" valor={c.telefone} quem={quem} />} />
              </ListaDeDados>
            </View>
          );
        })}
      </View>
    </Cartao>
  );
}

/** Rótulo à esquerda e valor à direita na coluna de 1/3; empilha só bem estreito. */
const ARRANJO_DO_CADASTRO = { rotulo: { fracao: 0.34, maximo: 120 }, empilharAbaixoDe: 240 };

/** "Copiar" da linha de contato (o mesmo da ficha); sem valor, nada. Avisa se o navegador recusou. */
function CopiarContato({ oQue, valor, quem }: { oQue: 'E-mail' | 'Telefone'; valor: string | null; quem: string }) {
  const { avisar } = useAviso();
  const texto = valor?.trim();
  if (!texto) return null;
  const copiar = () => {
    void copiarTexto(texto).then((ok) => avisar(ok ? `${oQue} copiado.` : 'Não foi possível copiar. Selecione e copie à mão.', ok ? 'sucesso' : 'perigo'));
  };
  return (
    <View style={estilos.copiar}>
      <IconeBotao Icone={Copy} moldura compacto rotulo={`Copiar ${oQue.toLowerCase()} de ${quem}`} aoTocar={copiar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  cresce: { flexGrow: 1 },
  inicio: { alignItems: 'flex-start', paddingTop: 2 },
  uso: { gap: espaco(0.5), paddingTop: 2 },
  coluna: { gap: espaco(3) },
  direita: { flexDirection: 'row', justifyContent: 'flex-end' },
  // O desenho compacto (32) no alvo de 44: -6 alinha a borda dele à das outras linhas (como na ficha).
  copiar: { marginRight: -espaco(0.75) },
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
