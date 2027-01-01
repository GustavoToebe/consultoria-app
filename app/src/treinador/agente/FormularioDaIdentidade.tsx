import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { saldoDoAgente, salvarIdentidadeDoAgente } from '../../api/rotas';
import type { IdentidadeDoAgente } from '../../api/tipos';
import { creditosParaTela, EXEMPLO_DO_JEITO, FORCAS_DO_OVER, NOME_DO_AGENTE, rotuloDaForca, TONS_DO_AGENTE } from '../../dominio/agente';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { gravarNaSessao } from '../../ui/cacheDaSessao';
import { MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { textoDoErro } from '../../ui/erros';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { CHAVE_DA_IDENTIDADE } from './agente';
import { Fala, Pedido } from './Falas';
import { ICONES_DA_FORCA } from './icones';

const COMO_ELE_RESPONDE = `Como o ${NOME_DO_AGENTE} responde`;
const FORCA = `Força do ${NOME_DO_AGENTE}`;

/** Como o Over responde à equipe, com uma resposta de exemplo que muda junto. O nome e o símbolo são os mesmos para todos. */
export function FormularioDaIdentidade({ dados, podeAlterar }: { dados: IdentidadeDoAgente; podeAlterar: boolean }) {
  const hoje = useHojeEmBrasilia();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [escolhido, setEscolhido] = useState<IdentidadeDoAgente['tom'] | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const tom = escolhido ?? dados.tom;
  const [forcaEscolhida, setForcaEscolhida] = useState<IdentidadeDoAgente['forca'] | null>(null);
  const forca = forcaEscolhida ?? dados.forca;
  const { pode } = useSessao();
  const saldo = useCarregar(pode('AGENTE_USAR') ? 'agente-creditos' : null, () => saldoDoAgente());
  const creditos = saldo.dados ? <Texto variante="suave">{`Créditos: ${creditosParaTela(saldo.dados, hoje).detalhe}`}</Texto> : null;
  const alterado = tom !== dados.tom || forca !== dados.forca;
  const desfazer = () => { setEscolhido(null); setForcaEscolhida(null); setErro(null); };

  const salvar = async () => {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      // Só o que mudou: o outro campo pode ter sido mudado por outra pessoa enquanto a tela estava aberta.
      gravarNaSessao(CHAVE_DA_IDENTIDADE, await salvarIdentidadeDoAgente({ ...(tom !== dados.tom && { tom }), ...(forca !== dados.forca && { forca }) }));
      desfazer();
      avisar('Assistente salvo.', 'sucesso');
    } catch (e) {
      setErro(e);
    } finally {
      setSalvando(false);
    }
  };

  const previa = (
    <View testID="previa-do-agente" role="group" aria-label="Exemplo de resposta" style={[estilos.previa, { backgroundColor: cores.fundo }]}>
      <Selo texto="Exemplo" />
      <Pedido texto={EXEMPLO_DO_JEITO.pedido} />
      <Fala><Texto>{EXEMPLO_DO_JEITO.respostas[tom]}</Texto></Fala>
    </View>
  );

  if (!podeAlterar) {
    return (
      <Cartao titulo="Jeito de responder" preencher style={estilos.cartao}>
        <Texto variante="suave">Para mudar o jeito de responder, peça a quem administra a consultoria.</Texto>
        <CampoLeitura rotulo={COMO_ELE_RESPONDE} valor={TONS_DO_AGENTE.find((t) => t.valor === tom)?.rotulo} />
        {previa}
        <CampoLeitura rotulo={FORCA} valor={rotuloDaForca(forca)} />
        {creditos}
      </Cartao>
    );
  }

  return (
    <>
      <Cartao titulo="Jeito de responder" preencher style={estilos.cartao}>
        <EscolhaEmCartoes rotulo={COMO_ELE_RESPONDE} valor={tom} aoMudar={(novo) => { setEscolhido(novo); setErro(null); }}
          opcoes={TONS_DO_AGENTE.map((t) => ({ valor: t.valor, titulo: t.rotulo, descricao: t.descricao }))} />
        {previa}
        {erro ? <MensagemDeErro erro={textoDoErro(erro)} /> : null}
      </Cartao>
      <Cartao titulo={FORCA}>
        <Texto variante="suave">O padrão da consultoria. Na conversa e em cada post dá para trocar.</Texto>
        <EscolhaEmCartoes rotulo="Força padrão" valor={forca} aoMudar={(nova) => { setForcaEscolhida(nova); setErro(null); }}
          opcoes={FORCAS_DO_OVER.map((f) => ({ valor: f.valor, titulo: f.rotulo, descricao: f.descricao, Icone: ICONES_DA_FORCA[f.valor] }))} />
        {creditos}
      </Cartao>
      <RodapeDeSalvar alterado={alterado} rotulo="Salvar assistente" aoSalvar={() => void salvar()} salvando={salvando} motivo={null}
        aoCancelar={desfazer} />
    </>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexGrow: 1 },
  // Cresce até a base do cartão esticado, ao lado das preferências: sem vão embaixo.
  previa: { flexGrow: 1, gap: espaco(1.5), padding: espaco(2), borderRadius: RAIO_CONTROLE },
});
