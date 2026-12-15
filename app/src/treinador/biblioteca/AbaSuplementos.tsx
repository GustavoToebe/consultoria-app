import { ExternalLink, PenLine, Pencil, Pill, Plus, TicketPercent, Trash2 } from 'lucide-react-native';
import { useState } from 'react';

import { alterarSuplemento, criarSuplemento, inativarSuplemento, listarSuplementos } from '../../api/rotas';
import type { SuplementoDaBiblioteca, SuplementoDaBibliotecaRequest } from '../../api/tipos';
import { erroDoLink, TAMANHO_MAXIMO_LINK } from '../../dominio/links';
import {
  categoriasDe,
  descricaoDaPorcao,
  filtrarSuplementos,
  marcaECategoria,
  MAX_CUPOM,
  saboresDoTexto,
  saboresParaCampo,
  saboresParaTela,
} from '../../dominio/suplementos';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDaLista } from '../../ui/LinhaDaLista';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { FOLGA_DO_CARTAO } from '../../dominio/colunasDosLembretes';
import { ListaEmColunas } from '../ListaEmColunas';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Permitido } from '../../ui/Permitido';
import { BarraDaBiblioteca } from './BarraDaBiblioteca';
import { ImportarDePlanilha } from './ImportarDePlanilha';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';

/** O que são os suplementos da biblioteca, uma ideia por item (14/12, lista com ícones; antes, a descrição do cartão). */
const SOBRE_OS_SUPLEMENTOS: readonly ItemComIcone[] = [
  { icone: Pill, texto: 'Os produtos que você escolhe na sugestão de suplementação da dieta.' },
  // Link e cupom vão para a dieta ao escolher (`SuplementacaoDaDieta`) e o aluno os usa (`CupomDoProduto`, `VerProduto`);
  // dose e horário são campos do `Suplemento` da dieta, não da biblioteca.
  { icone: TicketPercent, texto: 'Na dieta, vêm junto o link e o cupom: o aluno abre o produto e copia o cupom.' },
  { icone: PenLine, texto: 'Nada é somado: dose e horário quem escreve é você, na dieta do aluno.' },
];

/** Suplementos da consultoria: nome, marca, categoria, porção, sabores e link do produto. Não somam nada na dieta. */
export function AbaSuplementos() {
  const area = useAreaDaTela();
  const { avisar } = useAviso();
  const { pode } = useSessao();
  const { dados, erro, carregando, recarregar } = useCarregarDaSessao('biblioteca-suplementos', () => listarSuplementos(), { validade: 0 });
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('');
  const [editando, setEditando] = useState<SuplementoDaBiblioteca | 'novo' | null>(null);
  const [inativar, setInativar] = useState<SuplementoDaBiblioteca | null>(null);
  const lista = filtrarSuplementos(dados ?? [], busca, categoria);
  const categorias = categoriasDe(dados ?? []);

  const confirmarInativar = () => {
    const alvo = inativar;
    setInativar(null);
    if (!alvo) return;
    inativarSuplemento(alvo.id).then(
      () => {
        avisar(`“${alvo.nome}” saiu da biblioteca.`, 'sucesso');
        recarregar();
      },
      (e: unknown) => avisar(textoDoErro(e), 'perigo'),
    );
  };

  const abrir = (s: SuplementoDaBiblioteca) => {
    void abrirLinkExterno(s.link).then((ok) => {
      if (!ok) avisar('Não foi possível abrir o link.', 'perigo');
    });
  };

  return (
    <Cartao
      titulo="Suplementos da biblioteca"
      acoes={<Permitido codigo="BIBLIOTECA_ALTERAR"><Botao rotulo="Novo suplemento" Icone={Plus} aoTocar={() => setEditando('novo')} /></Permitido>}>
      <ListaComIcones itens={SOBRE_OS_SUPLEMENTOS} colunas="auto" larguraDisponivel={Math.max(0, area.largura - FOLGA_DO_CARTAO)} />
      <BarraDaBiblioteca rotulo="Buscar suplemento" placeholder="Nome, marca ou categoria" valor={busca} aoMudar={setBusca} painelLateral={{ titulo: 'Filtros de suplementos' }}
        filtro={categorias.length ? { tipo: 'uma', rotulo: 'Categoria', valor: categoria, todos: '', aoMudar: setCategoria,
          opcoes: [{ valor: '', rotulo: 'Todas' }, ...categorias.map((c) => ({ valor: c, rotulo: c }))] } : null} />
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {dados && lista.length === 0 ? (
        <>
        <Vazio
          titulo={dados.length ? 'Nenhum suplemento encontrado' : 'Biblioteca de suplementos vazia'}
          texto={dados.length ? 'Tente outro termo ou outra categoria.' : pode('BIBLIOTECA_ALTERAR') ? 'Cadastre um suplemento ou importe de uma planilha.' : 'Ainda não há itens cadastrados.'}
          acao={dados.length
            ? categoria ? { rotulo: 'Limpar filtros', aoTocar: () => setCategoria('') } : { rotulo: 'Limpar busca', aoTocar: () => setBusca('') }
            : pode('BIBLIOTECA_ALTERAR') ? { rotulo: 'Cadastrar suplemento', aoTocar: () => setEditando('novo') } : undefined}
        />
        {/* Só a biblioteca realmente vazia: busca ou filtro sem resultado leva a limpar, não a importar. */}
        {dados.length === 0 ? <ImportarDePlanilha destino="suplementos" /> : null}
        </>
      ) : null}
      {lista.length ? <ListaEmColunas divisorias>{lista.map((s) => (
        <LinhaDaLista key={s.id} titulo={s.nome} metadados={marcaECategoria(s)}
          descricao={[`Porção: ${descricaoDaPorcao(s)}`, saboresParaTela(s) !== '—' ? `Sabores: ${saboresParaTela(s)}` : null].filter(Boolean).join(' · ')}
          acoesAoLado={!s.link}
          acoes={<>
            {s.link ? <Botao rotulo="Ver produto" tipo="secundario" Icone={ExternalLink} aoTocar={() => abrir(s)} /> : null}
            <Permitido codigo="BIBLIOTECA_ALTERAR"><IconeBotao Icone={Pencil} moldura rotulo={`Editar ${s.nome}`} aoTocar={() => setEditando(s)} /></Permitido>
          </>} />
      ))}</ListaEmColunas> : null}
      {editando ? (
        <FolhaSuplemento
          inicial={editando === 'novo' ? null : editando}
          aoTirar={editando === 'novo' ? undefined : () => { const alvo = editando; setEditando(null); setInativar(alvo); }}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null);
            recarregar();
            avisar('Suplemento salvo.', 'sucesso');
          }}
        />
      ) : null}
      <PainelConfirmacao
        visivel={inativar !== null}
        titulo={`Tirar “${inativar?.nome ?? ''}” da biblioteca?`}
        mensagem="As dietas que já usam este suplemento continuam com o nome, o link e o cupom gravados."
        rotuloConfirmar="Tirar da biblioteca"
        perigo
        aoConfirmar={confirmarInativar}
        aoCancelar={() => setInativar(null)}
      />
    </Cartao>
  );
}

