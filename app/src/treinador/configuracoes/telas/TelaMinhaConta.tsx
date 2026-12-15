import { router, useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ErroApi } from '../../../api/cliente';
import { consumoDoPlano, minhaConta } from '../../../api/rotas';
import { useSessao } from '../../../sessao/SessaoProvider';
import { espaco } from '../../../tema/tokens';
import { AbaCadastro, AbaFinanceiro, AbaPlano, CartaoConsumo } from '../../../treinador/conta/PartesDaConta';
import { Abas } from '../../../ui/Abas';
import { Cabecalho } from '../../../ui/Cabecalho';
import { Esqueleto } from '../../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { Tela } from '../../../ui/Tela';
import { useCarregar } from '../../../ui/useCarregar';

type Aba = 'cadastro' | 'assinatura' | 'faturas';

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: 'cadastro', rotulo: 'Cadastro' },
  { valor: 'assinatura', rotulo: 'Assinatura' },
  { valor: 'faturas', rotulo: 'Faturas' },
];

/**
 * Assinatura e faturas (rota `/treinador/minha-conta`, só com `CONTA_LER`): cadastro, assinatura e faturas da consultoria e o
 * consumo do plano. A escrita é só o "Pagar" das faturas e, enquanto há teste, "Assinar e pagar" na aba Assinatura. Enquanto
 * a Central não está ligada, `previa` vem verdadeiro e a tela avisa que os dados são de demonstração. Sem contratação ainda
 * (404, consultoria em teste sem dados comerciais), as abas continuam: a Assinatura oferece os planos e as outras dizem por quê
 * estão vazias. Com o teste encerrado (sem menu), abre na Assinatura e o voltar leva à tela de bloqueio.
 */
export function TelaMinhaConta() {
  const { testeEncerrado } = useSessao();
  // A aba mora no endereço (`?aba=`): tocar numa aba é um passo do histórico, então o voltar a desfaz.
  const { aba: abaPedida } = useLocalSearchParams<{ aba?: string }>();
  const aba: Aba = ABAS.find((a) => a.valor === abaPedida)?.valor ?? (testeEncerrado ? 'assinatura' : 'cadastro');
  // O caminho atual, e não `/treinador/minha-conta`: aberta dentro de Configurações, trocar de aba não sai de lá.
  const caminho = usePathname();
  const setAba = (valor: Aba) => { if (valor !== aba) router.push(`${caminho}?aba=${valor}` as Href); };
  const conta = useCarregar('minha-conta', () => minhaConta());
  const consumo = useCarregar('consumo-do-plano', () => consumoDoPlano());
  // 404: a consultoria ainda não tem dados comerciais (em teste, antes de assinar). Não é erro: a Assinatura segue valendo.
  const ultimaSemConta = !conta.dados && conta.erro instanceof ErroApi && conta.erro.status === 404;
  // Na recarga (depois de assinar) o 404 anterior continua valendo até a resposta: a aba não desmonta e não perde a cobrança.
  const [eraSemConta, setEraSemConta] = useState(false);
  if (!conta.carregando && eraSemConta !== ultimaSemConta) setEraSemConta(ultimaSemConta);
  const semConta = ultimaSemConta || (conta.carregando && !conta.dados && eraSemConta);
  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo="Assinatura e faturas" descricao="Cadastro da consultoria, plano contratado e faturas."
        voltar={testeEncerrado ? '/treinador' : undefined} />
      {conta.dados?.previa ? (
        <Alerta tom="atencao" titulo="Prévia" texto="Dados de demonstração. Os dados reais da sua assinatura aparecem aqui quando estiverem disponíveis." />
      ) : null}
      {conta.carregando && !conta.dados && !semConta ? <Esqueleto /> : null}
      {conta.erro && !semConta ? (
        <MensagemErro texto={textoDoErro(conta.erro)} tentarDeNovo={conta.recarregar} erro={conta.erro} />
      ) : null}
      {conta.dados || semConta ? (
        <View style={{ gap: espaco(3) }}>
          <Abas abas={ABAS} ativa={aba} aoMudar={setAba} />
          {aba === 'cadastro' ? (conta.dados ? <AbaCadastro conta={conta.dados} /> : <ContaAindaNaoDisponivel />) : null}
          {aba === 'assinatura' ? <AbaPlano conta={conta.dados ?? null} aoAtualizar={conta.recarregar} /> : null}
          {aba === 'faturas' ? (conta.dados ? <AbaFinanceiro conta={conta.dados} aoAtualizar={conta.recarregar} /> : <ContaAindaNaoDisponivel />) : null}
        </View>
      ) : null}
      {/* 404: sem contratação ainda não há consumo a mostrar (não é erro). */}
      {consumo.erro && !(consumo.erro instanceof ErroApi && consumo.erro.status === 404) ? <MensagemErro texto={textoDoErro(consumo.erro)} tentarDeNovo={consumo.recarregar} erro={consumo.erro} /> : null}
      {consumo.dados ? <CartaoConsumo consumo={consumo.dados} /> : null}
    </Tela>
  );
}

function ContaAindaNaoDisponivel() {
  return <Vazio titulo="Conta ainda não disponível" texto="Os dados comerciais aparecem aqui depois que você assinar um plano, na aba Assinatura." />;
}
