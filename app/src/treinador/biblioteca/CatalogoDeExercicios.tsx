import { router } from 'expo-router';
import { BookCheck, Check, Download, FileText, Lock, PackageOpen, Pencil } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, Pressable, StyleSheet, useWindowDimensions, View, type PointerEvent } from 'react-native';

import { catalogoExercicios, gruposDoCatalogo, importarDoCatalogo } from '../../api/rotas';
import type { CatalogoExercicio } from '../../api/tipos';
import {
  chipsDoCatalogoDeExercicios, CREDITOS_CATALOGO, equipamentoDoCatalogo, naBibliotecaParaApi, OPCOES_NA_BIBLIOTECA, rotuloDoImportar,
  SEM_FILTROS_DO_CATALOGO_DE_EXERCICIOS, semOFiltroDoCatalogoDeExercicios, textoDaImportacao, textoMostrando, type FiltrosDoCatalogoDeExercicios,
} from '../../dominio/catalogo';
import { midiaParaApi, modalidadesExistentes, OPCOES_DE_MODALIDADE, ORDEM_DAS_MODALIDADES } from '../../dominio/exerciciosDaBiblioteca';
import { inteiroComMilhar } from '../../dominio/formatos';
import { alternarMarcado, LIMITE_DA_SELECAO, marcarTodos, noLimite, textoDaBarra } from '../../dominio/selecaoDaBiblioteca';
import { marcadosExistentes } from '../../dominio/selecaoMultiplaSuspensa';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { BarraDeFiltros } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { DemonstracaoDoExercicio } from '../../ui/DemonstracaoDoExercicio';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { IconeBotao } from '../../ui/IconeBotao';
import { CaixaDaLinha, comDica } from '../../ui/LinhaDaLista';
import type { ItemComIcone } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { ESTILOS_TEXTO } from '../../ui/tipografia';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { Switch } from '../../components/ui/switch';
import { ListaEmColunas } from '../ListaEmColunas';
import { UmaOpcao } from '../SeletoresDeFiltro';
import { JanelaDoExercicioDoCatalogo } from './JanelaDoExercicioDoCatalogo';
import { DetalheDoExercicio, LADO_DA_MINIATURA, LegendaDasModalidades, SeletoresDeExercicios } from './ModalidadeDoExercicio';

/** Como o catálogo funciona, uma regra por item (14/12, lista com ícones; nos exercícios, no ⓘ do título desde 21/12). */
export const COMO_FUNCIONA_O_CATALOGO = [
  { icone: Lock, texto: 'Só leitura: marque o que quer e importe para a sua biblioteca.' },
  // `BibliotecaService.importarCatalogo*`: copia nome, grupo, equipamento e as fotos (pelo id do catálogo) do exercício e
  // valores, fonte e medidas do alimento; o nome que já está ativo na biblioteca (sem caixa) fica de fora.
  { icone: PackageOpen, texto: 'Exercícios vêm com nome, grupo, equipamento e fotos; alimentos, com valores, fonte e medidas caseiras.' },
  { icone: Pencil, texto: 'A cópia vira item da sua biblioteca: você pode editar, e o catálogo pronto não muda.' },
  { icone: BookCheck, texto: 'O que já está nela (mesmo nome) aparece marcado como “Já na biblioteca” e não é copiado de novo.' },
] as const satisfies readonly ItemComIcone[];

/**
 * Exercícios do catálogo público (só leitura): marcar vários e importar para a biblioteca da consultoria. Todos os filtros
 * vão à API (a lista vem cortada no limite). O item tem altura fixa; a foto, o nome e o ícone abrem a mesma janela
 * (`JanelaDoExercicioDoCatalogo`) e só a caixa marca. O que acabou de ser importado vira "Já na biblioteca" aqui mesmo
 * (`importados`), sem recarregar a lista: nada sai do lugar.
 */
