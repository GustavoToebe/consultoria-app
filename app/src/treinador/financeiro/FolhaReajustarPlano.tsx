import { StyleSheet, View } from 'react-native';

import type { PlanoResponse, ReajusteRequest, ReajusteResponse } from '../../api/financeiroTipos';
import { previaDoReajuste, reajustarPlano } from '../../api/rotas';
import { textoDoValorDoPlano } from '../../dominio/planosComerciais';
import {
  AVISO_DO_REAJUSTE, avisoDasMantidas, confirmacaoDoReajuste, REAJUSTE_SEM_NINGUEM, reajusteParaTela, resumoDoReajuste,
} from '../../dominio/reajusteERepasse';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useEnvioRepetivel } from './comum';

const CALCULANDO = 'Calculando o antes e o depois…';

/**
 * Reajuste em lote (item 24 parte 4, `docs/planos/financeiro-24-4-reajuste-e-repasse.md`): leva o preço atual do plano a quem
 * o contratou pelo antigo. A própria folha é a confirmação: a prévia da API mostra cada aluno antes e depois e quem fica de
 * fora, e o que ela mostrou vai junto no pedido. Repetir o mesmo pedido não muda nada.
 */
export function FolhaReajustarPlano({ plano, aoFechar }: { plano: PlanoResponse; aoFechar: () => void }) {
  const previa = useCarregar(`reajuste|${plano.id}|${plano.versao}`, () => previaDoReajuste(plano.id));
  const { enviar, enviando, recusa, semRetorno, feita, destinoDoFoco } = useEnvioRepetivel(
    (corpo: ReajusteRequest) => reajustarPlano(plano.id, corpo),
  );
  const mandar = (corpo: ReajusteRequest) => enviar(corpo, (e) => {
    // Algo mudou depois da prévia (uma mensalidade paga, o preço do plano): a conta é refeita e a pessoa confere de novo.
    if (codigoApi(e) === 'REAJUSTE_MUDOU') previa.recarregar();
    return textoDoErro(e);
  });
  const fechar = () => { if (!enviando) aoFechar(); };

  if (feita) {
    const mantidas = avisoDasMantidas(feita);
    return (
      <Folha visivel titulo={feita.repetido ? 'Reajuste já aplicado' : 'Reajuste aplicado'} aoFechar={aoFechar}
        rodape={<Botao ref={destinoDoFoco} rotulo="Fechar" aoTocar={aoFechar} />}>
        <View style={estilos.bloco}>
          <View role="status" aria-live="polite">
            <Alerta tom="sucesso" texto={feita.repetido ? 'Não há mais ninguém a reajustar. Nada foi mudado de novo.' : 'Novo valor aplicado. Nada foi cobrado nem enviado.'} />
          </View>
          {mantidas ? <Alerta tom="atencao" texto={mantidas} /> : null}
          {feita.contratacoes.length > 0 ? <AntesEDepois resposta={feita} /> : null}
        </View>
      </Folha>
    );
  }

  if (semRetorno) {
    return (
      <Folha visivel titulo="Confira se o reajuste foi feito" aoFechar={fechar} largura={480}
        rodape={(
          <>
            <Botao rotulo="Fechar e conferir" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
            <Botao ref={destinoDoFoco} rotulo="Tentar de novo" aoTocar={() => mandar(semRetorno)} carregando={enviando} />
          </>
        )}>
        <Alerta tom="atencao" texto="A resposta não chegou, e o reajuste pode ter sido feito. Tentar de novo repete o mesmo pedido: o valor não sobe duas vezes." />
      </Folha>
    );
  }

  const calculada = previa.carregando ? undefined : previa.dados;
  const n = calculada?.contratacoes.length ?? 0;
  return (
    <Folha visivel titulo={`Reajustar alunos: ${plano.nome}`} aoFechar={fechar} telaCheiaNoCelular
      statusDoRodape={recusa ? <View ref={destinoDoFoco} tabIndex={-1}><MensagemErro texto={recusa} /></View> : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
          <Botao rotulo={n === 0 ? 'Reajustar' : `Reajustar ${n} ${n === 1 ? 'contratação' : 'contratações'}`} carregando={enviando}
            desabilitado={n === 0} motivo={calculada ? REAJUSTE_SEM_NINGUEM : previa.erro ? 'Veja o aviso acima.' : CALCULANDO}
            aoTocar={() => { if (calculada) mandar(confirmacaoDoReajuste(calculada)); }} />
        </>
      )}>
      <View style={estilos.bloco} aria-busy={previa.carregando}>
        <Texto variante="suave">{AVISO_DO_REAJUSTE}</Texto>
        <CampoLeitura rotulo="Preço atual do plano" valor={textoDoValorDoPlano(calculada?.valorNovoCentavos ?? plano.valorCentavos, plano.periodicidade)} numerico />
        {previa.erro && !previa.carregando ? <MensagemErro texto={textoDoErro(previa.erro)} erro={previa.erro} tentarDeNovo={previa.recarregar} /> : null}
        {previa.carregando ? <><Texto variante="suave" role="status">{CALCULANDO}</Texto><Esqueleto /></> : null}
        {calculada ? <AntesEDepois resposta={calculada} /> : null}
      </View>
    </Folha>
  );
}

/** Quem muda (antes e depois), quem fica de fora e o total por período, como a API devolveu. */
function AntesEDepois({ resposta }: { resposta: ReajusteResponse }) {
  const { linhas, fora, totalAntes, totalDepois } = reajusteParaTela(resposta);
  const resumo = resumoDoReajuste(resposta);
  return (
    <View style={estilos.bloco}>
      {resumo ? <Texto>{resumo}</Texto> : null}
      {linhas.length > 0 ? (
        <View style={estilos.grupo}>
          <Texto variante="secao" nivel={3}>Antes e depois</Texto>
          <Tabela rotulo="Alunos, antes e depois" linhas={linhas} chave={(l) => l.chave} larguraMinima={280} colunas={[
            { chave: 'aluno', titulo: 'Aluno', principal: true, flex: 2, render: (l) => <Texto variante="rotulo">{l.aluno}</Texto> },
            { chave: 'antes', titulo: 'Antes', flex: 1, alinhar: 'direita', render: (l) => <Texto variante="suave" numerico>{l.antes}</Texto> },
            { chave: 'depois', titulo: 'Depois', flex: 1, alinhar: 'direita', render: (l) => <Texto numerico>{l.depois}</Texto> },
          ]} detalhe={(l) => <Texto variante="pequeno">{l.detalhe}</Texto>} />
          <CamposEmLinha>
            <CampoLeitura rotulo="Total antes" valor={totalAntes} numerico />
            <CampoLeitura rotulo="Total depois" valor={totalDepois} numerico />
          </CamposEmLinha>
        </View>
      ) : null}
      {fora.length > 0 ? (
        <View style={estilos.grupo}>
          <Texto variante="secao" nivel={3}>Ficam de fora</Texto>
          {fora.map((f) => <Texto key={f.chave} variante="pequeno">{f.texto}</Texto>)}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  grupo: { gap: espaco(1) },
});