function FolhaSuplemento({ inicial, aoFechar, aoSalvar, aoTirar }: { aoTirar?: () => void; inicial: SuplementoDaBiblioteca | null; aoFechar: () => void; aoSalvar: () => void }) {
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [marca, setMarca] = useState(inicial?.marca ?? '');
  const [categoria, setCategoria] = useState(inicial?.categoria ?? '');
  const [porcao, setPorcao] = useState(inicial?.porcao ?? '');
  const [porcoes, setPorcoes] = useState(inicial?.porcoesPorEmbalagem ?? '');
  const [sabores, setSabores] = useState(saboresParaCampo(inicial?.sabores ?? []));
  const [link, setLink] = useState(inicial?.link ?? '');
  const [cupom, setCupom] = useState(inicial?.cupom ?? '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const campos = errosPorCampo(erro);
  const erroLink = erroDoLink(link);
  const completo = nome.trim() !== '' && !erroLink;

  const salvar = () => {
    if (!completo) return;
    const dados: SuplementoDaBibliotecaRequest = {
      nome: nome.trim(),
      marca: marca.trim() || null,
      categoria: categoria.trim() || null,
      porcao: porcao.trim() || null,
      porcoesPorEmbalagem: porcoes.trim() || null,
      sabores: saboresDoTexto(sabores),
      link: link.trim() || null,
      cupom: cupom.trim() || null,
    };
    setSalvando(true);
    setErro(null);
    (inicial ? alterarSuplemento(inicial.id, dados) : criarSuplemento(dados)).then(aoSalvar, (e: unknown) => {
      setSalvando(false);
      setErro(e);
    });
  };

  return (
    <Folha
      visivel
      titulo={inicial ? 'Editar suplemento' : 'Novo suplemento'}
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Salvar" aoTocar={salvar} carregando={salvando} desabilitado={!completo} />
        </>
      }>
      <Campo rotulo="Nome" valor={nome} aoMudar={setNome} erro={campos.nome} maxLength={120} />
      <Campo rotulo="Marca (opcional)" valor={marca} aoMudar={setMarca} erro={campos.marca} maxLength={80} />
      <Campo rotulo="Categoria (opcional)" valor={categoria} aoMudar={setCategoria} erro={campos.categoria} maxLength={60}
        ajuda="Texto livre: Pré-treino, Creatina, Whey…" />
      <Campo rotulo="Porção (opcional)" valor={porcao} aoMudar={setPorcao} erro={campos.porcao} maxLength={80}
        ajuda="Como está no rótulo, por exemplo “1 dosador (3g)”." />
      <Campo rotulo="Porções por embalagem (opcional)" valor={porcoes} aoMudar={setPorcoes} erro={campos.porcoesPorEmbalagem} maxLength={40} />
      <Campo rotulo="Sabores (opcional)" valor={sabores} aoMudar={setSabores} erro={campos.sabores} ajuda="Separe por vírgula." />
      <Campo rotulo="Link do produto (opcional)" valor={link} aoMudar={setLink} erro={erroLink ?? campos.link}
        maxLength={TAMANHO_MAXIMO_LINK} autoCapitalize="none" autoCorrect={false} keyboardType="url"
        ajuda="Link https. Abre fora do app, sem login." />
      <Campo rotulo="Cupom (opcional)" valor={cupom} aoMudar={setCupom} erro={campos.cupom} maxLength={MAX_CUPOM}
        autoCapitalize="none" autoCorrect={false} ajuda="O aluno vê junto do link, com um botão para copiar." />
      {erro && Object.keys(campos).length === 0 ? <MensagemErro texto={textoDoErro(erro)} /> : null}
      {inicial && aoTirar ? <Botao rotulo="Tirar da biblioteca" tipo="perigoTexto" Icone={Trash2} aoTocar={aoTirar} /> : null}
    </Folha>
  );
}
