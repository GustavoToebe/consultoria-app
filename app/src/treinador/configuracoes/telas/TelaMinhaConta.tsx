import { router, useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../../../api/cliente';
import { consumoDoPlano, minhaConta } from '../../../api/rotas';
import { secaoDaAbaAntiga, type SecaoDaConta } from '../../../dominio/minhaConta';
import { espaco } from '../../../tema/tokens';
import { CartaoCadastro, CartaoConsumo, CartaoFaturas, SemContaAinda, SuaAssinatura } from '../../../treinador/conta/PartesDaConta';
import { AlvoDeRolagem } from '../../../ui/AlvoDeRolagem';
import { Cabecalho } from '../../../ui/Cabecalho';
import { Esqueleto } from '../../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { useRolagem } from '../../../ui/RolagemComTopo';
import { useSessao } from '../../../sessao/SessaoProvider';
import { Tela } from '../../../ui/Tela';
import { useCarregar } from '../../../ui/useCarregar';
import { useFaixaDeLargura } from '../../../ui/useFaixaDeLargura';

/** Abaixo disto (área medida, não a janela) as duas colunas empilham: 2/3 ≥ ~544 e 1/3 ≥ ~272. */
const LARGURA_DAS_DUAS_COLUNAS = 840;

/**
 * Seção pedida por um `?aba=` antigo, que sobrevive à remontagem do `router.replace` e é apagada depois de rolar.
 * shortcut: variável do módulo (uma tela por vez); trocar por estado de navegação se outra tela precisar do mesmo.
 */
let secaoAoChegar: SecaoDaConta | null = null;

/**
 * Assinatura e faturas (rota `/treinador/minha-conta`, só com `CONTA_LER`), página única (14/12; plano
 * `docs/planos/assinatura-e-faturas-pagina-unica-14-12.md`): linha 1 com Sua assinatura (2/3) e Consumo do plano (1/3, uma
 * vez só); linha 2 com Faturas (2/3) e Cadastro (1/3). As colunas de uma linha têm a mesma altura; na área estreita tudo
 * empilha, nessa ordem. A escrita é só o "Pagar" das faturas e, enquanto há teste (ou sem contratação, 404), "Assinar e pagar"
 * em Sua assinatura; as outras seções dizem por que estão vazias. Enquanto a Central não está ligada, `previa` vem verdadeiro
 * e a tela avisa. Com o teste encerrado (sem menu), o voltar leva à tela de bloqueio.
 * As abas antigas (`?aba=cadastro|assinatura|faturas`) saem do endereço e a página rola até a seção de mesmo nome.
 */
export function TelaMinhaConta() {
  const { aba } = useLocalSearchParams<{ aba?: string }>();
  const caminho = usePathname();
  // Guardada antes de o `?aba=` sair do endereço: os dados chegam depois, e o `replace` pode remontar a tela.
  const [secaoPedida] = useState(() => {
    // Só a remontagem logo depois do `replace` (ainda sem `?aba=`) herda a seção; a chegada com `?aba=` a renova.
    const pedida = secaoDaAbaAntiga(aba) ?? secaoAoChegar;
    secaoAoChegar = aba !== undefined ? pedida : null;
    return pedida;
  });
  // `replace` para o caminho atual (dentro de Configurações continua lá); o `setParams` não tirava o `?aba=` ali.
  useEffect(() => { if (aba !== undefined) router.replace(caminho as Href); }, [aba, caminho]);
  const { testeEncerrado } = useSessao();
  const conta = useCarregar('minha-conta', () => minhaConta());
  const consumo = useCarregar('consumo-do-plano', () => consumoDoPlano());
  // 404: a consultoria ainda não tem dados comerciais (em teste, antes de assinar). Não é erro: Sua assinatura oferece os planos.
  const ultimaSemConta = !conta.dados && conta.erro instanceof ErroApi && conta.erro.status === 404;
  // Na recarga (depois de assinar) o 404 anterior continua valendo até a resposta: a página não desmonta e não perde a cobrança.
  const [eraSemConta, setEraSemConta] = useState(false);
  if (!conta.carregando && eraSemConta !== ultimaSemConta) setEraSemConta(ultimaSemConta);
  const semConta = ultimaSemConta || (conta.carregando && !conta.dados && eraSemConta);
  const { largura, aoMedir } = useFaixaDeLargura();
  const pronto = (!!conta.dados || semConta) && largura > 0 && (!!consumo.dados || !!consumo.erro);
  const larga = largura >= LARGURA_DAS_DUAS_COLUNAS;
  return (
    <Tela bordas={['top']}>
      {/* Com o teste encerrado (sem menu), o voltar leva à tela de bloqueio. */}
      <Cabecalho titulo="Assinatura e faturas" descricao="Plano contratado, consumo, faturas e cadastro da consultoria."
        voltar={testeEncerrado ? '/treinador' : undefined} />
      {conta.dados?.previa ? (
        <Alerta tom="atencao" titulo="Prévia" texto="Dados de demonstração. Os dados reais da sua assinatura aparecem aqui quando estiverem disponíveis." />
      ) : null}
      {conta.carregando && !conta.dados && !semConta ? <Esqueleto /> : null}
      {conta.erro && !semConta ? <MensagemErro texto={textoDoErro(conta.erro)} tentarDeNovo={conta.recarregar} erro={conta.erro} /> : null}
      {conta.dados || semConta ? (
        <View onLayout={aoMedir} style={estilos.pagina}>
          <LinhaDeColunas larga={larga}
            principal={<Secao id="assinatura"><SuaAssinatura conta={conta.dados ?? null} aoAtualizar={conta.recarregar} /></Secao>}
            apoio={<Secao id="consumo"><CartaoConsumo consumo={consumo.dados} erro={consumo.erro} recarregar={consumo.recarregar} /></Secao>} />
          <LinhaDeColunas larga={larga}
            principal={<Secao id="faturas">{conta.dados ? <CartaoFaturas conta={conta.dados} aoAtualizar={conta.recarregar} /> : <SemContaAinda titulo="Faturas" />}</Secao>}
            apoio={<Secao id="cadastro">{conta.dados ? <CartaoCadastro conta={conta.dados} /> : <SemContaAinda titulo="Cadastro" />}</Secao>} />
          <RolarAte secao={secaoPedida} pronto={pronto} />
        </View>
      ) : null}
    </Tela>
  );
}

function Secao({ id, children }: { id: SecaoDaConta; children: ReactNode }) {
  return <AlvoDeRolagem chave={`conta-${id}`} style={estilos.cresce}><View testID={`secao-${id}`} style={estilos.cresce}>{children}</View></AlvoDeRolagem>;
}

/** Duas colunas 2:1 esticadas à mesma altura; estreito, uma embaixo da outra. */
function LinhaDeColunas({ larga, principal, apoio }: { larga: boolean; principal: ReactNode; apoio: ReactNode }) {
  return (
    <View style={larga ? estilos.linha : estilos.pagina}>
      <View style={larga ? estilos.principal : null}>{principal}</View>
      <View style={larga ? estilos.apoio : null}>{apoio}</View>
    </View>
  );
}

/** Uma vez, depois de os dados e a medida chegarem: rola até a seção pedida pelo endereço antigo. */
function RolarAte({ secao, pronto }: { secao: SecaoDaConta | null; pronto: boolean }) {
  const { rolarAte } = useRolagem();
  const feito = useRef(false);
  useEffect(() => {
    if (!secao || !pronto || feito.current) return;
    feito.current = true;
    secaoAoChegar = null;
    rolarAte([`conta-${secao}`]);
  }, [secao, pronto, rolarAte]);
  return null;
}

const estilos = StyleSheet.create({
  pagina: { gap: espaco(3) },
  linha: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(3) },
  principal: { flex: 2, minWidth: 0 },
  apoio: { flex: 1, minWidth: 0 },
  cresce: { flexGrow: 1 },
});
