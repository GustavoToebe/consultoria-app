import { Search } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { listarAlimentos } from '../../api/rotas';
import type { EscolhaDoItem, ItemNaoEncontrado, PropostaDoPlano } from '../../api/tipos';
import { plural } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { textoDoErro } from '../../ui/erros';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { FolhaAlimentos } from '../dieta/FolhaAlimentos';
import { CHAVE_DOS_ALIMENTOS } from '../plano/cacheDosPlanos';
import { FolhaBiblioteca } from '../treino/FolhaBiblioteca';

const TIRAR = 'tirar';
type Escolhido = typeof TIRAR | { id: string; nome: string };

/**
 * O que o Over citou e a biblioteca não tem: um parecido, outro da biblioteca ou tirar do plano. As escolhas ficam aqui até o
 * "Confirmar", que as manda juntas (dá para corrigir antes, e nada muda no plano com um toque errado).
 */
export function EscolhasDaProposta({ tipo, itens, motivo, enviando, aoConfirmar }: {
  tipo: PropostaDoPlano['tipo']; itens: readonly ItemNaoEncontrado[]; motivo: string | null; enviando: boolean; aoConfirmar: (escolhas: EscolhaDoItem[]) => void;
}) {
  const { pode } = useSessao();
  const { cores } = useTema();
  const [escolhas, setEscolhas] = useState<Readonly<Record<string, Escolhido>>>({});
  const [procurando, setProcurando] = useState<ItemNaoEncontrado | null>(null);
  const dieta = tipo === 'DIETA';
  const alimentos = useCarregarDaSessao(procurando && dieta ? CHAVE_DOS_ALIMENTOS : null, () => listarAlimentos());
  const feitas = itens.filter((i) => escolhas[i.uid]);
  const escolher = (item: ItemNaoEncontrado, e: Escolhido) => { setEscolhas((antes) => ({ ...antes, [item.uid]: e })); setProcurando(null); };

  return (
    <View testID="nao-encontrados" role="group" aria-label="Não encontrado na biblioteca" style={[estilos.bloco, { borderTopColor: cores.divisor }]}>
      <View>
        <Texto style={estilos.forte} nivel={4}>Não encontrado na biblioteca</Texto>
        <Texto variante="suave">{pode('BIBLIOTECA_LER')
          ? 'Escolha o que entra no lugar ou tire do plano.'
          : 'Só quem vê a biblioteca escolhe o que entra no lugar. O seu perfil não tem essa permissão.'}</Texto>
      </View>
      {itens.map((item) => {
        const e = escolhas[item.uid];
        const deFora = e && e !== TIRAR && !item.candidatos.some((c) => c.id === e.id) ? [e] : [];
        const opcoes = [...item.candidatos, ...deFora];
        return (
          <View key={item.uid} role="group" aria-label={`${item.nome}, ${item.onde}`} style={estilos.item}>
            <View>
              <Texto style={estilos.forte}>{item.nome}</Texto>
              <Texto variante="pequeno">{item.onde}</Texto>
            </View>
            {pode('BIBLIOTECA_LER') ? (
              <>
                <Escolha chips descricao={`O que usar no lugar de ${item.nome}`} valor={!e ? '' : e === TIRAR ? TIRAR : e.id}
                  opcoes={[...opcoes.map((c) => ({ valor: c.id, rotulo: c.nome })), { valor: TIRAR, rotulo: 'Tirar do plano' }]}
                  aoMudar={(v) => escolher(item, opcoes.find((c) => c.id === v) ?? TIRAR)} />
                <Botao rotulo="Procurar na biblioteca" rotuloAcessivel={`Procurar na biblioteca no lugar de ${item.nome}`} tipo="fantasma" tamanho="pequeno" cheio={false} Icone={Search} style={estilos.naBorda}
                  carregando={dieta && procurando?.uid === item.uid && !alimentos.dados && !alimentos.erro} desabilitado={enviando} aoTocar={() => setProcurando(item)} />
                {dieta && procurando?.uid === item.uid && alimentos.erro && !alimentos.dados
                  ? <MensagemErro texto={`Não deu para abrir a biblioteca. ${textoDoErro(alimentos.erro)}`} erro={alimentos.erro} tentarDeNovo={alimentos.recarregar} /> : null}
              </>
            ) : null}
          </View>
        );
      })}
      {pode('BIBLIOTECA_LER') ? (
        <Botao rotulo={feitas.length ? `Confirmar ${plural(feitas.length, 'escolha', 'escolhas')}` : 'Confirmar escolhas'} tipo="secundario" tamanho="pequeno" cheio={false} carregando={enviando}
          desabilitado={motivo !== null || !feitas.length} motivo={motivo ?? 'Escolha ao menos um item.'}
          aoTocar={() => aoConfirmar(feitas.map((i) => { const e = escolhas[i.uid]; return { uid: i.uid, bibliotecaId: e === TIRAR ? null : e.id }; }))} />
      ) : null}
      {procurando && !dieta ? (
        <FolhaBiblioteca visivel soDaBiblioteca soForca aoFechar={() => setProcurando(null)}
          aoEscolher={([ex]) => { if (ex && 'id' in ex) escolher(procurando, { id: ex.id, nome: ex.nome }); }} />
      ) : null}
      {procurando && dieta && alimentos.dados ? (
        <FolhaAlimentos soDaBiblioteca alimentos={alimentos.dados} explicacao={`No lugar de ${procurando.nome}. A quantidade continua a mesma; se a unidade não combinar, fica em branco.`}
          aoEscolher={(a) => escolher(procurando, { id: a.id, nome: a.nome })} aoFechar={() => setProcurando(null)} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { borderTopWidth: 1, paddingTop: espaco(1.5), gap: espaco(2), alignItems: 'stretch' },
  item: { gap: espaco(1), alignItems: 'flex-start' },
  forte: { fontFamily: fontes.semi },
  // O botão só texto tem recuo próprio: o ícone fica na borda dos textos.
  naBorda: { marginLeft: -espaco(1.5) },
});