export function CatalogoDeExercicios({ escolha, busca, aoBuscar, filtros, aoFiltrar }: {
  escolha: ReactNode; busca: string; aoBuscar: (texto: string) => void; filtros: FiltrosDoCatalogoDeExercicios; aoFiltrar: (f: FiltrosDoCatalogoDeExercicios) => void;
}) {
  const { avisar } = useAviso();
  const { pode } = useSessao();
  const podeImportar = pode('BIBLIOTECA_ALTERAR');
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [importados, setImportados] = useState<ReadonlySet<string>>(new Set());
  const [importando, setImportando] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const termo = useAtrasado(busca.trim(), 300);
  const grupos = useCarregar('catalogo-grupos:exercicios', () => gruposDoCatalogo('exercicios'));
  const opcoesDeGrupo = (grupos.dados ?? []).map((g) => ({ valor: g, rotulo: g }));
  // Só vale o grupo que a lista ainda tem (senão "Todos" na tela e 0 no servidor).
  const gruposDoFiltro = [...marcadosExistentes(opcoesDeGrupo, filtros.grupos)].sort();
  const aplicados = { ...filtros, grupos: new Set(gruposDoFiltro) };
  const chips = chipsDoCatalogoDeExercicios(aplicados, opcoesDeGrupo);
  const consulta = {
    texto: termo, grupos: gruposDoFiltro, modalidades: ORDEM_DAS_MODALIDADES.filter((m) => filtros.modalidades.has(m)),
    imagem: midiaParaApi(filtros.imagem), naBiblioteca: naBibliotecaParaApi(filtros.naBiblioteca),
  };
  const chave = JSON.stringify(['catalogo', 'exercicios', consulta]);
  const { dados, erro, carregando, recarregar, dadosDeOutraChave } = useCarregar(chave, () => catalogoExercicios(consulta));
  const itens = dados?.itens ?? [];
  const jaTem = (e: CatalogoExercicio) => !!e.naBiblioteca || importados.has(e.id);

  // "Selecionar todos deste filtro": quantos faltam. Com a lista inteira na tela, conta aqui; cortada no limite, a API conta.
  const cortada = !!dados && dados.total > itens.length;
  const faltamAqui = itens.filter((e) => !jaTem(e));
  const procurarFaltantes = podeImportar && cortada && !dadosDeOutraChave && filtros.naBiblioteca !== 'SIM';
  const contagem = useCarregar(procurarFaltantes ? JSON.stringify([chave, importados.size]) : null, () => catalogoExercicios({ ...consulta, naBiblioteca: false, limite: 1 }));
  const faltam = !dados || filtros.naBiblioteca === 'SIM' ? 0 : cortada ? (contagem.carregando ? null : contagem.dados?.total ?? null) : faltamAqui.length;
  const [coletando, setColetando] = useState(false);
  const chaveAtual = useRef(chave);
  useEffect(() => { chaveAtual.current = chave; });
  const selecionarTodos = () => {
    if (!cortada) { setMarcados((m) => marcarTodos([...m, ...faltamAqui.map((e) => e.id)])); return; }
    setColetando(true);
    catalogoExercicios({ ...consulta, naBiblioteca: false, limite: LIMITE_DA_SELECAO }).then(
      // A resposta de um filtro que já mudou é descartada.
      (p) => { if (chaveAtual.current === chave) setMarcados((m) => marcarTodos([...m, ...p.itens.map((e) => e.id)])); },
      (e: unknown) => avisar(textoDoErro(e), 'perigo'),
    ).finally(() => setColetando(false));
  };

  const importar = (ids: readonly string[]) => {
    if (importando || ids.length === 0) return;
    setImportando(true);
    importarDoCatalogo('exercicios', [...ids]).then(
      (r) => {
        // Importado ou ignorado, todo id enviado está na biblioteca agora.
        setImportados((antes) => new Set([...antes, ...ids]));
        setMarcados((m) => new Set([...m].filter((id) => !ids.includes(id))));
        avisar(textoDaImportacao(r), 'sucesso');
      },
      (e: unknown) => avisar(textoDoErro(e), 'perigo'),
    ).finally(() => setImportando(false));
  };

  const posicao = itens.findIndex((e) => e.id === aberto);
  const naJanela = posicao >= 0 ? itens[posicao] : null;
  const abrirNaBiblioteca = (nome: string) => {
    setAberto(null);
    depoisDeFecharAsFolhas(() => router.push({ pathname: '/treinador/biblioteca', params: { aba: 'exercicios', busca: nome } }));
  };
  const soOQueNaoTenho = filtros.naBiblioteca === 'NAO';
  const mudarSoOQueNaoTenho = (ligado: boolean) => aoFiltrar({ ...aplicados, naBiblioteca: ligado ? 'NAO' : 'TODOS' });
  const rotuloDoBotao = rotuloDoImportar(marcados.size);

  return (
    <Cartao
      titulo="Catálogo público"
      aoLadoDoTitulo={<DicaDeTexto rotulo="Como o catálogo funciona" titulo="Como o catálogo funciona" itens={COMO_FUNCIONA_O_CATALOGO}
        texto={COMO_FUNCIONA_O_CATALOGO.map((i) => i.texto).join(' ')} />}
      acoes={podeImportar ? (
        <DicaDoBotao rotulo={rotuloDoBotao} motivo={marcados.size === 0 ? 'Marque ao menos um exercício.' : undefined}>
          {(motivo) => <Botao rotulo={rotuloDoBotao} Icone={Download} desabilitado={marcados.size === 0} motivo={motivo} carregando={importando}
            aoTocar={() => importar([...marcados])} />}
        </DicaDoBotao>
      ) : undefined}>
      <BarraDeFiltros arranjo="linhaUnica" antes={escolha}
        busca={{ rotulo: 'Buscar no catálogo', placeholder: 'Buscar no catálogo', valor: busca, aoMudar: aoBuscar, campo: { rotuloOculto: true } }}
        valor={aplicados} aoAplicar={aoFiltrar} limpo={SEM_FILTROS_DO_CATALOGO_DE_EXERCICIOS} chips={chips}
        aoTirar={(c) => aoFiltrar(semOFiltroDoCatalogoDeExercicios(aplicados, c))} painelLateral={{ titulo: 'Filtros do catálogo' }}
        depois={(
          <View style={estilos.soOQueNaoTenho}>
            <Pressable accessible={false} tabIndex={-1} onPress={() => mudarSoOQueNaoTenho(!soOQueNaoTenho)}><Texto variante="rotulo">Só o que não tenho</Texto></Pressable>
            <Switch checked={soOQueNaoTenho} onCheckedChange={mudarSoOQueNaoTenho} accessibilityLabel="Só o que não tenho" />
          </View>
        )}
        seletores={(atual, mudar) => (
          <>
            {/* Sem o Vídeo: o catálogo não tem vídeo (o filtro nunca acharia nada). */}
            <SeletoresDeExercicios atual={atual} mudar={mudar} opcoesDeGrupo={opcoesDeGrupo} opcoesDeModalidades={OPCOES_DE_MODALIDADE} comVideo={false} />
            <UmaOpcao rotulo="Na biblioteca" valor={atual.naBiblioteca} opcoes={OPCOES_NA_BIBLIOTECA} aoMudar={(v) => mudar({ ...atual, naBiblioteca: v })} />
          </>
        )} />
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {dados && itens.length === 0 ? <Vazio titulo="Nenhum resultado no catálogo" texto="Tente outro nome ou ajuste os filtros."
        acao={chips.length ? { rotulo: 'Limpar filtros', aoTocar: () => aoFiltrar(SEM_FILTROS_DO_CATALOGO_DE_EXERCICIOS) } : busca ? { rotulo: 'Limpar busca', aoTocar: () => aoBuscar('') } : undefined} /> : null}
      {/* A seleção continua quando a busca não acha nada: a linha fica, para dar como limpar. */}
      {dados && (itens.length || marcados.size) ? (
        <View style={estilos.contagem}>
          <Texto variante="suave" numerico accessibilityLiveRegion="polite">{`${inteiroComMilhar(dados.total)} ${dados.total === 1 ? 'exercício' : 'exercícios'}`}</Texto>
          {podeImportar && faltam !== 0 ? (
            <Botao rotulo={`Selecionar todos deste filtro${faltam === null ? '' : ` (${inteiroComMilhar(faltam)})`}`} tipo="secundario" tamanho="pequeno"
              carregando={coletando} aoTocar={selecionarTodos} />
          ) : null}
          {marcados.size > 0 ? <Botao rotulo="Limpar seleção" tipo="fantasma" tamanho="pequeno" desabilitado={importando} aoTocar={() => setMarcados(new Set())} /> : null}
          {/* Sempre montado: o leitor de tela anuncia quando a seleção chega ao limite. */}
          <Texto variante="pequeno" accessibilityLiveRegion="polite">{noLimite(marcados.size) ? textoDaBarra(marcados.size) : ''}</Texto>
          <View style={estilos.legenda}><LegendaDasModalidades modalidades={modalidadesExistentes(itens)} /></View>
        </View>
      ) : null}
      {dados && itens.length ? (
        <ListaEmColunas divisorias>
          {itens.map((e) => (
            <ItemDoCatalogo key={e.id} exercicio={e} jaTem={jaTem(e)} marcado={marcados.has(e.id)} marcavel={podeImportar}
              aoMarcar={() => setMarcados((m) => alternarMarcado(m, e.id))} aoAbrir={() => setAberto(e.id)} />
          ))}
        </ListaEmColunas>
      ) : null}
      {dados && textoMostrando(itens.length, dados.total) ? (
        <Texto variante="pequeno" accessibilityLiveRegion="polite">{textoMostrando(itens.length, dados.total)}</Texto>
      ) : null}
      <View style={estilos.creditos}>
        <Texto variante="suave">{CREDITOS_CATALOGO.exercicios}</Texto>
      </View>
      {naJanela ? (
        <JanelaDoExercicioDoCatalogo exercicio={naJanela} posicao={posicao} total={itens.length} jaTem={jaTem(naJanela)} podeImportar={podeImportar} importando={importando}
          aoIr={(i) => setAberto(itens[i]?.id ?? null)} aoImportar={() => importar([naJanela.id])} aoAbrirNaBiblioteca={() => abrirNaBiblioteca(naJanela.nome)}
          aoFechar={() => setAberto(null)} />
      ) : null}
    </Cartao>
  );
}

