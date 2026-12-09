import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConsultoriaResponse, MetaDoPeso } from '../../api/tipos';
import { colunasDoAcompanhamento, previaDeTodasAsFases, VAO_DAS_COLUNAS } from '../../dominio/colunasDoAcompanhamento';
import { OPCOES_DA_META } from '../../dominio/metaDoPesoNaFicha';
import { FASE_INICIAL_DA_PREVIA, FASES_DOS_TEXTOS, prazoValido, type ChaveDaFase } from '../../dominio/padroesDoAcompanhamento';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { CicloDasFases, type TextosDigitados } from './CicloDasFases';
import { textosDasFases } from './corpoDaConsultoria';
import { ExemploDoPeso } from './ExemploDoPeso';
import { PrazoDaAtualizacao } from './PrazoDaAtualizacao';
import { PreviaDaFaseDaAluna } from './PreviaDaFaseDaAluna';
import { RodapeDeSalvar } from './RodapeDeSalvar';
import { useSalvarConsultoria } from './useSalvarConsultoria';

const AJUDA_DO_PRAZO = 'Vale para o aluno sem prazo próprio no cadastro. Preenche o início e o fim de cada pasta nova; vazio, a pasta nasce só com o início.';
const AJUDA_DA_META = 'Pinta a variação do peso: verde na direção da meta, vermelho contra; sem meta, sem cor. Vale para o aluno sem meta própria no cadastro. Na ficha de cada aluno dá para trocar.';

interface Props {
  consultoria: ConsultoriaResponse;
  aoSalvar: (c: ConsultoriaResponse) => void;
  aoConflito: () => void;
}

const digitados = (c: ConsultoriaResponse): TextosDigitados => {
  const t = textosDasFases(c.textosFasesCiclo);
  return { menstrual: t.menstrual ?? '', folicular: t.folicular ?? '', ovulatoria: t.ovulatoria ?? '', lutea: t.lutea ?? '' };
};

/**
 * Padrões do acompanhamento (Configurações › Alunos e atendimento; 28/11, colunas e exemplos ao vivo): o prazo da nova
 * atualização, a meta do peso e, com o ciclo ligado, os textos das fases. Valem para o aluno sem valor próprio no cadastro.
 * Grava no mesmo `PUT /consultoria/marca`, com o resto como está gravado. As colunas vêm de `colunasDoAcompanhamento` (pela
 * área medida da `Tela`): três a partir de 1308 (a prévia "Como a aluna vê" numa coluna própria de 440), duas de 900 a 1307
 * (a prévia embaixo das fases, com os chips ao lado da "tela") e uma abaixo disso. Nas três com o ciclo de uma fase por linha
 * (1920 de janela), a prévia mostra as quatro fases empilhadas (`previaDeTodasAsFases`, 08/12), cada uma ao lado da sua caixa. Nas duas e nas três, a linha estica as
 * colunas e cada coluna estica o seu último cartão (30/11): todas terminam na mesma base, e a sobra fica no fim do cartão,
 * nunca dentro de uma caixa de texto ou da "tela" da prévia (correção de 30/11). As colunas ficam sempre na mesma ordem e no
 * mesmo invólucro:
 * trocar de arranjo não remonta os campos. A fase da prévia é daqui porque o campo e a prévia podem estar em colunas
 * diferentes.
 */
