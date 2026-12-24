import { BookmarkPlus, Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alterarPreferenciaDoAgente, apagarPreferenciaDoAgente, criarPreferenciaDoAgente, preferenciasDoAgente } from '../../api/rotas';
import type { CategoriaDaPreferencia, PreferenciaDoAgente } from '../../api/tipos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import {
  buscarPreferencias, CATEGORIAS_DA_PREFERENCIA, EXEMPLOS_DE_PREFERENCIA, erroDaPreferencia, podeAlterarPreferencias, PREFERENCIAS_MAXIMAS, PREFERENCIAS_PARA_BUSCAR, TEXTO_MAXIMO_DA_PREFERENCIA,
} from '../../dominio/agente';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { ContadorDeCaracteres } from '../dieta/ContadorDeCaracteres';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { CHAVE_DAS_PREFERENCIAS } from './agente';
import { USO_DAS_PREFERENCIAS_NA_TELA } from './icones';

const ID_DO_CONTADOR = 'contador-da-preferencia';
const EXEMPLO = 'Ex.: 3 séries nos exercícios isolados';
const rotuloDaCategoria = (c: CategoriaDaPreferencia) => CATEGORIAS_DA_PREFERENCIA.find((x) => x.valor === c)?.rotulo ?? c;

/** Criar (sem `id`; a de exemplo já vem escrita) ou editar uma preferência. A mensagem da API (texto com dado de pessoa, repetida) fica no próprio campo. */
function FolhaDaPreferencia({ inicial, aoFechar, aoSalvar }: { inicial: Partial<PreferenciaDoAgente>; aoFechar: () => void; aoSalvar: (p: PreferenciaDoAgente) => void }) {
  const [texto, setTexto] = useState(inicial.texto ?? '');
  const [categoria, setCategoria] = useState<CategoriaDaPreferencia>(inicial.categoria ?? 'TREINO');
  const [salvando, setSalvando] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const alterado = texto.trim() !== (inicial.texto ?? '') || (!!inicial.id && categoria !== inicial.categoria);
  const { fechar, aviso } = useFecharComAviso(true, alterado, aoFechar);

  const noCampo = errosPorCampo(erro);
  const erroDoTexto = noCampo.texto ?? (codigoApi(erro) === 'AGENTE_PREFERENCIA_REPETIDA' ? textoDoErro(erro) : null)
    ?? (tentou || texto.length > TEXTO_MAXIMO_DA_PREFERENCIA ? erroDaPreferencia(texto) : null);

  const salvar = () => {
    if (salvando) return;
    setTentou(true);
    if (erroDaPreferencia(texto)) return;
    if (inicial.id && !alterado) { aoFechar(); return; }
    setSalvando(true);
    setErro(null);
    const corpo = { categoria, texto: texto.trim() };
    (inicial.id ? alterarPreferenciaDoAgente(inicial.id, corpo) : criarPreferenciaDoAgente(corpo))
      .then(aoSalvar, (e: unknown) => { setErro(e); setSalvando(false); });
  };

  return (
    <Folha visivel titulo={inicial.id ? 'Editar preferência' : 'Nova preferência'} aoFechar={salvando ? () => undefined : fechar}
      statusDoRodape={erro && !erroDoTexto && !noCampo.categoria ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : undefined}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" desabilitado={salvando} motivo="Salvando a preferência." aoTocar={fechar} />
        <Botao rotulo="Salvar preferência" carregando={salvando} aoTocar={salvar} />
      </>}>
      <View style={estilos.campo}>
        <Campo rotulo="Preferência" valor={texto} aoMudar={(t) => { setTexto(t); setErro(null); }} linhas={3} placeholder={EXEMPLO} erro={erroDoTexto}
          ajuda="Vale para toda a consultoria. Não escreva nome, contato nem dado de aluno."
          ajudaForaDoCampo={{ id: ID_DO_CONTADOR, texto: `${texto.length} de ${TEXTO_MAXIMO_DA_PREFERENCIA} caracteres` }} />
        <ContadorDeCaracteres usados={texto.length} maximo={TEXTO_MAXIMO_DA_PREFERENCIA} nativeID={ID_DO_CONTADOR} />
      </View>
      <Escolha rotulo="Assunto" opcoes={[...CATEGORIAS_DA_PREFERENCIA]} valor={categoria} aoMudar={setCategoria} chips erro={noCampo.categoria ?? null} />
      {aviso}
    </Folha>
  );
}

/**
 * O que o assistente leva em conta da consultoria: as preferências escritas aqui. Quem vê sem poder alterar
 * (`dominio/agente`) fica só com a lista, sem botões nem exemplos.
 */
