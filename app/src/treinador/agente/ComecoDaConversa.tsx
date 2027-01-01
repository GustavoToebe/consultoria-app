import { usePathname } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { contextoDaRota, gruposDePedidos, type GrupoDePedidos, type PedidoPronto } from '../../dominio/agente';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { useFestaAgora } from '../../ui/EnfeitesDaFesta';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { EscolhaDoAluno } from '../EscolhaDoAluno';
import { focarNaConversa, idDoGrupo, useAgente } from './agente';
import { GARANTIAS, ICONES_DOS_GRUPOS } from './icones';
import { SimboloDoOver } from './SimboloDoOver';

/** O cartão de grupo cresce até aqui para ocupar a altura que sobra; além disso viraria caixa vazia. */
const ALTURA_MAXIMA_DO_GRUPO = 132;
const VAO = espaco(1);

/**
 * Conversa vazia: os grupos do que ele faz, os pedidos prontos de um deles e, quando falta, de qual aluno se fala. Tocar num
 * pedido só enche o campo com a frase inteira; quem envia é a pessoa.
 */
export function ComecoDaConversa() {
  const { contexto, escrever, passo, irAoPasso, escolherAluno } = useAgente()!;
  const { pode } = useSessao();
  const rota = contextoDaRota(usePathname());
  const grupos = gruposDePedidos(rota && 'tipo' in rota ? rota.tipo : null, pode);
  const aberto = passo ? grupos.find((g) => g.chave === passo.grupo) : undefined;

  const usar = (pedido: PedidoPronto, nome: string) => {
    escrever(pedido.texto(nome));
    focarNaConversa();
  };
  if (aberto && passo?.pedido) {
    const { pedido } = passo;
    return (
      <EscolhaDoAluno semAlunos="Cadastre um aluno em Alunos para pedir algo sobre ele." aoEscolher={(a) => {
        escolherAluno(a);
        irAoPasso({ grupo: aberto.chave });
        usar(pedido, a.nome);
      }} />
    );
  }
  if (aberto) {
    return (
      <View style={estilos.comeco}>
        <Texto variante="suave">{aberto.frase}. Toque num pedido para levá-lo ao campo.</Texto>
        <View role="list" aria-label={`Pedidos prontos: ${aberto.titulo}`} style={estilos.lista}>
          {aberto.pedidos.map((p) => (
            <View key={p.rotulo} role="listitem">
              <ItemDeLista titulo={p.rotulo} detalhe={!p.deAluno || contexto ? p.texto(contexto?.nome ?? '') : 'Escolha o aluno antes.'}
                aoTocar={() => (p.deAluno && !contexto ? irAoPasso({ grupo: aberto.chave, pedido: p }) : usar(p, contexto?.nome ?? ''))} />
            </View>
          ))}
        </View>
        <ListaComIcones compacta itens={GARANTIAS} />
      </View>
    );
  }
  return <Grupos grupos={grupos} nome={contexto?.nome} aoAbrir={(g) => irAoPasso({ grupo: g.chave })} />;
}

function Grupos({ grupos, nome, aoAbrir }: { grupos: GrupoDePedidos[]; nome: string | undefined; aoAbrir: (g: GrupoDePedidos) => void }) {
  const { cores } = useTema();
  const festa = useFestaAgora();
  const linhas = Math.ceil(grupos.length / 2);
  return (
    <View style={estilos.comeco}>
      <View style={[estilos.saudacao, festa && estilos.lugarDoChapeu]}>
        <SimboloDoOver tamanho={28} />
        <Texto variante="bloco" nivel={3} style={estilos.flexivel}>{nome ? `O que fazer com ${nome}?` : 'Oi! O que você precisa?'}</Texto>
      </View>
      {linhas ? (
        <View role="group" aria-label="O que dá para pedir" style={[estilos.grade, { maxHeight: linhas * ALTURA_MAXIMA_DO_GRUPO + (linhas - 1) * VAO }]}>
          {grupos.map((g) => {
            const Icone = ICONES_DOS_GRUPOS[g.chave];
            return (
              <Pressable key={g.chave} nativeID={idDoGrupo(g.chave)} accessibilityRole="button" accessibilityLabel={`${g.titulo}. ${g.frase}`} onPress={() => aoAbrir(g)}
                style={(estado) => [estilos.grupo, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: cores.divisor }]}>
                <View style={estilos.tituloDoGrupo}>
                  <Icone size={18} color={cores.textoSuave} aria-hidden />
                  <Texto style={[estilos.forte, estilos.flexivel]}>{g.titulo}</Texto>
                </View>
                <Texto variante="pequeno">{g.frase}</Texto>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <ListaComIcones compacta itens={GARANTIAS} />
    </View>
  );
}

const estilos = StyleSheet.create({
  comeco: { flexGrow: 1, gap: espaco(2) },
  saudacao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // O gorro e o chapéu do símbolo sobem além dele: sem encostar na linha do topo.
  lugarDoChapeu: { paddingTop: espaco(1) },
  flexivel: { flex: 1, minWidth: 0 },
  lista: { gap: VAO },
  grade: { flexGrow: 1, flexDirection: 'row', flexWrap: 'wrap', gap: VAO },
  grupo: { flexGrow: 1, flexBasis: '45%', gap: espaco(0.5), padding: espaco(1.25), borderWidth: 1, borderRadius: RAIO },
  tituloDoGrupo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  forte: { fontFamily: fontes.semi },
});
