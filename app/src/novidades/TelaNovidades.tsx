import { useLocalSearchParams } from 'expo-router';
import { CheckCheck, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { plural } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { espaco, LARGURA_LISTA } from '../tema/tokens';
import { BarraDeFiltros, GrupoDoPainel } from '../ui/BarraDeFiltros';
import { Botao } from '../ui/Botao';
import { Cabecalho } from '../ui/Cabecalho';
import { Escolha } from '../ui/Escolha';
import { Vazio } from '../ui/Estados';
import { LinhaDaLista, ListaDeLinhas } from '../ui/LinhaDaLista';
import { Tela } from '../ui/Tela';
import { Texto } from '../ui/Texto';
import { CorpoDaNovidade } from './CorpoDaNovidade';
import { useNovidades } from './estadoDasNovidades';
import type { Novidade, TipoDaNovidade } from './leitura';
import { AbrirNoApp, SeloDoTipo, SeloNovo } from './PartesDaNovidade';
import {
  areasDa, chipsDoFiltro, filtrar, metadadosDoItem, porMes, ROTULO_DO_TIPO, SEM_FILTRO, type FiltroDasNovidades,
} from './regras';
import { useVistoAoAparecer } from './useVistoAoAparecer';
import { VideoDaNovidade } from './VideoDaNovidade';

/** Com o item aberto e vídeo, texto e vídeo ficam lado a lado a partir desta largura do item. */
const LADO_A_LADO = 880;
/** Coluna do vídeo lado a lado: 40% do item, entre o mínimo do player e um teto (o texto é o principal e leva o resto). */
const larguraDoVideo = (item: number) => Math.round(Math.min(560, Math.max(360, item * 0.4)));

/**
 * Página "Novidades" do treinador: o que mudou no app, do mais novo para o mais antigo, por mês. Abrir a página não marca
 * nada: cada item conta como visto quando aparece na tela (web), ao abrir o "Ler mais" ou no "Marcar todas como vistas".
 * `?aberta=<id>` abre um item já expandido (a janela de entrada e o teste-guarda usam).
 */
export function TelaNovidades() {
  const { lista, estado, naoVistas, marcarVistas } = useNovidades();
  const { aberta } = useLocalSearchParams<{ aberta?: string }>();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroDasNovidades>(SEM_FILTRO);
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set(aberta ? [aberta] : []));
  const mostradas = filtrar(lista, filtro, busca);
  const grupos = porMes(mostradas);
  const areas = areasDa(lista);
  const alternar = (n: Novidade) => {
    const abrir = !abertas.has(n.id);
    if (abrir) marcarVistas([n.id]);
    setAbertas((atual) => {
      const proximo = new Set(atual);
      if (abrir) proximo.add(n.id);
      else proximo.delete(n.id);
      return proximo;
    });
  };
  const contagemDoTipo = (tipo: TipoDaNovidade) => filtrar(lista, { ...filtro, tipo }, busca).length;

  const marcarTodas = estado ? (
    <Botao rotulo="Marcar todas como vistas" tipo="secundario" Icone={CheckCheck} desabilitado={naoVistas.length === 0}
      motivo={naoVistas.length === 0 ? 'Você já viu todas.' : undefined} aoTocar={() => marcarVistas(naoVistas.map((n) => n.id))} />
  ) : null;

  return (
    <Tela largura={LARGURA_LISTA} bordas={['top']}>
      <Cabecalho titulo="Novidades" descricao="O que mudou no Overtraining, do mais novo para o mais antigo. Cada novidade conta como vista quando aparece na tela."
        subtitulo={estado && naoVistas.length ? plural(naoVistas.length, 'não vista', 'não vistas') : undefined} acoes={marcarTodas} />
      {lista.length === 0 ? (
        <Vazio Icone={Sparkles} titulo="Nenhuma novidade por enquanto" texto="Quando o Overtraining ganhar algo novo para você, a novidade aparece aqui." />
      ) : (
        <View style={estilos.corpo}>
          <BarraDeFiltros busca={{ valor: busca, aoMudar: setBusca, rotulo: 'Buscar nas novidades', placeholder: 'Palavra do título ou do texto', inputMode: 'search' }}
            valor={filtro} aoAplicar={setFiltro} limpo={SEM_FILTRO} chips={chipsDoFiltro(filtro)}
            aoTirar={(chave) => setFiltro({ ...filtro, [chave]: null })} painelLateral={{ titulo: 'Filtros das novidades' }}
            resultado={{ itens: { um: 'novidade', varios: 'novidades' }, contar: (r) => filtrar(lista, r, busca).length, total: mostradas.length }}
            seletores={(atuais, mudar) => <>
              <GrupoDoPainel titulo="Identificação" primeiro>
                <Escolha rotulo="Tipo" chips valor={atuais.tipo} aoMudar={(tipo) => mudar({ ...atuais, tipo })}
                  opcoes={[{ valor: null, rotulo: 'Todos' }, ...(['novidade', 'melhoria', 'correcao'] as const).map((t) => ({ valor: t, rotulo: ROTULO_DO_TIPO[t], contagem: contagemDoTipo(t) }))]} />
              </GrupoDoPainel>
              <GrupoDoPainel titulo="Área">
                <Escolha rotulo="Área" chips valor={atuais.area} aoMudar={(area) => mudar({ ...atuais, area })}
                  opcoes={[{ valor: null, rotulo: 'Todas' }, ...areas.map((a) => ({ valor: a, rotulo: a }))]} />
              </GrupoDoPainel>
            </>} />
          {grupos.length === 0 ? (
            <Vazio titulo="Nenhuma novidade encontrada" texto={busca ? `Nada com “${busca.trim()}” nestes filtros. Tente outra palavra ou limpe os filtros.` : 'Nenhuma novidade com estes filtros.'}
              acao={{ rotulo: 'Limpar busca e filtros', aoTocar: () => { setBusca(''); setFiltro(SEM_FILTRO); } }} />
          ) : grupos.map((g) => (
            <View key={g.chave} style={estilos.grupo}>
              <Texto variante="subtitulo" nivel={2}>{g.rotulo}</Texto>
              <ListaDeLinhas>
                {g.itens.map((n) => (
                  <ItemDaNovidade key={n.id} novidade={n} aberta={abertas.has(n.id)} nova={!!estado && !estado.vistas.has(n.id)}
                    aoAlternar={() => alternar(n)} aoVer={(id) => marcarVistas([id])} />
                ))}
              </ListaDeLinhas>
            </View>
          ))}
        </View>
      )}
    </Tela>
  );
}

