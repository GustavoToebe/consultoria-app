import type { Href } from 'expo-router';
import { Archive, Ellipsis } from 'lucide-react-native';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, type TextInput, useWindowDimensions, View } from 'react-native';

import type { Categoria, GrupoDeCategoria } from '../../api/financeiroTipos';
import { alterarCategoria, arquivarCategoria, criarCategoria, usoDasCategorias } from '../../api/rotas';
import { extratoDaCategoria, extratoParaEndereco, type FiltrosDoExtrato } from '../../dominio/filtrosDoFinanceiro';
import { LIMITES } from '../../dominio/financeiro';
import { categoriaJaUsada, GRUPOS_DE_CATEGORIA, textoDoUso } from '../../dominio/movimentacoes';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { BORDA_DA_LINHA, RECUO_DA_LINHA } from '../../ui/colunasDaLista';
import { erroDeConexao, errosPorCampo, textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { useRolagem } from '../../ui/RolagemComTopo';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { avisoDeConflito, ehConflito } from './comum';

const web = Platform.OS === 'web';
const SEM_NOME = 'Dê um nome à categoria.';

/** Todo erro ao gravar aparece embaixo do campo: é o único da linha, e é ali que se tenta de novo. */
const erroNoCampo = (e: unknown) => (ehConflito(e) ? avisoDeConflito('A categoria foi alterada') : errosPorCampo(e).nome ?? textoDoErro(e));

/** Depois do efeito da `Folha` e do clique, que levam o foco para outro lugar. */
function focarDepois(alvo: RefObject<{ focus: () => void } | null>): () => void {
  const t = setTimeout(() => alvo.current?.focus());
  return () => clearTimeout(t);
}

/**
 * Categorias dos lançamentos numa janela só, no padrão de "Organizar categorias" da Vitrine: uma aba por grupo, criar na `faixa` fixa já no
 * grupo da aba, renomear na linha (Enter salva, Esc cancela só a linha) e arquivar no ⋯, com "Desfazer". Cada linha diz o uso do mês e abre
 * o Extrato com o mesmo recorte. O uso é buscado a cada abertura e a cada `mudancas` (o "Desfazer" de um pagamento alcança a janela aberta).
 */
export function FolhaDeCategorias({ podeAlterar, categorias, mudancas, aoRenomear, aoVerNoExtrato, aoFechar }: {
  podeAlterar: boolean;
  categorias: { dados?: Categoria[]; erro?: unknown; recarregar: () => void; definir: (dados: Categoria[]) => void };
  mudancas: number;
  /** O nome muda também no que já foi registrado: quem mostra lançamentos busca de novo. */
  aoRenomear: () => void;
  aoVerNoExtrato: (filtros: FiltrosDoExtrato) => void;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const uso = useCarregar(`uso-das-categorias|${mudancas}`, () => usoDasCategorias());
  const [grupo, setGrupo] = useState<GrupoDeCategoria>('DESPESA');
  const [menu, setMenu] = useState<Categoria | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<string | null>(null);
  // A janela fica no centro: sem a altura da maior aba já vista, trocar de aba tiraria as abas de baixo do mouse.
  const [altura, setAltura] = useState(0);
  const campoNovo = useRef<TextInput>(null);

  const todas = categorias.dados ?? [];
  // A versão e a lista de agora, para a resposta que chega depois de outra mudança.
  const atuais = useRef(todas);
  useEffect(() => { atuais.current = todas; });

  // A linha salva ou arquivada leva o foco embora: ele volta para um botão da lista, a não ser que a pessoa já esteja em outro lugar.
  const focoPedido = useRef<string | null>(null);
  useEffect(() => {
    if (!web || !focoPedido.current) return;
    if (document.activeElement !== document.body) { focoPedido.current = null; return; }
    const alvo = document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(focoPedido.current)}"]`);
    if (!alvo) return;
    focoPedido.current = null;
    alvo.focus();
  });

  const trocar = (nova: Categoria) => { categorias.definir(atuais.current.map((c) => (c.id === nova.id ? nova : c))); categorias.recarregar(); };
  const renomear = async (id: string, nome: string) => {
    const c = atuais.current.find((x) => x.id === id);
    if (!c) return;
    try {
      const nova = await alterarCategoria(id, { nome, grupo: c.grupo, versao: c.versao });
      focoPedido.current = `Renomear categoria ${nova.nome}`;
      setEditando((atual) => (atual === id ? null : atual));
      trocar(nova);
      aoRenomear();
    } catch (e) {
      if (ehConflito(e)) categorias.recarregar();
      throw e;
    }
  };
  const doGrupo = todas.filter((c) => c.grupo === grupo && !c.arquivada);
  const arquivadas = todas.filter((c) => c.grupo === grupo && c.arquivada);
  const arquivar = (c: Categoria) => {
    if (ocupada) return;
    const i = doGrupo.findIndex((x) => x.id === c.id);
    const vizinha = doGrupo[i + 1] ?? doGrupo[i - 1];
    setOcupada(c.id);
    arquivarCategoria(c.id, true).then((nova) => {
      focoPedido.current = vizinha ? `Ações de ${vizinha.nome}` : `Arquivadas (${arquivadas.length + 1})`;
      trocar(nova);
      avisar(`${c.nome} arquivada. O que já foi registrado não muda.`, 'sucesso', { rotulo: 'Desfazer', aoTocar: () => desarquivar(c) });
    }, (e: unknown) => avisar(textoDoErro(e), 'perigo')).finally(() => setOcupada(null));
  };
  /** Também é o "Desfazer", que pode ser tocado com a janela já fechada: só recarrega. */
  const desarquivar = (c: Categoria) => {
    setOcupada(c.id);
    arquivarCategoria(c.id, false).then(() => {
      focoPedido.current = `Ações de ${c.nome}`;
      categorias.recarregar();
      avisar(`${c.nome} voltou para a lista.`, 'sucesso');
    }, (e: unknown) => avisar(textoDoErro(e), 'perigo')).finally(() => setOcupada(null));
  };

  const linha = (c: Categoria) => {
    if (editando === c.id) {
      return (
        <LinhaRenomeando nomeAtual={c.nome} jaUsada={categoriaJaUsada(c, uso.dados)} aoSalvar={(nome) => renomear(c.id, nome)}
          aoSair={() => { focoPedido.current = `Renomear categoria ${c.nome}`; setEditando(null); }} />
      );
    }
    const filtros = uso.dados && categoriaJaUsada(c, uso.dados) ? extratoDaCategoria(c.id, uso.dados) : null;
    return (
      <LinhaDaLista titulo={c.nome} metadados={uso.dados ? textoDoUso(c, uso.dados) : uso.erro ? undefined : 'Buscando o uso…'} esmaecido={ocupada === c.id}
        {...(filtros ? {
          aoTocarTextos: () => aoVerNoExtrato(filtros), rotuloDosTextos: `${c.nome}: ver no Extrato`,
          hrefDosTextos: { pathname: '/treinador/financeiro', params: { aba: 'lancamentos', ...extratoParaEndereco(filtros) } } as Href,
        } : null)}
        acoes={!podeAlterar ? undefined : c.arquivada
          ? <Botao rotulo="Desarquivar" rotuloAcessivel={`Desarquivar ${c.nome}`} tipo="secundario" carregando={ocupada === c.id} aoTocar={() => desarquivar(c)} />
          : (
            <>
              <Botao rotulo="Renomear" rotuloAcessivel={`Renomear categoria ${c.nome}`} tipo="secundario" aoTocar={() => setEditando(c.id)} />
              <IconeBotao Icone={Ellipsis} rotulo={`Ações de ${c.nome}`} aoTocar={() => setMenu(c)} />
            </>
          )} />
    );
  };
  const lista = (itens: Categoria[], rotulo: string) => (
    <View role="list" aria-label={rotulo}>
      <ListaDeLinhas divisorias>{itens.map((c) => <View key={c.id} role="listitem">{linha(c)}</View>)}</ListaDeLinhas>
    </View>
  );

  const aba = GRUPOS_DE_CATEGORIA.find((g) => g.valor === grupo)!;
  return (
    <Folha visivel titulo="Categorias" aoFechar={aoFechar}
      faixa={(
        <View style={estilos.faixa}>
          <Abas ativa={grupo} aoMudar={(g) => { setEditando(null); focoPedido.current = null; setGrupo(g); }} fundo={cores.superficie}
            abas={GRUPOS_DE_CATEGORIA.map((g) => ({
              valor: g.valor, rotulo: g.rotulo, contagem: categorias.dados ? todas.filter((c) => c.grupo === g.valor && !c.arquivada).length : undefined,
            }))} />
          <Texto variante="suave">{aba.frase}</Texto>
          {podeAlterar ? <NovaCategoria ref={campoNovo} grupo={grupo} aoPerder={categorias.recarregar} aoCriar={(nova) => {
            avisar(`${nova.nome} criada em ${aba.rotulo}.`, 'sucesso');
            categorias.definir([...atuais.current, nova]);
            categorias.recarregar();
          }} /> : null}
        </View>
      )}>
      <DoComecoACadaAba aba={grupo} />
      {categorias.erro ? <MensagemErro texto={textoDoErro(categorias.erro)} erro={categorias.erro} tentarDeNovo={categorias.recarregar} /> : null}
      {!categorias.dados && !categorias.erro ? <Esqueleto texto="Carregando as categorias" cartoes={2} /> : null}
      {categorias.dados ? (
        <>
          {uso.erro ? <MensagemErro texto={`O uso de cada categoria não carregou. ${textoDoErro(uso.erro)}`} erro={uso.erro} tentarDeNovo={uso.recarregar} /> : null}
          <View style={{ minHeight: altura }}>
            <View onLayout={(e) => { const h = e.nativeEvent.layout.height; setAltura((a) => Math.max(a, h)); }}>
              {doGrupo.length > 0 ? lista(doGrupo, aba.rotulo)
                : <Texto variante="suave">{podeAlterar ? 'Nenhuma categoria em uso aqui. Crie uma no campo acima.' : 'Nenhuma categoria em uso aqui.'}</Texto>}
            </View>
            {arquivadas.length > 0 ? (
              <SecaoRecolhivel key={grupo} titulo={`Arquivadas (${arquivadas.length})`}>{lista(arquivadas, `${aba.rotulo} arquivadas`)}</SecaoRecolhivel>
            ) : null}
          </View>
        </>
      ) : null}
      {menu ? (
        <FolhaDeAcoes titulo={menu.nome} aoFechar={() => setMenu(null)} acoes={[
          { rotulo: 'Arquivar categoria', detalhe: 'Sai das escolhas. O que já foi registrado não muda.', Icone: Archive, aoTocar: () => arquivar(menu) },
        ]} />
      ) : null}
    </Folha>
  );
}

/** Dentro da `Folha`, dona da rolagem: a aba nova começa do começo, não no ponto em que a anterior estava rolada. */
function DoComecoACadaAba({ aba }: { aba: GrupoDeCategoria }) {
  const { rolarAoInicio } = useRolagem();
  useEffect(() => { rolarAoInicio(); }, [aba, rolarAoInicio]);
  return null;
}

/** Campo e "Criar" na mesma linha. O botão nunca apaga: o erro vai no campo. Trocar de aba mantém o nome digitado. */
function NovaCategoria({ ref, grupo, aoCriar, aoPerder }: { ref: RefObject<TextInput | null>; grupo: GrupoDeCategoria; aoCriar: (nova: Categoria) => void; aoPerder: () => void }) {
  const { cores } = useTema();
  const [nome, setNome] = useState('');
  // O nome repetido vale só para o grupo em que foi tentado.
  const [erro, setErro] = useState<{ grupo: GrupoDeCategoria; texto: string } | null>(null);
  const [criando, setCriando] = useState(false);
  const enviando = useRef(false);
  // Na folha de baixo (celular) o foco não vai ao campo: o teclado abriria por cima da lista.
  const { width } = useWindowDimensions();
  const [focar] = useState(web && width >= LARGURA_MENU_LATERAL);
  useEffect(() => (focar ? focarDepois(ref) : undefined), [focar, ref]);
  const criar = () => {
    if (enviando.current) return;
    if (!nome.trim()) { setErro({ grupo, texto: SEM_NOME }); focarDepois(ref); return; }
    enviando.current = true;
    setCriando(true);
    setErro(null);
    criarCategoria({ nome: nome.trim(), grupo }).then(
      (nova) => { setNome(''); aoCriar(nova); },
      // Sem resposta, a categoria pode ter sido gravada: a lista busca de novo.
      (e: unknown) => { if (erroDeConexao(e)) aoPerder(); setErro({ grupo, texto: erroNoCampo(e) }); focarDepois(ref); },
    ).finally(() => { enviando.current = false; setCriando(false); });
  };
  return (
    <View style={estilos.grupo}>
      {/* Rótulo fora do `Campo` para o botão alinhar com a caixa, também quando o erro aparece embaixo dela. */}
      <Texto variante="rotulo" cor={cores.texto} aria-hidden>Nova categoria</Texto>
      <View style={estilos.linhaDoCampo}>
        <View style={estilos.campo}>
          <Campo ref={ref} rotulo="Nova categoria" rotuloOculto valor={nome} erro={erro?.grupo === grupo ? erro.texto : null} maxLength={LIMITES.categoria} returnKeyType="done"
            aoMudar={(t) => { setNome(t); setErro(null); }} onSubmitEditing={criar} />
        </View>
        <Botao rotulo="Criar" rotuloAcessivel="Criar categoria" tipo="acao" carregando={criando} aoTocar={criar} />
      </View>
    </View>
  );
}

/** A linha em renomeação: o nome vira campo já focado; Enter salva e Esc cancela só a linha. O que falhou fica no campo, com o texto digitado. */
function LinhaRenomeando({ nomeAtual, jaUsada, aoSalvar, aoSair }: { nomeAtual: string; jaUsada: boolean; aoSalvar: (nome: string) => Promise<void>; aoSair: () => void }) {
  const [nome, setNome] = useState(nomeAtual);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const enviando = useRef(false);
  const campo = useRef<TextInput>(null);
  useEffect(() => (web ? focarDepois(campo) : undefined), []);
  const salvar = () => {
    if (enviando.current) return;
    const limpo = nome.trim();
    if (!limpo) { setErro(SEM_NOME); focarDepois(campo); return; }
    if (limpo === nomeAtual) return aoSair();
    enviando.current = true;
    setSalvando(true);
    setErro(null);
    aoSalvar(limpo).catch((e: unknown) => { setErro(erroNoCampo(e)); focarDepois(campo); }).finally(() => { enviando.current = false; setSalvando(false); });
  };
  // A `Folha` não fecha no Esc que chega já tratado (`preventDefault`).
  const teclar = { onKeyDownCapture: (e: { key: string; preventDefault: () => void }) => { if (e.key === 'Escape' && !salvando) { e.preventDefault(); aoSair(); } } } as object;
  return (
    <View {...teclar} style={estilos.linhaEmEdicao}>
      <View style={estilos.campo}>
        <Campo ref={campo} rotulo={`Nome da categoria ${nomeAtual}`} rotuloOculto valor={nome} erro={erro} maxLength={LIMITES.categoria} autoFocus={!web} selectTextOnFocus
          returnKeyType="done" ajuda={jaUsada ? 'O nome novo vale também para o que já foi registrado.' : undefined}
          aoMudar={(t) => { setNome(t); setErro(null); }} onSubmitEditing={salvar} />
      </View>
      <View style={estilos.acoesDaEdicao}>
        <Botao rotulo="Cancelar" rotuloAcessivel={`Cancelar renomear ${nomeAtual}`} tipo="secundario" desabilitado={salvando} aoTocar={aoSair} />
        <Botao rotulo="Salvar" rotuloAcessivel={`Salvar nome da categoria ${nomeAtual}`} carregando={salvando} aoTocar={salvar} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // A `faixa` da Folha tem 8 px em cima e embaixo; as abas encostam em cima e o campo respira embaixo.
  faixa: { paddingBottom: espaco(1), gap: espaco(1.5) },
  grupo: { gap: espaco(0.5) },
  linhaDoCampo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1) },
  campo: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  // O mesmo recuo da `LinhaDaLista` (borda + 12 px), para o campo começar onde o nome estava.
  linhaEmEdicao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1), padding: RECUO_DA_LINHA + BORDA_DA_LINHA },
  acoesDaEdicao: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
