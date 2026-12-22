import { Copy, Download, Ruler, Utensils, Wheat } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { catalogoAlimentos, gruposDoCatalogo, importarDoCatalogo, type TipoBiblioteca } from '../../api/rotas';
import type { CatalogoAlimento } from '../../api/tipos';
import {
  chipsDoCatalogoDeAlimentos, CREDITOS_CATALOGO, naBibliotecaParaApi, OPCOES_NA_BIBLIOTECA, SEM_FILTROS_DO_CATALOGO_DE_ALIMENTOS,
  SEM_FILTROS_DO_CATALOGO_DE_EXERCICIOS, semOFiltroDoCatalogoDeAlimentos, textoMostrando, type FiltrosDoCatalogoDeAlimentos,
  type FiltrosDoCatalogoDeExercicios, UNIDADES_DO_CATALOGO,
} from '../../dominio/catalogo';
import { FOLGA_DO_CARTAO } from '../../dominio/colunasDosLembretes';
import { plural } from '../../dominio/formatos';
import { marcadosExistentes } from '../../dominio/selecaoMultiplaSuspensa';
import { CITACAO_DA_TACO, fonteDaTaco, NOTA_DO_CARBOIDRATO_DA_TACO, SELO_DA_TACO, sodioNaTela, temTracoNaLinhaComSodio } from '../../dominio/taco';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { BarraDeFiltros } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { CaixaDaLinha, LinhaDaLista } from '../../ui/LinhaDaLista';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Permitido } from '../../ui/Permitido';
import { SelecaoMultiplaSuspensa } from '../../ui/SelecaoMultiplaSuspensa';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { ListaEmColunas } from '../ListaEmColunas';
import { UmaOpcao } from '../SeletoresDeFiltro';
import { descricaoDoAlimento, LegendaDosAlimentos, ValoresDoAlimento } from './AbaAlimentos';
import { CatalogoDeExercicios, COMO_FUNCIONA_O_CATALOGO } from './CatalogoDeExercicios';
import { FolhaMedidasDoCatalogo } from './FolhaMedidasDoCatalogo';

const DICA_JA_NA_BIBLIOTECA = 'Já está na sua biblioteca (mesmo nome). A importação o ignoraria.';

/** Nos alimentos, também o que vale para a TACO (17/12): ela se usa direto na dieta, e os valores são os da tabela. */
const COMO_FUNCIONA_O_CATALOGO_DE_ALIMENTOS: readonly ItemComIcone[] = [
  ...COMO_FUNCIONA_O_CATALOGO,
  { icone: Utensils, texto: 'A TACO também pode ser usada direto na dieta, sem importar: “Duplicar para editar” só quando quiser mudar o alimento.' },
  { icone: Wheat, texto: NOTA_DO_CARBOIDRATO_DA_TACO },
];

/**
 * Catálogo público (só leitura): marcar vários e importar para a biblioteca da consultoria. Exercícios (21/12, janela de
 * instruções e topo numa linha) e Alimentos são telas separadas; a busca e os filtros de cada um moram aqui, para trocar de
 * tipo e voltar não os perder.
 */
export function AbaCatalogo() {
  const [tipo, setTipo] = useState<TipoBiblioteca>('exercicios');
  const [busca, setBusca] = useState('');
  const [filtrosEx, setFiltrosEx] = useState<FiltrosDoCatalogoDeExercicios>(SEM_FILTROS_DO_CATALOGO_DE_EXERCICIOS);
  const [filtrosAl, setFiltrosAl] = useState<FiltrosDoCatalogoDeAlimentos>(SEM_FILTROS_DO_CATALOGO_DE_ALIMENTOS);
  const raiz = useRef<View>(null);
  const trocou = useRef(false);
  // A escolha remonta com a tela do outro tipo: na web, o foco volta à opção marcada em vez de cair no começo da página.
  useEffect(() => {
    if (!trocou.current) return;
    (raiz.current as unknown as HTMLElement | null)?.querySelector?.<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
  }, [tipo]);
  const escolha = (
    <Escolha
      descricao="Catálogo"
      opcoes={[
        { valor: 'exercicios', rotulo: 'Exercícios' },
        { valor: 'alimentos', rotulo: 'Alimentos' },
      ]}
      valor={tipo}
      aoMudar={(t) => {
        trocou.current = true;
        setTipo(t);
      }}
    />
  );
  return (
    <View ref={raiz} collapsable={false}>
      {tipo === 'exercicios'
        ? <CatalogoDeExercicios escolha={escolha} busca={busca} aoBuscar={setBusca} filtros={filtrosEx} aoFiltrar={setFiltrosEx} />
        : <CatalogoDeAlimentos escolha={escolha} busca={busca} aoBuscar={setBusca} filtros={filtrosAl} aoFiltrar={setFiltrosAl} />}
    </View>
  );
}

