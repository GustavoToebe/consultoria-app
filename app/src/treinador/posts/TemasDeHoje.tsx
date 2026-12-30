import { router } from 'expo-router';
import { ChevronRight, ExternalLink } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { TemaDeHoje } from '../../api/posts';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { dataParaTela } from '../../dominio/formatos';
import { contornoDoCartao } from '../../dominio/preferencias';
import { CATEGORIA_DO_TEMA, colunasDosTemas, enderecoDoTema, siteDaFonte, TEMAS_NO_CELULAR, VAO_DOS_TEMAS } from '../../dominio/temasDeHoje';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Categoria e título de cada tema; o toque abre o resumo com a fonte. `largura`: a da seção, já medida pela tela. */
export function TemasDeHoje({ titulo, temas, largura, comOver }: { titulo: string; temas: TemaDeHoje[]; largura: number; comOver: boolean }) {
  const { fatorTexto } = useTema();
  const [todos, setTodos] = useState(false);
  const [aberto, setAberto] = useState<TemaDeHoje | null>(null);
  const colunas = (l: number) => colunasDosTemas(l, temas.length, fatorTexto);
  // Um botão para mostrar um tema só ocuparia o lugar dele.
  const cortar = colunas(largura) === 1 && temas.length > TEMAS_NO_CELULAR + 1;
  return (
    <>
      <View role="list" aria-label={titulo}>
        <Grade gap={VAO_DOS_TEMAS} ultimaLinha="esticar" colunas={colunas}>
          {(cortar && !todos ? temas.slice(0, TEMAS_NO_CELULAR) : temas).map((t) => <CartaoDoTema key={t.link + t.titulo} tema={t} aoTocar={() => setAberto(t)} />)}
        </Grade>
      </View>
      {cortar ? <LinhaDeAcoes><Botao rotulo={todos ? 'Mostrar menos temas' : 'Mostrar mais temas'} tipo="secundario" aoTocar={() => setTodos(!todos)} /></LinhaDeAcoes> : null}
      {aberto ? <FolhaDoTema tema={aberto} comOver={comOver} aoFechar={() => setAberto(null)} /> : null}
    </>
  );
}

function CartaoDoTema({ tema, aoTocar }: { tema: TemaDeHoje; aoTocar: () => void }) {
  const { cores, bordas, preferencias, identificacao } = useTema();
  const { nome, cor } = CATEGORIA_DO_TEMA[tema.categoria];
  return (
    <View role="listitem" style={estilos.celula}>
      <Pressable accessibilityRole="button" aria-haspopup="dialog" accessibilityLabel={`${nome}: ${tema.titulo}`} onPress={aoTocar}
        style={(estado) => [estilos.cartao, {
          backgroundColor: sobre(estado) ? cores.sobre : cores.superficie, borderWidth: bordas.bloco,
          borderColor: contornoDoCartao(cores, preferencias.contraste), boxShadow: cores.sombra,
        }]}>
        <View style={estilos.alto}>
          <Selo texto={nome} categoria={identificacao[cor]} />
          <ChevronRight size={20} color={cores.textoSuave} aria-hidden />
        </View>
        <Texto variante="bloco">{tema.titulo}</Texto>
      </Pressable>
    </View>
  );
}

function FolhaDoTema({ tema, comOver, aoFechar }: { tema: TemaDeHoje; comOver: boolean; aoFechar: () => void }) {
  const { identificacao } = useTema();
  const { avisar } = useAviso();
  const { nome, cor } = CATEGORIA_DO_TEMA[tema.categoria];
  const site = siteDaFonte(tema.link);
  const abrirFonte = () => void abrirLinkExterno(tema.link).then((abriu) => { if (!abriu) avisar('Não foi possível abrir a fonte.', 'perigo'); });
  return (
    <Folha visivel titulo={tema.titulo} aoFechar={aoFechar}
      rodape={<Botao rotulo={comOver ? `Criar com o ${NOME_DO_AGENTE}` : 'Criar post'} aoTocar={() => { aoFechar(); router.push(enderecoDoTema(tema, comOver)); }} />}>
      <View style={estilos.corpo}>
        <Selo texto={nome} categoria={identificacao[cor]} />
        <Texto>{tema.resumo}</Texto>
        <ListaDeDados>
          <LinhaDeDado rotulo="Fonte" valor={site} />
          <LinhaDeDado rotulo="Data da fonte" valor={dataParaTela(tema.dataDaFonte)} numerico />
        </ListaDeDados>
        <LinhaDeAcoes>
          <Botao rotulo="Abrir a fonte" rotuloAcessivel={`Abrir a fonte, ${site}, fora do app`} tipo="secundario" Icone={ExternalLink} aoTocar={abrirFonte} />
        </LinhaDeAcoes>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  celula: { flexGrow: 1 },
  cartao: { flexGrow: 1, gap: espaco(1.5), padding: espaco(2), borderRadius: RAIO },
  alto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  corpo: { gap: espaco(2) },
});