/**
 * Um item da grade, sempre com a mesma altura (`LinhaDaLista` cresce com o conteúdo e tem um alvo só nos textos): caixa, foto
 * e nome (um alvo só, que abre a janela) e o ícone "Ver instruções", que é o caminho do teclado e do leitor de tela. O que já
 * está na biblioteca tem ✓ no lugar da caixa, a foto apagada e o nome em `textoSuave` (opacidade no texto furaria o 4,5:1).
 */
function ItemDoCatalogo({ exercicio: e, jaTem, marcado, marcavel, aoMarcar, aoAbrir }: {
  exercicio: CatalogoExercicio; jaTem: boolean; marcado: boolean; marcavel: boolean; aoMarcar: () => void; aoAbrir: () => void;
}) {
  const { cores, fatorTexto } = useTema();
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const [emCima, setEmCima] = useState(false);
  const linhasDoNome = largo ? 1 : 2;
  // A letra da pessoa (e, no celular, a do sistema, até 1,5 como no `Texto`) aumenta todos os itens por igual.
  const letra = fatorTexto * Math.min(1.5, PixelRatio.getFontScale());
  const alturaDosTextos = Math.ceil((ESTILOS_TEXTO.bloco.lineHeight! * linhasDoNome + Math.max(20, ESTILOS_TEXTO.pequeno.lineHeight!)) * letra) + espaco(0.5);
  const height = Math.max(LADO_DA_MINIATURA, alturaDosTextos) + espaco(3);
  return (
    <View testID="item-do-catalogo"
      onPointerEnter={(p: PointerEvent) => { if (p.nativeEvent.pointerType === 'mouse') setEmCima(true); }} onPointerLeave={() => setEmCima(false)}
      style={[estilos.item, !largo && estilos.itemEstreito, { height, backgroundColor: marcado || emCima ? cores.sobre : 'transparent', borderColor: marcado ? cores.bordaCampo : 'transparent' }]}>
      {jaTem ? (
        <View ref={comDica('Já está na sua biblioteca (mesmo nome).')} role="img" aria-label={`${e.nome}, já na biblioteca`} style={estilos.jaTem}>
          <Check size={20} color={cores.textoSuave} strokeWidth={2.5} aria-hidden />
        </View>
      ) : marcavel ? <CaixaDaLinha rotulo={e.nome} marcado={marcado} aoMudar={aoMarcar} /> : null}
      <Pressable focusable={false} accessible={false} onPress={aoAbrir} style={[estilos.abrir, !largo && estilos.abrirEstreito]}>
        <View style={jaTem ? estilos.fotoApagada : estilos.foto}>
          {/* Exercício sem foto reserva a caixa (ícone), para o nome alinhar com os que têm. */}
          <DemonstracaoDoExercicio exercicioId={null} nome={e.nome} imagens={e.imagens} papel="EQUIPE" largura={LADO_DA_MINIATURA} altura={LADO_DA_MINIATURA} preencher reservarEspaco />
        </View>
        <View style={estilos.textos}>
          <View ref={comDica(e.nome)}><Texto variante="bloco" numberOfLines={linhasDoNome} cor={jaTem ? cores.textoSuave : undefined}>{e.nome}</Texto></View>
          {/* No celular a foto ao lado já diz que tem imagem: o ícone tiraria o grupo da linha. */}
          <DetalheDoExercicio emUmaLinha exercicio={{ modalidade: e.modalidade, grupoMuscular: e.grupoMuscular, equipamento: equipamentoDoCatalogo(e.modalidade, e.equipamento),
            videoUrl: null, imagemPropriaEm: null, imagens: largo ? e.imagens : [] }} />
        </View>
      </Pressable>
      {/* O `Selo` se alinha ao topo sozinho; a caixa o põe no meio da linha. */}
      {jaTem && largo ? <View><Selo texto="Já na biblioteca" tipo="neutro" /></View> : null}
      <IconeBotao Icone={FileText} rotulo={`Ver instruções de ${e.nome}`} dica="Ver instruções" aoTocar={aoAbrir} />
    </View>
  );
}

const estilos = StyleSheet.create({
  soOQueNaoTenho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE },
  contagem: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  legenda: { marginLeft: 'auto', flexShrink: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), borderWidth: 1, overflow: 'hidden' },
  itemEstreito: { gap: 0, paddingHorizontal: 0 },
  jaTem: { width: ALVO_TOQUE, height: ALVO_TOQUE, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  abrir: { flex: 1, minWidth: 0, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  abrirEstreito: { gap: espaco(1) },
  foto: { flexShrink: 0 },
  fotoApagada: { flexShrink: 0, opacity: 0.6 },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  creditos: { marginTop: espaco(2) },
});