export function FormAcompanhamento({ consultoria, aoSalvar, aoConflito }: Props) {
  const { cicloHabilitado } = useSessao();
  const { largura } = useAreaDaTela();
  const colunas = colunasDoAcompanhamento(largura, cicloHabilitado);
  const lado = colunas.tipo !== 'uma';
  const diasSalvos = consultoria.diasAtualizacaoPadrao ?? null;
  const [dias, setDias] = useState<number | null>(diasSalvos);
  const [legivel, setLegivel] = useState(true);
  const metaSalva: MetaDoPeso = consultoria.metaDoPeso ?? 'REDUZIR';
  const [meta, setMeta] = useState<MetaDoPeso>(metaSalva);
  const salvas = textosDasFases(consultoria.textosFasesCiclo);
  const [fases, setFases] = useState(() => digitados(consultoria));
  const [faseNaPrevia, setFaseNaPrevia] = useState<ChaveDaFase>(FASE_INICIAL_DA_PREVIA);
  // O ⓘ aberto sobe o cartão e a coluna dele (cada `View` da web empilha à parte) e solta o corte do cartão.
  const [dica, setDica] = useState<'prazo' | 'meta' | null>(null);
  // "Cancelar" recria a caixa do prazo: o texto que não era número ("1a") volta ao salvo junto.
  const [reinicio, setReinicio] = useState(0);
  const atuais = textosDasFases(fases);
  const { salvar, salvando, erro, campos } = useSalvarConsultoria({ consultoria, aoSalvar, aoConflito, sucesso: 'Padrões do acompanhamento salvos.' });
  const diasNaFaixa = prazoValido(dias);
  const alterado = dias !== diasSalvos || meta !== metaSalva || FASES_DOS_TEXTOS.some(({ chave }) => atuais[chave] !== salvas[chave]);
  const erroDosDias = campos.diasAtualizacaoPadrao ?? (diasNaFaixa ? null : 'Use de 1 a 365 dias.');
  const errosDasFases: Partial<Record<ChaveDaFase, string>> = Object.fromEntries(
    FASES_DOS_TEXTOS.flatMap(({ chave }) => { const e = campos[`textosFasesCiclo.${chave}`]; return e ? [[chave, e]] : []; }),
  );
  // Erro da API que nenhum campo mostra vai na mensagem geral (antes, um 422 de outro campo sumia).
  const semCampo = !campos.diasAtualizacaoPadrao && !campos.metaDoPeso && Object.keys(errosDasFases).length === 0;
  const motivo = !legivel ? 'O prazo da atualização precisa ser um número inteiro.' : diasNaFaixa ? null : 'O prazo da atualização vai de 1 a 365 dias.';
  const cancelar = () => {
    setDias(diasSalvos);
    setLegivel(true);
    setMeta(metaSalva);
    setFases(digitados(consultoria));
    setReinicio((n) => n + 1);
  };
  const abrirDica = (qual: 'prazo' | 'meta') => (aberta: boolean) => setDica((atual) => (aberta ? qual : atual === qual ? null : atual));

  const esquerda = (
    <View testID="coluna-da-esquerda" style={[estilos.coluna, colunas.tipo === 'uma' ? null : { width: colunas.esquerda, flexShrink: 0 }, dica ? estilos.porCima : null]}>
      <Cartao titulo="Atualização" style={dica === 'prazo' ? estilos.cartaoComDica : null}
        acoes={<DicaDeTexto rotulo="Sobre o prazo da atualização" texto={AJUDA_DO_PRAZO} aoMudar={abrirDica('prazo')} />}>
        <PrazoDaAtualizacao key={reinicio} dias={dias} aoMudar={setDias} aoValidade={setLegivel} legivel={legivel} erro={erroDosDias} />
      </Cartao>
      <Cartao titulo="Peso" preencher style={[estilos.esticado, dica === 'meta' ? estilos.cartaoComDica : null]}
        acoes={<DicaDeTexto rotulo="Sobre a meta do peso" texto={AJUDA_DA_META} aoMudar={abrirDica('meta')} />}>
        <View style={estilos.meta}>
          <Escolha rotulo="Meta do peso dos alunos" valor={meta} aoMudar={setMeta} opcoes={OPCOES_DA_META} erro={campos.metaDoPeso} />
          <ExemploDoPeso meta={meta} />
        </View>
      </Cartao>
    </View>
  );
  // Ciclo estreito e alto ao lado (uma fase por linha): a prévia mostra as quatro fases e a coluna não fica vazia embaixo.
  const previa = <PreviaDaFaseDaAluna chave={faseNaPrevia} textos={atuais} aoEscolher={setFaseNaPrevia} todas={previaDeTodasAsFases(colunas)} />;

  return (
    <View style={estilos.tudo}>
      <View style={lado ? estilos.linha : estilos.coluna}>
        {esquerda}
        {cicloHabilitado ? (
          <View testID="coluna-do-ciclo" style={colunas.tipo === 'tres' ? { width: colunas.ciclo, flexShrink: 0 } : lado ? estilos.flexivel : null}>
            <CicloDasFases fases={fases} erros={errosDasFases} recolhivel={!lado} aoFocar={setFaseNaPrevia}
              aoMudar={(chave, valor) => setFases((a) => ({ ...a, [chave]: valor }))}
              previa={colunas.tipo === 'tres' ? null : previa} />
          </View>
        ) : null}
        {colunas.tipo === 'tres' ? (
          <View testID="coluna-da-previa-da-fase" style={[estilos.colunaDaPrevia, { width: colunas.previa }]}>
            <Cartao titulo="Como a aluna vê" preencher style={estilos.esticado}>{previa}</Cartao>
          </View>
        ) : null}
      </View>
      {erro && semCampo ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      <RodapeDeSalvar alterado={alterado || !legivel} rotulo="Salvar padrões" salvando={salvando} motivo={motivo} aoCancelar={cancelar}
        aoSalvar={() => salvar({ diasAtualizacaoPadrao: dias, metaDoPeso: meta, textosFasesCiclo: atuais })} />
    </View>
  );
}

const estilos = StyleSheet.create({
  tudo: { gap: espaco(2) },
  coluna: { gap: espaco(2) },
  // As colunas ficam da altura da mais alta e o `esticado` leva o último cartão de cada uma até a base.
  linha: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DAS_COLUNAS },
  flexivel: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  colunaDaPrevia: { flexShrink: 0 },
  esticado: { flexGrow: 1 },
  porCima: { zIndex: 10 },
  // Só com o balão aberto: o corte arredonda os cantos da faixa, mas cortaria o balão que sai do cartão.
  cartaoComDica: { overflow: 'visible', zIndex: 10 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: espaco(3), rowGap: espaco(1.5) },
});
