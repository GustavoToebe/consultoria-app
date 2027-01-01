import { router } from 'expo-router';
import { ChevronRight, ExternalLink, Flame, Link2, Pencil, ShieldCheck, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { EmAlta, ItemEmAlta } from '../../api/posts';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { enderecoDoItem, linhaDoItem, NOME_DA_REDE, rodapeDoEmAlta, subtituloDoEmAlta, subtituloDoItem } from '../../dominio/emAlta';
import { contornoDoCartao } from '../../dominio/preferencias';
import { colunasDosTemas, TEMAS_NO_CELULAR, VAO_DOS_TEMAS } from '../../dominio/temasDeHoje';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { ICONE_DA_REDE, VERMELHO_DO_YOUTUBE } from '../../ui/IconesDeRedes';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

const ICONE: Record<ItemEmAlta['rede'], (typeof ICONE_DA_REDE)['youtube']> = { YOUTUBE: ICONE_DA_REDE.youtube, INSTAGRAM: ICONE_DA_REDE.instagram, TIKTOK: ICONE_DA_REDE.tiktok };

/** "Em alta": o que a equipe escolheu e os vídeos da semana no YouTube. `aoTrazer` nulo (sem o Over) tira o cartão de trazer. */
export function SecaoEmAlta({ emAlta, hoje, largura, comOver, aoTrazer }: { emAlta: EmAlta; hoje: string; largura: number; comOver: boolean; aoTrazer: (() => void) | null }) {
  const { fatorTexto } = useTema();
  const [todos, setTodos] = useState(false);
  const [aberto, setAberto] = useState<ItemEmAlta | null>(null);
  const { itens, data } = emAlta;
  const colunas = (l: number) => colunasDosTemas(l, itens.length + (aoTrazer ? 1 : 0), fatorTexto);
  const cortar = colunas(largura) === 1 && itens.length > TEMAS_NO_CELULAR + 1;
  return (
    <View style={estilos.secao}>
      <View style={estilos.topo}>
        <Texto variante="subtitulo" nivel={2}>Em alta</Texto>
        <Texto variante="suave">{subtituloDoEmAlta(itens)}</Texto>
      </View>
      <View role="list" aria-label="Em alta">
        <Grade gap={VAO_DOS_TEMAS} ultimaLinha="esticar" colunas={colunas}>
          {(cortar && !todos ? itens.slice(0, TEMAS_NO_CELULAR) : itens).map((i) => <CartaoDoItem key={i.link} item={i} aoTocar={() => setAberto(i)} />)}
          {aoTrazer ? <CartaoDeTrazer key="trazer" aoTocar={aoTrazer} /> : null}
        </Grade>
      </View>
      {cortar ? <LinhaDeAcoes><Botao rotulo={todos ? 'Mostrar menos' : 'Mostrar mais em alta'} tipo="secundario" aoTocar={() => setTodos(!todos)} /></LinhaDeAcoes> : null}
      {data ? <Texto variante="pequeno">{rodapeDoEmAlta(data, hoje)}</Texto> : null}
      {aberto ? <FolhaDoItem item={aberto} comOver={comOver} aoFechar={() => setAberto(null)} /> : null}
    </View>
  );
}

function CartaoDoItem({ item, aoTocar }: { item: ItemEmAlta; aoTocar: () => void }) {
  const { cores, bordas, preferencias } = useTema();
  const Icone = ICONE[item.rede];
  return (
    <View role="listitem" style={estilos.celula}>
      <Pressable accessibilityRole="button" aria-haspopup="dialog" accessibilityLabel={`${NOME_DA_REDE[item.rede]}: ${item.titulo}. ${linhaDoItem(item)}`} onPress={aoTocar}
        style={(estado) => [estilos.cartao, {
          backgroundColor: sobre(estado) ? cores.sobre : cores.superficie, borderWidth: bordas.bloco,
          borderColor: contornoDoCartao(cores, preferencias.contraste), boxShadow: cores.sombra,
        }]}>
        <View style={estilos.alto}>
          <View style={estilos.rede}>
            <Icone size={18} color={item.rede === 'YOUTUBE' ? VERMELHO_DO_YOUTUBE : cores.textoSuave} />
            <Texto variante="pequeno">{NOME_DA_REDE[item.rede]}</Texto>
          </View>
          <ChevronRight size={20} color={cores.textoSuave} aria-hidden />
        </View>
        <Texto variante="bloco">{item.titulo}</Texto>
        <Texto variante="pequeno">{linhaDoItem(item)}</Texto>
      </Pressable>
    </View>
  );
}

function CartaoDeTrazer({ aoTocar }: { aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={estilos.celula}>
      <Pressable accessibilityRole="button" aria-haspopup="dialog" accessibilityLabel="Trazer um link ou print" onPress={aoTocar}
        style={(estado) => [estilos.cartao, estilos.trazer, { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : cores.superficie }]}>
        <Link2 size={24} color={cores.acao} aria-hidden />
        <Texto variante="bloco" style={estilos.centro}>Trazer um link ou print</Texto>
        <Texto variante="pequeno" style={estilos.centro}>{`O ${NOME_DO_AGENTE} faz a sua versão`}</Texto>
      </Pressable>
    </View>
  );
}

function FolhaDoItem({ item, comOver, aoFechar }: { item: ItemEmAlta; comOver: boolean; aoFechar: () => void }) {
  const { avisar } = useAviso();
  const daEquipe = item.origem === 'EQUIPE';
  const abrir = () => void abrirLinkExterno(item.link).then((abriu) => { if (!abriu) avisar('Não foi possível abrir o original.', 'perigo'); });
  return (
    <Folha visivel titulo={item.titulo} subtitulo={subtituloDoItem(item)} aoFechar={aoFechar}
      rodape={<>
        <Botao rotulo="Ver o original" rotuloAcessivel={`Ver o original no ${NOME_DA_REDE[item.rede]}, fora do app`} tipo="secundario" Icone={ExternalLink} aoTocar={abrir} />
        <Botao rotulo={comOver ? `Criar com o ${NOME_DO_AGENTE}` : 'Criar post'} Icone={comOver ? Sparkles : undefined} aoTocar={() => { aoFechar(); router.push(enderecoDoItem(item, comOver)); }} />
      </>}>
      <View style={estilos.corpo}>
        <ListaComIcones itens={[
          { icone: Flame, nome: daEquipe ? 'Por que funciona' : 'Por que chama atenção', texto: item.porQue },
          { icone: Pencil, nome: daEquipe ? 'Como adaptar' : 'Como fazer a sua versão', texto: item.comoAdaptar },
          { icone: ShieldCheck, nome: 'Faça a sua versão', texto: 'Não copie o vídeo nem o texto do original.' },
        ]} />
        {daEquipe ? null : <Texto variante="pequeno">Análise do Overtraining a partir do título e da descrição do vídeo. Não é conteúdo do YouTube.</Texto>}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(2) },
  topo: { gap: espaco(0.5) },
  celula: { flexGrow: 1 },
  cartao: { flexGrow: 1, gap: espaco(1.5), padding: espaco(2), borderRadius: RAIO },
  trazer: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: espaco(0.5) },
  alto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rede: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  centro: { textAlign: 'center' },
  corpo: { gap: espaco(2) },
});