function ItemDaNovidade({ novidade: n, aberta, nova, aoAlternar, aoVer }: {
  novidade: Novidade; aberta: boolean; nova: boolean; aoAlternar: () => void; aoVer: (id: string) => void;
}) {
  const { cores } = useTema();
  const visto = useVistoAoAparecer(n.id, nova, aoVer);
  const [largura, setLargura] = useState(0);
  const ladoALado = !!n.video && largura >= LADO_A_LADO;
  return (
    <View ref={visto} testID={`novidade-${n.id}`}>
      <LinhaDaLista titulo={n.titulo} metadados={metadadosDoItem(n)} descricao={aberta ? undefined : n.resumo}
        valores={<View style={estilos.selos}><SeloDoTipo tipo={n.tipo} />{nova ? <SeloNovo /> : null}</View>}
        aoTocarTextos={aoAlternar}
        acoes={<Botao rotulo={aberta ? 'Mostrar menos' : 'Ler mais'} rotuloAcessivel={`${aberta ? 'Mostrar menos' : 'Ler mais'}: ${n.titulo}`}
          tipo="secundario" tamanho="pequeno" aoTocar={aoAlternar} />}>
        {aberta ? (
          <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={[estilos.detalhe, { borderTopColor: cores.divisor }, ladoALado ? estilos.ladoALado : null]}>
            {/* Lado a lado, as duas colunas terminam juntas: "Abrir no app" e "Abrir no YouTube" ficam na base de cada uma. */}
            <View style={[estilos.texto, ladoALado ? estilos.colunaDoTexto : null]}>
              <View style={estilos.texto}>
                <Texto>{n.resumo}</Texto>
                <CorpoDaNovidade corpo={n.corpo} />
              </View>
              <View style={estilos.acoes}><AbrirNoApp novidade={n} /></View>
            </View>
            {n.video ? (
              <View style={ladoALado ? [estilos.colunaDoVideo, { width: larguraDoVideo(largura) }] : null}>
                <VideoDaNovidade url={n.video} capitulos={n.capitulos} titulo={n.titulo} esticar={ladoALado} />
              </View>
            ) : null}
          </View>
        ) : null}
      </LinhaDaLista>
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  grupo: { gap: espaco(1.5) },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), marginTop: espaco(0.5) },
  detalhe: { borderTopWidth: 1, padding: espaco(2), gap: espaco(3) },
  ladoALado: { flexDirection: 'row', alignItems: 'stretch' },
  texto: { gap: espaco(2) },
  colunaDoTexto: { flex: 1, minWidth: 0, justifyContent: 'space-between' },
  colunaDoVideo: { flexShrink: 0 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
