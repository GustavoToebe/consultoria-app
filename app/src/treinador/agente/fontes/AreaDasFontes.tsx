import { router, useLocalSearchParams } from 'expo-router';
import { BookOpen, Ban, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../../../api/cliente';
import { detalheDaFonte, excluirFonte } from '../../../api/rotas';
import type { FonteDoAgente } from '../../../api/tipos';
import { podeAlterarPreferencias } from '../../../dominio/agente';
import { buscarFontes, FONTES_MAXIMAS, FONTES_PARA_BUSCAR, usoDoEspaco } from '../../../dominio/fontesDoAgente';
import { useSessao } from '../../../sessao/SessaoProvider';
import { espaco, LARGURA_FORMULARIO } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { Cartao } from '../../../ui/Cartao';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { Grade } from '../../../ui/Grade';
import { depoisDeFecharAsFolhas } from '../../../ui/historicoDasFolhas';
import { comIcones } from '../../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../../ui/PainelConfirmacao';
import { Texto } from '../../../ui/Texto';
import { useAreaDaTela } from '../../../ui/useAreaDaTela';
import { useCarregar } from '../../../ui/useCarregar';
import { FolhaDeAcoes } from '../../FolhaDeAcoes';
import { focarNaConversa, useAgente } from '../agente';
import { CartaoDaFonte } from './CartaoDaFonte';
import { FolhaDaFonte, PainelDaFonte, type DadosDoDetalhe } from './DetalheDaFonte';
import { FolhaAdicionarFontes } from './FolhaAdicionarFontes';
import { FolhaDoTrecho, FolhaRenomear } from './FolhasDaFonte';
import { useFontes } from './useFontes';

/** Largura útil da lista e do detalhe lado a lado (em 1280, com o menu de Configurações, sobram ~700). */
const LARGURA_LADO_A_LADO = LARGURA_FORMULARIO;
const O_QUE_ACONTECE = comIcones(['CPF, contato e nome de aluno são tirados antes de guardar', 'O que fala de hormônio ou ergogênico não é usado'], [EyeOff, Ban]);

type Aberto = 'adicionar' | 'menu' | 'renomear' | 'excluir' | null;

/**
 * Configurações › Assistente de IA › Fontes (A1 de `docs/planos/over-do-treinador-24-12.md`): os materiais da consultoria que o
 * Over leu. PC: a lista e o detalhe lado a lado, sempre com uma fonte aberta; sem espaço, cartões e o detalhe numa folha.
 */
export function AreaDasFontes() {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const agente = useAgente();
  const altera = podeAlterarPreferencias(pode);
  const lado = useAreaDaTela().largura >= LARGURA_LADO_A_LADO;
  const { carga, desligou, mudar, por, acrescentar, tirar } = useFontes();
  const [busca, setBusca] = useState('');
  // `?fonte=`: a fonte que uma citação do chat manda abrir. Escolher ou fechar aqui a tira do endereço, para a mesma citação valer de novo.
  const { fonte: pedida } = useLocalSearchParams<{ fonte?: string }>();
  const [doEndereco, setDoEndereco] = useState(pedida);
  const [escolhida, setEscolhida] = useState<string | null>(pedida ?? null);
  if (pedida !== doEndereco) {
    setDoEndereco(pedida);
    if (pedida) setEscolhida(pedida);
  }
  const escolher = (id: string | null) => {
    setEscolhida(id);
    if (pedida) depoisDeFecharAsFolhas(() => router.setParams({ fonte: undefined }));
  };
  const [aberto, setAberto] = useState<Aberto>(null);
  const [trechoId, setTrechoId] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const todas = carga.dados ?? [];
  const comBusca = todas.length > FONTES_PARA_BUSCAR;
  const visiveis = comBusca ? buscarFontes(todas, busca) : todas;
  const fonte = todas.find((f) => f.id === escolhida) ?? (lado ? visiveis[0] : undefined);
  // Só depois de pronta: quando a leitura termina, o texto chega sozinho.
  const detalhe = useCarregar(fonte?.situacao === 'PRONTA' ? fonte.id : null, (id) => detalheDaFonte(id).catch((e: unknown) => {
    // 404: alguém a excluiu; a lista relida já vem sem ela.
    if (!desligou(e) && e instanceof ErroApi && e.status === 404) carga.recarregar();
    throw e;
  }));
  const doDetalhe = detalhe.dados?.fonte.id === fonte?.id ? detalhe.dados : undefined;
  const trecho = doDetalhe?.trechos.find((t) => t.id === trechoId);

  /** Relê a fonte aberta inteira (trechos, conferência e versões) sem piscar o que está na tela. */
  const reler = async (id: string) => {
    try {
      const d = await detalheDaFonte(id);
      detalhe.definir(d, id);
      por(id, d.fonte);
    } catch (e) {
      if (!desligou(e)) carga.recarregar();
    }
  };
  const perguntar = (pergunta: string) => {
    if (!agente) return;
    if (!lado) escolher(null);
    // No celular a conversa também é uma folha: ela só abre depois que a do detalhe sai.
    depoisDeFecharAsFolhas(() => {
      if (agente.guia) agente.fechar();
      agente.escrever(pergunta);
      agente.abrir();
      focarNaConversa();
    });
  };
  const confirmarExcluir = async (f: FonteDoAgente) => {
    setExcluindo(true);
    try {
      await excluirFonte(f.id);
      setEscolhida(null);
      tirar(f.id);
      avisar('Fonte excluída.', 'sucesso');
    } catch (e) {
      if (!desligou(e)) {
        avisar(`Não deu para excluir. ${textoDoErro(e)}`, 'perigo');
        carga.recarregar();
      }
    } finally {
      setExcluindo(false);
      setAberto(null);
    }
  };

  const adicionar = (
    <Botao rotulo="Adicionar" rotuloAcessivel="Adicionar fontes" tipo="acao" Icone={Plus} cheio={!lado} desabilitado={todas.length >= FONTES_MAXIMAS}
      motivo={`O limite é de ${FONTES_MAXIMAS} fontes. Exclua uma para adicionar outra.`} aoTocar={() => setAberto('adicionar')} />
  );
  // Um lugar só, fora dos caminhos abaixo: a primeira fonte tira a tela do vazio no meio do envio, e a folha não pode recomeçar.
  const comFolha = (conteudo: ReactNode) => <>{conteudo}{aberto === 'adicionar' ? (
    <FolhaAdicionarFontes quantas={todas.length} aoFechar={() => setAberto(null)} aoAdicionar={acrescentar} desligou={desligou}
      aoTerminar={(n) => { setAberto(null); setEscolhida(null); setBusca(''); avisar(n === 1 ? 'Fonte adicionada.' : `${n} fontes adicionadas.`, 'sucesso'); }} />
  ) : null}</>;

  if (carga.erro && !carga.dados) return comFolha(<MensagemErro texto={`Não foi possível carregar as fontes. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />);
  if (!carga.dados) return comFolha(<Esqueleto texto="Carregando as fontes" cartoes={3} />);
  if (!todas.length) {
    return comFolha(
      <Cartao titulo="Fontes">
        <Vazio Icone={BookOpen} nivel={3} titulo="Nenhuma fonte ainda" texto={altera ? 'Envie seus materiais para o Over ler: método, apostila, planilha ou anotações.' : 'Quem cuida da marca da consultoria pode adicionar.'}
          itens={altera ? O_QUE_ACONTECE : undefined} acao={altera ? { rotulo: 'Adicionar fontes', tipo: 'acao', Icone: Plus, aoTocar: () => setAberto('adicionar') } : undefined} />
      </Cartao>,
    );
  }

  const dados: DadosDoDetalhe | null = fonte ? {
    fonte, detalhe: doDetalhe ?? null, erro: detalhe.erro, aoTentarDeNovo: detalhe.recarregar, aoPerguntar: perguntar,
    acoes: altera ? { aoMudar: (m) => mudar(fonte.id, m), aoCorrigir: (t) => setTrechoId(t.id), aoAbrirMenu: () => setAberto('menu') } : null,
  } : null;
  // Por cima do detalhe: na folha do celular elas moram dentro dela, para o voltar fechar uma de cada vez.
  const doItem = fonte ? (
    <>
      {aberto === 'menu' ? (
        <FolhaDeAcoes titulo={fonte.nome} aoFechar={() => setAberto(null)} acoes={[
          { rotulo: 'Renomear', Icone: Pencil, aoTocar: () => setAberto('renomear') },
          { rotulo: 'Excluir', Icone: Trash2, perigo: true, detalhe: 'O texto lido é apagado.', aoTocar: () => setAberto('excluir') },
        ]} />
      ) : null}
      {aberto === 'renomear' ? (
        <FolhaRenomear fonte={fonte} desligou={desligou} aoFechar={() => setAberto(null)} aoConflito={() => void reler(fonte.id)}
          aoSalvar={(f) => { por(f.id, f); setAberto(null); avisar('Nome salvo.', 'sucesso'); }} />
      ) : null}
      {trecho ? (
        <FolhaDoTrecho key={trecho.id} fonte={fonte} trecho={trecho} desligou={desligou} aoFechar={() => setTrechoId(null)} aoConflito={() => void reler(fonte.id)}
          aoSalvar={async (t) => {
            if (doDetalhe) detalhe.definir({ ...doDetalhe, trechos: doDetalhe.trechos.map((x) => (x.id === t.id ? t : x)) }, fonte.id);
            // Corrigir o trecho sobe a versão da fonte e muda a conferência: a folha só fecha com tudo relido, para o próximo toque não cair em conflito.
            await reler(fonte.id);
            setTrechoId(null);
            avisar('Trecho salvo.', 'sucesso');
          }} />
      ) : null}
      <PainelConfirmacao visivel={aberto === 'excluir'} titulo="Excluir a fonte?" mensagem={`“${fonte.nome}” e o texto lido são apagados. Não dá para desfazer.`} rotuloConfirmar="Excluir fonte" perigo
        carregando={excluindo} aoConfirmar={() => void confirmarExcluir(fonte)} aoCancelar={() => setAberto(null)} />
    </>
  ) : null;

  const lista = (
    <>
      {comBusca ? <Campo rotulo="Buscar fonte" valor={busca} aoMudar={setBusca} autoCorrect={false} autoComplete="off" returnKeyType="search" /> : null}
      {visiveis.length ? (
        <View role="list" aria-label="Fontes">
          <Grade>
            {visiveis.map((f) => (
              <CartaoDaFonte key={f.id} fonte={f} escolhida={lado && f.id === fonte?.id} aoAbrir={() => escolher(f.id)} aoLigar={altera ? (ligada) => mudar(f.id, { ligada }) : undefined} />
            ))}
          </Grade>
        </View>
      ) : <Vazio nivel={3} titulo="Nenhuma fonte encontrada" texto="Confira a busca ou apague o texto para ver todas." />}
    </>
  );

  if (!lado) {
    return comFolha(
      <View style={estilos.pilha}>
        {altera ? adicionar : null}
        <Texto variante="pequeno" numerico>{usoDoEspaco(todas)}</Texto>
        {lista}
        {dados ? <FolhaDaFonte {...dados} aoFechar={() => escolher(null)}>{doItem}</FolhaDaFonte> : null}
      </View>,
    );
  }
  return comFolha(
    <View style={estilos.lado}>
      <Cartao titulo="Fontes" descricao={usoDoEspaco(todas)} acoes={altera ? adicionar : undefined} preencher style={estilos.colunaDaLista}>{lista}</Cartao>
      {dados ? <PainelDaFonte {...dados} /> : null}
      {doItem}
    </View>,
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  lado: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  colunaDaLista: { flexGrow: 2, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