/**
 * Alimentos do catálogo: a linha, a legenda e os filtros são os da aba Alimentos; todos os filtros vão à API (a lista vem
 * cortada no limite), inclusive o "Na biblioteca", que compara o nome como a importação.
 */
function CatalogoDeAlimentos({ escolha, busca, aoBuscar, filtros, aoFiltrar }: {
  escolha: ReactNode; busca: string; aoBuscar: (texto: string) => void; filtros: FiltrosDoCatalogoDeAlimentos; aoFiltrar: (f: FiltrosDoCatalogoDeAlimentos) => void;
}) {
  // A lista com ícones em colunas pela área (nunca a janela): numa coluna só, as frases curtas deixavam faixa vazia à direita.
  const area = useAreaDaTela();
  const { avisar } = useAviso();
  const [medidasDoCatalogo, setMedidasDoCatalogo] = useState<CatalogoAlimento | null>(null);
  // Id marcado → é da TACO (a seleção só de alimentos da TACO vira "Duplicar para editar").
  const [marcados, setMarcados] = useState<Map<string, boolean>>(new Map());
  const [importando, setImportando] = useState(false);
  // "Marque ao menos um" só depois de tocar em Importar sem nada marcado; marcar algo apaga.
  const [pediuSemMarcar, setPediuSemMarcar] = useState(false);
  const termo = useAtrasado(busca.trim(), 300);
  const grupos = useCarregar('catalogo-grupos:alimentos', () => gruposDoCatalogo('alimentos'));
  const opcoesDeGrupo = (grupos.dados ?? []).map((g) => ({ valor: g, rotulo: g }));
  // Só vale o grupo que a lista ainda tem (senão "Todos" na tela e 0 no servidor).
  const gruposDoFiltro = [...marcadosExistentes(opcoesDeGrupo, filtros.grupos)].sort();
  const aplicados = { ...filtros, grupos: new Set(gruposDoFiltro) };
  const chips = chipsDoCatalogoDeAlimentos(aplicados, opcoesDeGrupo);
  const unidades = UNIDADES_DO_CATALOGO.map((u) => u.valor).filter((u) => filtros.unidades.has(u));
  const naBiblioteca = naBibliotecaParaApi(filtros.naBiblioteca);
  const { dados, erro, carregando, recarregar } = useCarregar(JSON.stringify(['catalogo', 'alimentos', termo, gruposDoFiltro, unidades, naBiblioteca]),
    () => catalogoAlimentos({ texto: termo, grupos: gruposDoFiltro, unidades, naBiblioteca }));

  const alternar = (id: string, daTaco = false) => {
    setPediuSemMarcar(false);
    setMarcados((m) => {
      const novo = new Map(m);
      if (novo.has(id)) novo.delete(id);
      else novo.set(id, daTaco);
      return novo;
    });
  };
  const duplicar = marcados.size > 0 && [...marcados.values()].every(Boolean);

  const importar = () => {
    if (marcados.size === 0) {
      setPediuSemMarcar(true);
      return;
    }
    setImportando(true);
    importarDoCatalogo('alimentos', [...marcados.keys()]).then(
      (r) => {
        setImportando(false);
        setMarcados(new Map());
        // O selo "Já na biblioteca" vem da API: a lista volta com os importados marcados.
        recarregar();
        avisar(`${plural(r.importados, 'importado', 'importados')}${r.ignorados ? `, ${plural(r.ignorados, 'já estava', 'já estavam')} na biblioteca` : ''}.`, 'sucesso');
      },
      (e: unknown) => {
        setImportando(false);
        avisar(textoDoErro(e), 'perigo');
      },
    );
  };

  /** Começo da linha (a caixa) e o toque nos textos: o que já está na biblioteca não se escolhe. */
  const marcacao = (id: string, nome: string, jaTem: boolean, daTaco: boolean) => ({
    selos: daTaco || jaTem ? [
      ...(daTaco ? [{ texto: SELO_DA_TACO, tipo: 'neutro' as const }] : []), ...(jaTem ? [{ texto: 'Já na biblioteca', tipo: 'neutro' as const }] : []),
    ] : undefined,
    marcado: !jaTem && marcados.has(id),
    inicio: jaTem ? <CaixaJaNaBiblioteca nome={nome} /> : <CaixaDaLinha rotulo={nome} marcado={marcados.has(id)} aoMudar={() => alternar(id, daTaco)} />,
    aoTocarTextos: jaTem ? undefined : () => alternar(id, daTaco),
  });

  // A linha da aba Alimentos: valores (com "Tr" onde a TACO marca traço) e, embaixo, grupo e fatores. Na TACO (17/12), o
  // selo, o sódio (kcal sem dado = "—") e a citação com o número do item na tabela.
  const linhaDoAlimento = (a: CatalogoAlimento) => {
    const daTaco = fonteDaTaco(a.fonte);
    const citacao = daTaco ? `${CITACAO_DA_TACO}${a.codigoFonte ? ` · nº ${a.codigoFonte}` : ''}` : null;
    return (
      <LinhaDaLista key={a.id} titulo={a.nome} valores={<ValoresDoAlimento alimento={a} tracos={a.tracos} sodio={daTaco ? sodioNaTela(a) : undefined} />}
        descricao={[descricaoDoAlimento(a), citacao].filter(Boolean).join(' · ') || undefined}
        {...marcacao(a.id, a.nome, !!a.naBiblioteca, daTaco)}
        acoesAoLado={daTaco}
        acoes={daTaco ? <Permitido codigo="BIBLIOTECA_ALTERAR"><IconeBotao Icone={Ruler} moldura rotulo={`Medidas de ${a.nome}`} aoTocar={() => setMedidasDoCatalogo(a)} /></Permitido> : undefined} />
    );
  };

  const itens = dados?.itens ?? [];

  return (
    <Cartao
      titulo="Catálogo público"
      acoes={<Permitido codigo="BIBLIOTECA_ALTERAR">
        <View style={estilos.acaoDoImportar}>
          <Botao rotulo={duplicar ? `Duplicar para editar (${marcados.size})` : `Importar selecionados (${marcados.size})`} Icone={duplicar ? Copy : Download} carregando={importando} aoTocar={importar} />
          {/* Sempre montado (vazio quando não há o que dizer): o leitor de tela anuncia quando o texto aparece. */}
          <Texto variante="pequeno" accessibilityLiveRegion="polite" style={estilos.avisoDoImportar}>
            {pediuSemMarcar && marcados.size === 0 ? 'Marque ao menos um item para importar.' : ''}
          </Texto>
        </View>
      </Permitido>}>
      {medidasDoCatalogo ? <FolhaMedidasDoCatalogo alimento={medidasDoCatalogo} aoFechar={() => setMedidasDoCatalogo(null)} aoSalvar={recarregar} /> : null}
      <ListaComIcones itens={COMO_FUNCIONA_O_CATALOGO_DE_ALIMENTOS} colunas="auto" larguraDisponivel={Math.max(0, area.largura - FOLGA_DO_CARTAO)} />
      {escolha}
      <BarraDeFiltros busca={{ rotulo: 'Buscar no catálogo', placeholder: 'Nome do alimento', valor: busca, aoMudar: aoBuscar }}
        valor={aplicados} aoAplicar={aoFiltrar} limpo={SEM_FILTROS_DO_CATALOGO_DE_ALIMENTOS} chips={chips}
        aoTirar={(c) => aoFiltrar(semOFiltroDoCatalogoDeAlimentos(aplicados, c))} painelLateral={{ titulo: 'Filtros do catálogo' }}
        seletores={(atual, mudar) => (
          <>
            {opcoesDeGrupo.length > 0 ? (
              <SelecaoMultiplaSuspensa rotulo="Grupo" rotuloDeTodos="Todos os grupos" rotuloDaBusca="Buscar grupo" opcoes={opcoesDeGrupo} marcados={atual.grupos}
                aoMudar={(m) => mudar({ ...atual, grupos: m })} style={estilos.cheio} />
            ) : null}
            <SelecaoMultiplaSuspensa rotulo="Unidade" rotuloDeTodos="Todas as unidades" opcoes={UNIDADES_DO_CATALOGO} marcados={atual.unidades}
              aoMudar={(m) => mudar({ ...atual, unidades: m })} style={estilos.cheio} />
            <UmaOpcao rotulo="Na biblioteca" valor={atual.naBiblioteca} opcoes={OPCOES_NA_BIBLIOTECA} aoMudar={(v) => mudar({ ...atual, naBiblioteca: v })} />
          </>
        )} />
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {dados && itens.length === 0 ? <Vazio titulo="Nenhum resultado no catálogo" texto="Tente outro nome ou ajuste os filtros."
        acao={chips.length ? { rotulo: 'Limpar filtros', aoTocar: () => aoFiltrar(SEM_FILTROS_DO_CATALOGO_DE_ALIMENTOS) } : busca ? { rotulo: 'Limpar busca', aoTocar: () => aoBuscar('') } : undefined} /> : null}
      {dados && itens.length ? (
        <>
          <LegendaDosAlimentos comTraco={itens.some(temTracoNaLinhaComSodio)} />
          <ListaEmColunas divisorias>{itens.map(linhaDoAlimento)}</ListaEmColunas>
        </>
      ) : null}
      {dados && textoMostrando(itens.length, dados.total) ? (
        <Texto variante="pequeno" accessibilityLiveRegion="polite">{textoMostrando(itens.length, dados.total)}</Texto>
      ) : null}
      <View style={estilos.creditos}>
        <Texto variante="suave">{CREDITOS_CATALOGO.alimentos}</Texto>
      </View>
    </Cartao>
  );
}

