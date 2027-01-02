import { PortalHost } from '@rn-primitives/portal';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { abaInicial, abasDaBiblioteca, type AbaDaBiblioteca } from '../../dominio/abasDaBiblioteca';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { AbaAlimentos } from '../../treinador/biblioteca/AbaAlimentos';
import { AbaCatalogo } from '../../treinador/biblioteca/AbaCatalogo';
import { AbaErgogenicos } from '../../treinador/biblioteca/AbaErgogenicos';
import { AbaExercicios } from '../../treinador/biblioteca/AbaExercicios';
import { AbaSuplementos } from '../../treinador/biblioteca/AbaSuplementos';
import { AvisoSemLigacao } from '../../treinador/biblioteca/ligacoes/AvisoSemLigacao';
import { HOST_DA_BARRA_DA_BIBLIOTECA } from '../../treinador/biblioteca/SelecaoDaBiblioteca';
import { Abas } from '../../ui/Abas';
import { Cabecalho } from '../../ui/Cabecalho';
import { Escolha } from '../../ui/Escolha';
import { Tela } from '../../ui/Tela';

/** Biblioteca da consultoria: exercícios, alimentos, suplementos e o catálogo. Planilhas vão em Importação. */
export default function Biblioteca() {
  const {pode}=useSessao();
  const { aba: abaPedida, busca } = useLocalSearchParams<{ aba?: string; busca?: string }>();
  const pedido = Array.isArray(abaPedida) ? abaPedida[0] : abaPedida;
  const verSuplementos = pedido === 'suplementos';
  const abas = abasDaBiblioteca(pode);
  // A aba mora no endereço (`?aba=`): tocar numa aba é um passo do histórico, então o voltar a desfaz. A aba que o perfil
  // deixou de poder abrir (ex.: permissão tirada) cai na primeira.
  const aba: AbaDaBiblioteca = abaInicial(abaPedida, abas);
  const setAba = (valor: AbaDaBiblioteca) => { if (valor !== aba) router.push({ pathname: '/treinador/biblioteca', params: { aba: valor } }); };
  // A barra do Selecionar (das abas Exercícios, Alimentos e Outros) vem pelo portal, depois da `Tela`: fixa embaixo, fora da
  // rolagem, como em Alunos.
  return (
    <View style={estilos.raiz}>
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      <Cabecalho titulo="Biblioteca" mostrarMarca="celular"
        descricao="Exercícios, alimentos e suplementos que você usa nos planos: cadastre, copie do catálogo pronto ou importe da sua planilha." />
      {/* O conteúdo é o painel da aba (`tabpanel`), com o vão da `Tela`. */}
      <Abas abas={abas} ativa={aba} aoMudar={setAba} vao={espaco(3)}>
      {aba === 'exercicios' ? (
        <>
          <AvisoSemLigacao />
          <AbaExercicios buscaInicial={typeof busca === 'string' ? busca : undefined} />
        </>
      ) : null}
      {aba === 'alimentos' ? (
        <>
          {/* Seleção neutra (não é ação): o primário da área é o "Novo alimento"/"Novo suplemento" do cartão. */}
          <Escolha
            descricao="Mostrar"
            opcoes={[{ valor: 'alimentos', rotulo: 'Alimentos' }, { valor: 'suplementos', rotulo: 'Suplementos' }]}
            valor={verSuplementos ? 'suplementos' : 'alimentos'}
            aoMudar={(valor) => router.push({ pathname: '/treinador/biblioteca', params: { aba: valor } })}
          />
          {verSuplementos ? <AbaSuplementos /> : <AbaAlimentos />}
        </>
      ) : null}
      {aba === 'ergogenicos' && pode('ERGOGENICO_LER') ? <AbaErgogenicos /> : null}
      {aba === 'catalogo' ? <AbaCatalogo /> : null}
      </Abas>
    </Tela>
    <PortalHost name={HOST_DA_BARRA_DA_BIBLIOTECA} />
    </View>
  );
}

const estilos = StyleSheet.create({ raiz: { flex: 1 } });
