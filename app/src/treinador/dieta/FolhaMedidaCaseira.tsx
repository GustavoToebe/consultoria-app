import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Alimento, ItemDieta } from '../../api/tipos';
import { numeroParaTela } from '../../dominio/formatos';
import { comMedidaCaseira, MEDIDA_CASEIRA_MAXIMO, medidasDoAlimento, pesoDaMedidaDoItem, semMedidaCaseira, textoDaQuantidade, unidadeDaMedida } from '../../dominio/medidaCaseira';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';

const OUTRA = '__outra__';

/**
 * Medida caseira do alimento (D4, lote 3A): escolher uma das medidas da Biblioteca ou digitar outra só nesta linha (nome e
 * peso de uma medida), e quantas. A quantidade do item vira o peso real (quantas × peso, em g ou ml), que é o que conta nos
 * valores e na lista de compras; o aluno vê "4 colheres de sopa (100 g)". Rascunho local: só "Usar medida" grava.
 */
export function FolhaMedidaCaseira({ item, alimento, aoSalvar, aoFechar }: {
  item: ItemDieta;
  alimento: Alimento | undefined;
  aoSalvar: (i: ItemDieta) => void;
  aoFechar: () => void;
}) {
  const daBiblioteca = medidasDoAlimento(alimento);
  const atual = item.medidaCaseira ?? null;
  const naLista = daBiblioteca.find((m) => m.nome === atual);
  const [escolhida, setEscolhida] = useState<string>(naLista?.nome ?? (atual ? OUTRA : daBiblioteca[0]?.nome ?? OUTRA));
  const [nome, setNome] = useState(naLista ? '' : atual ?? '');
  const [peso, setPeso] = useState<number | null>(naLista ? null : pesoDaMedidaDoItem(item));
  const [quantas, setQuantas] = useState<number | null>(item.medidaCaseiraQtd ?? 1);
  const outra = escolhida === OUTRA;
  const medida = outra ? (nome.trim() && peso && peso > 0 ? { nome, quantidade: peso } : null) : daBiblioteca.find((m) => m.nome === escolhida) ?? null;
  const erroDeQuantas = quantas !== null && quantas <= 0 ? 'Use um número maior que zero.' : null;
  const resultado = medida && quantas && quantas > 0 ? comMedidaCaseira(item, medida, quantas, alimento) : null;
  const motivo = !medida ? (outra ? 'Informe o nome e o peso de uma medida.' : 'Escolha a medida.') : !resultado ? 'Informe quantas medidas.' : undefined;
  const unidade = unidadeDaMedida(item, alimento);
  const usar = () => {
    if (!resultado) return;
    aoSalvar(resultado);
    aoFechar();
  };
  return (
    <Folha visivel titulo="Medida caseira" aoFechar={aoFechar} largura={LARGURA_FOLHA}
      rodape={<>
        {atual ? <Botao rotulo="Tirar medida" tipo="secundario" aoTocar={() => { aoSalvar(semMedidaCaseira(item)); aoFechar(); }} /> : null}
        <Botao rotulo="Usar medida" aoTocar={usar} desabilitado={!resultado} motivo={motivo} />
      </>}>
      <View style={estilos.corpo}>
        <Texto variante="suave">O aluno vê a medida e o peso, por exemplo “4 colheres de sopa (100 g)”. Os valores e a lista de compras usam o peso.</Texto>
        <Escolha chips rotulo="Medida" valor={escolhida} aoMudar={setEscolhida}
          opcoes={[...daBiblioteca.map((m) => ({ valor: m.nome, rotulo: `${m.nome} (${numeroParaTela(m.quantidade)} ${unidade})` })), { valor: OUTRA, rotulo: 'Outra medida' }]} />
        {outra ? (
          <View style={estilos.linha}>
            <View style={estilos.nome}>
              <Campo rotulo="Nome da medida" valor={nome} aoMudar={setNome} maxLength={MEDIDA_CASEIRA_MAXIMO} placeholder="Ex.: concha" />
            </View>
            <View style={estilos.numero}>
              <CampoNumerico rotulo={`Peso de 1 medida (${unidade})`} valor={peso} aoMudar={setPeso} />
            </View>
          </View>
        ) : null}
        <View style={estilos.numero}>
          <CampoNumerico rotulo="Quantas medidas" valor={quantas} aoMudar={setQuantas} erro={erroDeQuantas} />
        </View>
        {resultado ? <Texto numerico>{`Fica: ${textoDaQuantidade(resultado)}`}</Texto> : null}
        {outra && daBiblioteca.length === 0 && alimento ? (
          <Texto variante="pequeno" cor="suave">Para reaproveitar a medida em outras dietas, cadastre-a no alimento, na Biblioteca.</Texto>
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  nome: { flexGrow: 1, flexBasis: 200, minWidth: 0 },
  numero: { width: 180 },
});