/**
 * A caixa de quem já está na biblioteca: desabilitada (apagada, só ela: o texto da linha segue legível), com o motivo no
 * nome acessível e, na web, na dica do navegador (`title`, que o react-native-web não repassa: vai pelo nó).
 */
function CaixaJaNaBiblioteca({ nome }: { nome: string }) {
  const no = useRef<View>(null);
  useEffect(() => {
    const el: unknown = no.current;
    if (typeof HTMLElement !== 'undefined' && el instanceof HTMLElement) el.title = DICA_JA_NA_BIBLIOTECA;
  }, []);
  return (
    <View ref={no} style={estilos.caixaDesabilitada}>
      <CaixaDaLinha rotulo={`${nome}, já na biblioteca`} marcado={false} aoMudar={() => undefined} desabilitado />
    </View>
  );
}

const estilos = StyleSheet.create({
  // Controle desabilitado: a caixa apagada diz "não dá para marcar" (o selo ao lado diz o porquê).
  caixaDesabilitada: { opacity: 0.4 },
  // O aviso colado sob o botão, alinhado à mesma borda (P5).
  acaoDoImportar: { alignItems: 'flex-end', gap: espaco(0.5) },
  avisoDoImportar: { textAlign: 'right' },
  cheio: { alignSelf: 'stretch' },
  creditos: { marginTop: espaco(2) },
});
