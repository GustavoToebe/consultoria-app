import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { saldoDoAgente, salvarIdentidadeDoAgente } from '../../api/rotas';
import type { IdentidadeDoAgente } from '../../api/tipos';
import { creditosParaTela, FORCAS_DO_OVER, NOME_DO_AGENTE, rotuloDaForca, TONS_DO_AGENTE } from '../../dominio/agente';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { gravarNaSessao } from '../../ui/cacheDaSessao';
import { MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { CHAVE_DA_IDENTIDADE } from './agente';
import { ICONES_DA_FORCA, ICONES_DO_TOM } from './icones';
import { LinhaDosCreditos } from './LinhaDosCreditos';

const JEITO = 'Jeito de responder';
const SO_O_JEITO = 'Muda só o jeito de falar. Não muda a força.';
const FORCA = `Força do ${NOME_DO_AGENTE}`;

/** A força e o jeito de responder do Over, lado a lado quando cabe: duas escolhas separadas, com os créditos junto de quem os gasta. */
export function FormularioDaIdentidade({ dados, podeAlterar }: { dados: IdentidadeDoAgente; podeAlterar: boolean }) {
  const lado = useAreaDaTela().largura >= LARGURA_FORMULARIO;
  const { avisar } = useAviso();
  const [escolhido, setEscolhido] = useState<IdentidadeDoAgente['tom'] | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const tom = escolhido ?? dados.tom;
  const [forcaEscolhida, setForcaEscolhida] = useState<IdentidadeDoAgente['forca'] | null>(null);
  const forca = forcaEscolhida ?? dados.forca;
  const podeUsar = useSessao().pode('AGENTE_USAR');
  const saldo = useCarregar(podeUsar ? 'agente-creditos' : null, () => saldoDoAgente());
  const textos = saldo.dados ? creditosParaTela(saldo.dados) : null;
  const creditos = !podeUsar ? null
    : saldo.erro && !textos ? (
      <>
        <LinhaDosCreditos principal="Não deu para ver os créditos" detalhe={textoDoErro(saldo.erro)} />
        <Botao rotulo="Tentar de novo" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={saldo.recarregar} />
      </>
    ) : <LinhaDosCreditos principal={textos?.restam ?? 'Conferindo os créditos…'} detalhe={textos?.renovam} />;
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

  const cartoes = (daForca: ReactNode, doJeito: ReactNode) => (
    <View testID="forca-e-jeito" style={[estilos.cartoes, lado && estilos.lado]}>
      <Cartao titulo={FORCA} style={lado && estilos.coluna}>{daForca}{creditos}</Cartao>
      <Cartao titulo={JEITO} style={lado && estilos.coluna}>{doJeito}</Cartao>
    </View>
  );

  if (!podeAlterar) {
    return cartoes(
      <CampoLeitura rotulo="Força padrão" valor={rotuloDaForca(forca)} />,
      <>
        <CampoLeitura rotulo={JEITO} valor={TONS_DO_AGENTE.find((t) => t.valor === tom)?.rotulo} />
        <Texto variante="suave">Para mudar o jeito de responder, peça a quem administra a consultoria.</Texto>
      </>,
    );
  }

  return (
    <>
      {cartoes(
        <EscolhaEmCartoes neutra rotulo={FORCA} valor={forca} aoMudar={(nova) => { setForcaEscolhida(nova); setErro(null); }}
          opcoes={FORCAS_DO_OVER.map((f) => ({ valor: f.valor, titulo: f.rotulo, descricao: f.descricao, nota: { texto: f.gasto, forte: f.valor === 'EQUILIBRADO' }, Icone: ICONES_DA_FORCA[f.valor] }))} />,
        <>
          <EscolhaEmCartoes neutra rotulo={JEITO} valor={tom} aoMudar={(novo) => { setEscolhido(novo); setErro(null); }}
            opcoes={TONS_DO_AGENTE.map((t) => ({ valor: t.valor, titulo: t.rotulo, descricao: t.descricao, Icone: ICONES_DO_TOM[t.valor] }))} />
          <Texto variante="suave">{SO_O_JEITO}</Texto>
        </>,
      )}
      {erro ? <MensagemDeErro erro={textoDoErro(erro)} /> : null}
      <RodapeDeSalvar alterado={alterado} rotulo="Salvar assistente" aoSalvar={() => void salvar()} salvando={salvando} motivo={null}
        aoCancelar={desfazer} />
    </>
  );
}

const estilos = StyleSheet.create({
  cartoes: { gap: espaco(3) },
  lado: { flexDirection: 'row', alignItems: 'flex-start' },
  coluna: { flex: 1, minWidth: 0 },
});
