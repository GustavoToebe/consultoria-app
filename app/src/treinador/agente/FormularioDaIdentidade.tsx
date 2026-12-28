import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { salvarIdentidadeDoAgente } from '../../api/rotas';
import type { IdentidadeDoAgente } from '../../api/tipos';
import { EXEMPLO_DO_JEITO, NOME_DO_AGENTE, TONS_DO_AGENTE } from '../../dominio/agente';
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
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { CHAVE_DA_IDENTIDADE } from './agente';
import { Fala, Pedido } from './Falas';

const COMO_ELE_RESPONDE = `Como o ${NOME_DO_AGENTE} responde`;

/** Como o Over responde à equipe, com uma resposta de exemplo que muda junto. O nome e o símbolo são os mesmos para todos. */
export function FormularioDaIdentidade({ dados, podeAlterar }: { dados: IdentidadeDoAgente; podeAlterar: boolean }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [escolhido, setEscolhido] = useState<IdentidadeDoAgente['tom'] | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const tom = escolhido ?? dados.tom;

  const salvar = async () => {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      gravarNaSessao(CHAVE_DA_IDENTIDADE, await salvarIdentidadeDoAgente({ tom }));
      setEscolhido(null);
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
      <RodapeDeSalvar alterado={tom !== dados.tom} rotulo="Salvar assistente" aoSalvar={() => void salvar()} salvando={salvando} motivo={null}
        aoCancelar={() => { setEscolhido(null); setErro(null); }} />
    </>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexGrow: 1 },
  // Cresce até a base do cartão esticado, ao lado das preferências: sem vão embaixo.
  previa: { flexGrow: 1, gap: espaco(1.5), padding: espaco(2), borderRadius: RAIO_CONTROLE },
});