export function CartaoPreferenciasDoAgente() {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { pode } = useSessao();
  const altera = podeAlterarPreferencias(pode);
  const carga = useCarregarDaSessao(CHAVE_DAS_PREFERENCIAS, () => preferenciasDoAgente());
  const [busca, setBusca] = useState('');
  const [menu, setMenu] = useState<PreferenciaDoAgente | null>(null);
  const [editar, setEditar] = useState<Partial<PreferenciaDoAgente> | null>(null);
  const [excluir, setExcluir] = useState<PreferenciaDoAgente | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const todas = carga.dados ?? [];
  const comBusca = todas.length > PREFERENCIAS_PARA_BUSCAR;
  const visiveis = comBusca ? buscarPreferencias(todas, busca) : todas;
  const cheia = todas.length >= PREFERENCIAS_MAXIMAS;

  const salvou = (p: PreferenciaDoAgente) => {
    const existe = todas.some((x) => x.id === p.id);
    carga.definir(existe ? todas.map((x) => (x.id === p.id ? p : x)) : [...todas, p]);
    setEditar(null);
    avisar(existe ? 'Preferência salva.' : 'Preferência adicionada.', 'sucesso');
  };

  const confirmarExcluir = async () => {
    if (!excluir) return;
    setExcluindo(true);
    try {
      await apagarPreferenciaDoAgente(excluir.id);
      carga.definir(todas.filter((x) => x.id !== excluir.id));
      avisar('Preferência excluída.', 'sucesso');
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
      carga.recarregar();
    } finally {
      setExcluindo(false);
      setExcluir(null);
    }
  };

  const corpo = () => {
    if (carga.erro && !carga.dados) return <MensagemErro texto={`Não foi possível carregar as preferências. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
    if (!carga.dados) return <Esqueleto texto="Carregando as preferências" cartoes={2} />;
    if (!todas.length) {
      return (
        <>
          <Vazio Icone={BookmarkPlus} nivel={3} titulo="Nenhuma preferência ainda" texto={altera ? 'Comece por um exemplo ou escreva a sua.' : 'Quem cuida da marca da consultoria pode adicionar.'} />
          {altera ? (
            <View role="list" aria-label="Exemplos de preferência" style={estilos.lista}>
              {EXEMPLOS_DE_PREFERENCIA.map((e) => (
                <View key={e.texto} role="listitem"><ItemDeLista titulo={e.texto} detalhe={rotuloDaCategoria(e.categoria)} direita={<Plus size={20} color={cores.textoSuave} aria-hidden />} aoTocar={() => setEditar(e)} /></View>
              ))}
            </View>
          ) : null}
        </>
      );
    }
    if (!visiveis.length) return <Vazio nivel={3} titulo="Nenhuma preferência encontrada" texto="Confira a busca ou apague o texto para ver todas." />;
    return (
      <View role="list" style={estilos.lista}>
        {visiveis.map((p) => (
          <View key={p.id} role="listitem" style={[estilos.linha, { borderColor: cores.divisor }]}>
            <View style={estilos.textos}>
              <Texto>{p.texto}</Texto>
              <Texto variante="pequeno">{rotuloDaCategoria(p.categoria)}</Texto>
            </View>
            {altera ? <IconeBotao Icone={Ellipsis} rotulo={`Mais ações da preferência ${p.texto}`} aoTocar={() => setMenu(p)} /> : null}
          </View>
        ))}
      </View>
    );
  };

  return (
    <Cartao titulo={carga.dados && todas.length ? `Preferências · ${todas.length}` : 'Preferências'} preencher style={estilos.cartao}
      rodape={carga.dados && altera ? (
        <Botao rotulo="Adicionar preferência" tipo="acao" Icone={Plus} desabilitado={cheia} motivo={`O limite é de ${PREFERENCIAS_MAXIMAS} preferências. Exclua uma para adicionar outra.`}
          aoTocar={() => setEditar({})} />
      ) : undefined}>
      <ListaComIcones compacta itens={USO_DAS_PREFERENCIAS_NA_TELA} />
      {comBusca ? <Campo rotulo="Buscar preferência" valor={busca} aoMudar={setBusca} autoCorrect={false} autoComplete="off" returnKeyType="search" /> : null}
      {corpo()}
      {menu ? (
        <FolhaDeAcoes titulo="Preferência" aoFechar={() => setMenu(null)} acoes={[
          { rotulo: 'Editar', Icone: Pencil, aoTocar: () => setEditar(menu) },
          { rotulo: 'Excluir', Icone: Trash2, perigo: true, detalhe: 'O assistente deixa de levar isto em conta.', aoTocar: () => setExcluir(menu) },
        ]} />
      ) : null}
      {editar ? <FolhaDaPreferencia inicial={editar} aoFechar={() => setEditar(null)} aoSalvar={salvou} /> : null}
      <PainelConfirmacao visivel={!!excluir} titulo="Excluir a preferência?" mensagem={excluir ? `“${excluir.texto}”` : undefined} rotuloConfirmar="Excluir preferência" perigo
        carregando={excluindo} aoConfirmar={() => void confirmarExcluir()} aoCancelar={() => setExcluir(null)} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexGrow: 1 },
  campo: { gap: espaco(1) },
  lista: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingLeft: espaco(1.5), paddingRight: espaco(0.5), paddingVertical: espaco(0.5), borderWidth: 1, borderRadius: RAIO_CONTROLE, minHeight: ALVO_TOQUE + espaco(1) },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25), paddingVertical: espaco(0.5) },
});
