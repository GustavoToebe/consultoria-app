import { router, useFocusEffect } from 'expo-router';
import { ClipboardCheck, Ellipsis, Handshake, UserRound } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { CobrancaResponse, Inadimplente, OrdemDosInadimplentes, PaginaInadimplentes } from '../../api/financeiroTipos';
import { lembretesDaCobranca, listarCobrancasDoAluno, listarInadimplentes } from '../../api/rotas';
import { centavosParaTela } from '../../dominio/formatos';
import {
  atrasoDoAlunoParaTela, cobrancasEmAbertoParaTela, diasParaTela, lembreteNaColuna, nomeDoInadimplente, ORDENS_DOS_INADIMPLENTES,
  paginasDosInadimplentes, rotuloDoInadimplente, TEXTO_COBRANCA_MUDOU, TEXTO_SEM_INADIMPLENTES, TEXTO_SEM_MENSAGEM, totaisDosInadimplentes,
  ultimoLembreteParaTela,
} from '../../dominio/inadimplentesPorAluno';
import { botaoDoWhatsApp, MOTIVO_SEM_TELEFONE } from '../../dominio/lembretesDeCobranca';
import { motivoDeFicarDeFora, motivoDeRenegociarDesabilitado } from '../../dominio/renegociar';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador } from '../../ui/CartaoDeIndicador';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { IconeBotao } from '../../ui/IconeBotao';
import { iconeWhatsApp, IconeWhatsApp } from '../../ui/IconeWhatsApp';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinkTexto } from '../../ui/LinkTexto';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { FolhaRenegociar } from './FolhaRenegociar';
import { ModalDaCobranca } from './ModalDaCobranca';

type Acao = 'whatsapp' | 'baixa' | 'renegociar';

/**
 * Quem está com cobrança vencida, um aluno por linha (`GET /financeiro/inadimplentes/por-aluno`, passo 2 de
 * `docs/planos/inadimplencia.md`): total devido, quantas cobranças em aberto, o maior atraso e o último lembrete, com os totais
 * de todas as páginas no topo e a ordem "Mais dias de atraso" | "Maior valor". Autocontido (Visão geral e o atalho
 * "Inadimplentes" da aba Cobranças): busca, pagina e abre as folhas sozinho; `aoMudar` avisa quem está em volta (o painel)
 * depois de uma baixa ou renegociação. As ações agem sobre a cobrança mais antiga do aluno (`cobrancaMaisAntigaId`): "Cobrar
 * pelo WhatsApp" (a mensagem pronta de `GET /cobrancas/{id}/lembretes`, como na folha da cobrança), "Registrar pagamento" e
 * "Renegociar" (com `FINANCEIRO_ALTERAR`; a lista não traz a versão, então buscam a cobrança completa na lista do aluno) e
 * "Abrir ficha" (com `ALUNO_LER`). No PC, tabela com o WhatsApp à vista e o resto em "Mais ações"; no celular, cada aluno é
 * um item que abre as quatro ações numa folha.
 */
export function InadimplentesPorAluno({ meus, aoMudar, inicial }: {
  meus: boolean; aoMudar?: () => void;
  /** A primeira página já buscada por quem abre (aba Cobranças): a lista aparece pronta, sem esqueleto no meio da troca. */
  inicial?: PaginaInadimplentes;
}) {
  const hoje = useHojeEmBrasilia();
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const { width } = useWindowDimensions();
  const { fatorTexto } = useTema();
  const podeAlterar = pode('FINANCEIRO_ALTERAR');
  const veFicha = pode('ALUNO_LER');
  const celular = width < LARGURA_MENU_LATERAL;

  const [ordem, setOrdem] = useState<OrdemDosInadimplentes>('DIAS');
  // A página pertence ao filtro (escopo e ordem): trocar um dos dois volta à primeira sem efeito nem remontagem.
  const filtro = `${meus}|${ordem}`;
  const [paginaDoFiltro, setPaginaDoFiltro] = useState({ filtro, pagina: 0 });
  const pagina = paginaDoFiltro.filtro === filtro ? paginaDoFiltro.pagina : 0;
  const irPara = (p: number) => setPaginaDoFiltro({ filtro, pagina: p });
  const lista = useCarregar(`inadimplentes|${filtro}|${pagina}`, () => listarInadimplentes({ meus, pagina, ordem }));
  const { recarregar } = lista;
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  const dados = lista.dados ?? inicial;
  // Os dados de outro escopo ou ordem ficam na tela, esmaecidos, até a resposta nova: nunca como se fossem deste filtro.
  const desatualizada = lista.dadosDeOutraChave;
  // Uma baixa esvaziou a última página: volta para a que ainda tem alunos (ajuste no render, guardado pela chave).
  if (dados && !desatualizada && dados.itens.length === 0 && dados.total > 0 && pagina > 0) {
    irPara(paginasDosInadimplentes(dados.total) - 1);
  }

  const [aberta, setAberta] = useState<{ cobranca: CobrancaResponse; emBaixa: boolean } | null>(null);
  const [renegociando, setRenegociando] = useState<CobrancaResponse | null>(null);
  const [menu, setMenu] = useState<Inadimplente | null>(null);
  const [buscando, setBuscando] = useState<{ alunoId: string; acao: Acao } | null>(null);
  // Cada toque ganha um número: a resposta de um toque anterior (outro aluno) não abre folha nem aviso por cima do atual.
  const ultimoPedido = useRef(0);

  const depoisDeMudar = () => { recarregar(); aoMudar?.(); };
  const comecar = (i: Inadimplente, acao: Acao) => {
    ultimoPedido.current += 1;
    const pedido = ultimoPedido.current;
    setBuscando({ alunoId: i.alunoId, acao });
    const valendo = () => {
      if (pedido !== ultimoPedido.current) return false;
      setBuscando(null);
      return true;
    };
    const falhou = (e: unknown) => { if (valendo()) avisar(textoDoErro(e), 'perigo'); };
    return { valendo, falhou };
  };

  // Abre fora do app, sem token; nada é registrado como enviado (quem manda a mensagem é a equipe), como na folha da cobrança.
  const cobrarPeloWhatsApp = (i: Inadimplente) => {
    const { valendo, falhou } = comecar(i, 'whatsapp');
    lembretesDaCobranca(i.cobrancaMaisAntigaId).then((l) => {
      if (!valendo()) return;
      const whatsapp = botaoDoWhatsApp(l);
      if (!whatsapp) {
        avisar(TEXTO_SEM_MENSAGEM, 'neutro');
        recarregar();
      } else if (whatsapp.link) {
        Linking.openURL(whatsapp.link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
      } else if (whatsapp.motivo === MOTIVO_SEM_TELEFONE && pode('ALUNO_ALTERAR')) {
        avisar(whatsapp.motivo, 'neutro', { rotulo: 'Adicionar telefone', aoTocar: () => router.push(`/treinador/alunos/${i.alunoId}?editar=1`) });
      } else if (whatsapp.motivo) {
        avisar(whatsapp.motivo, 'neutro');
      }
    }, falhou);
  };

  // A lista de inadimplentes não traz a versão da cobrança: busca a do aluno para abrir (ou renegociar) com ela.
  const abrirCobranca = (i: Inadimplente, acao: 'baixa' | 'renegociar') => {
    const { valendo, falhou } = comecar(i, acao);
    listarCobrancasDoAluno(i.alunoId).then((todas) => {
      if (!valendo()) return;
      const c = todas.find((x) => x.id === i.cobrancaMaisAntigaId);
      if (!c || c.situacao !== 'ABERTA') {
        avisar(TEXTO_COBRANCA_MUDOU, 'neutro');
        depoisDeMudar();
        return;
      }
      if (acao === 'baixa') {
        setAberta({ cobranca: c, emBaixa: true });
        return;
      }
      const motivo = motivoDeFicarDeFora(c) ?? motivoDeRenegociarDesabilitado(c);
      if (motivo) avisar(`A cobrança mais antiga não pode ser renegociada: ${motivo}`, 'neutro');
      else setRenegociando(c);
    }, falhou);
  };

  const abrirFicha = (i: Inadimplente) => router.push(`/treinador/alunos/${i.alunoId}?aba=ficha`);

  const nome = (i: Inadimplente) => nomeDoInadimplente(i);
  const ocupado = (i: Inadimplente, acao?: Acao) => buscando?.alunoId === i.alunoId && (!acao || buscando.acao === acao);
  // Sem `FINANCEIRO_ALTERAR`, o "Mais ações" só teria a ficha, que já é o link do nome: fica só o WhatsApp.
  const comMais = podeAlterar;
  const acoes = Math.round(LARGURA_DO_WHATSAPP * fatorTexto) + (comMais ? espaco(1) + ALVO_TOQUE : 0);
  const larguraMinima = MINIMOS.aluno + MINIMOS.total + MINIMOS.atraso + MINIMOS.lembrete + acoes + VAO_DA_TABELA * 4 + espaco(3);
  const itens = dados?.itens ?? [];
  const paginas = dados ? paginasDosInadimplentes(dados.total) : 1;

  return (
    <Cartao titulo="Alunos com cobrança vencida"
      descricao="Todas as vencidas em aberto, de qualquer data, agrupadas por aluno. As ações valem para a cobrança mais antiga de cada um.">
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={recarregar} /> : null}
      {!dados && !lista.erro ? <Esqueleto texto="Carregando os alunos com cobrança vencida" cartoes={2} /> : null}
      {dados && !lista.erro && dados.total === 0 ? (
        <Texto variante="suave" style={desatualizada ? estilos.esmaecido : null} aria-busy={desatualizada}>{TEXTO_SEM_INADIMPLENTES}</Texto>
      ) : null}
      {dados && !lista.erro && dados.total > 0 ? (
        <View style={[estilos.corpo, desatualizada ? estilos.esmaecido : null]} aria-busy={desatualizada}>
          <GradeDeIndicadores minimo={180}>
            {totaisDosInadimplentes(dados).map((t) => (
              // Neutros: o título já diz que tudo aqui está vencido, e na Visão geral o cartão vermelho "Vencidas" logo acima
              // leva o sinal; outro vermelho com o mesmo número só repetiria o alarme (cor como sinal, uma vez).
              <CartaoDeIndicador key={t.rotulo} rotulo={t.rotulo} valor={t.valor} tamanho="medio" lugar="cartao"
                estado={t.centavos === null ? 'indisponivel' : 'valor'} />
            ))}
          </GradeDeIndicadores>
          <Escolha rotulo="Ordenar por" opcoes={ORDENS_DOS_INADIMPLENTES} valor={ordem} aoMudar={setOrdem} />
          {itens.length > 0 && celular ? (
            <View accessibilityRole="list" accessibilityLabel="Alunos com cobrança vencida" style={estilos.lista}>
              {itens.map((i) => (
                <ItemDeLista key={i.alunoId} titulo={nome(i)} numerico rotulo={`${rotuloDoInadimplente(i, hoje)}. Abrir ações de cobrança`}
                  detalhe={`${centavosParaTela(i.totalCentavos)} · ${atrasoDoAlunoParaTela(i.maiorAtrasoDias)}`}
                  aoTocar={() => setMenu(i)} desabilitado={ocupado(i)}
                  direita={ocupado(i) ? <ActivityIndicator accessibilityLabel="Abrindo…" /> : undefined}>
                  <Texto variante="suave">{`${cobrancasEmAbertoParaTela(i.cobrancasEmAberto)} · ${ultimoLembreteParaTela(i.ultimoLembreteEm, hoje)}`}</Texto>
                </ItemDeLista>
              ))}
            </View>
          ) : null}
          {itens.length > 0 && !celular ? (
            <Tabela rotulo="Alunos com cobrança vencida" linhas={itens} chave={(i) => i.alunoId} vao={VAO_DA_TABELA} larguraMinima={larguraMinima} colunas={[
              { chave: 'aluno', titulo: 'Aluno', principal: true, flex: 2, minimo: MINIMOS.aluno, render: (i) => (
                <View style={estilos.celula}>
                  {veFicha && i.alunoNome ? <LinkTexto href={`/treinador/alunos/${i.alunoId}?aba=ficha`} texto={i.alunoNome} />
                    : <Texto variante="bloco" numberOfLines={2}>{nome(i)}</Texto>}
                  <Texto variante="suave">{cobrancasEmAbertoParaTela(i.cobrancasEmAberto)}</Texto>
                </View>
              ) },
              { chave: 'total', titulo: 'Total devido', alinhar: 'direita', flex: 1, minimo: MINIMOS.total, render: (i) => <Texto numerico>{centavosParaTela(i.totalCentavos)}</Texto> },
              { chave: 'atraso', titulo: 'Maior atraso', flex: 1, minimo: MINIMOS.atraso, render: (i) => <Texto numerico>{diasParaTela(i.maiorAtrasoDias)}</Texto> },
              { chave: 'lembrete', titulo: 'Último lembrete', flex: 1, minimo: MINIMOS.lembrete, render: (i) => <Texto numerico>{lembreteNaColuna(i.ultimoLembreteEm, hoje)}</Texto> },
              { chave: 'acoes', titulo: 'Ações', acao: true, largura: acoes, render: (i) => (
                <LinhaDeAcoes alinhar="fim">
                  <Botao rotulo="Cobrar pelo WhatsApp" tipo="secundario" Icone={iconeWhatsApp(true)} carregando={ocupado(i, 'whatsapp')}
                    rotuloAcessivel={`Cobrar ${nome(i)} pelo WhatsApp: abrir WhatsApp com a mensagem`} aoTocar={() => cobrarPeloWhatsApp(i)} />
                  {comMais && (ocupado(i, 'baixa') || ocupado(i, 'renegociar')) ? (
                    <View style={estilos.alvo} aria-busy><ActivityIndicator accessibilityLabel={`Abrindo a cobrança de ${nome(i)}…`} /></View>
                  ) : comMais ? <IconeBotao Icone={Ellipsis} moldura rotulo={`Mais ações de cobrança de ${nome(i)}`} aoTocar={() => setMenu(i)} /> : null}
                </LinhaDeAcoes>
              ) },
            ]} />
          ) : null}
          {paginas > 1 ? (
            <View style={estilos.paginacao}>
              <Botao rotulo="Anterior" tipo="secundario" desabilitado={pagina === 0} aoTocar={() => irPara(pagina - 1)} />
              <Texto variante="suave">Página {pagina + 1} de {paginas}</Texto>
              <Botao rotulo="Próxima" tipo="secundario" desabilitado={pagina + 1 >= paginas} aoTocar={() => irPara(pagina + 1)} />
            </View>
          ) : null}
        </View>
      ) : null}
      {menu ? (
        // No PC o WhatsApp já está na linha; no celular o item abre as quatro ações aqui.
        <FolhaDeAcoes titulo={nome(menu)} aoFechar={() => setMenu(null)} acoes={[
          celular && { rotulo: 'Cobrar pelo WhatsApp', detalhe: 'Abre a mensagem pronta; quem envia é você.', Icone: IconeWhatsApp, aoTocar: () => cobrarPeloWhatsApp(menu) },
          podeAlterar && { rotulo: 'Registrar pagamento', detalhe: 'Dá a baixa na cobrança mais antiga.', Icone: ClipboardCheck, aoTocar: () => abrirCobranca(menu, 'baixa') },
          podeAlterar && { rotulo: 'Renegociar', detalhe: 'Monta um acordo para a cobrança mais antiga.', Icone: Handshake, aoTocar: () => abrirCobranca(menu, 'renegociar') },
          veFicha && { rotulo: 'Abrir ficha', Icone: UserRound, aoTocar: () => abrirFicha(menu) },
        ]} />
      ) : null}
      {aberta ? (
        <ModalDaCobranca cobrancaId={aberta.cobranca.id} idsDaLista={[aberta.cobranca.id]} aoTrocar={() => undefined} cobrancas={[aberta.cobranca]}
          podeAlterar={podeAlterar} abrirEmBaixa={aberta.emBaixa} aoFechar={() => setAberta(null)} aoMudou={depoisDeMudar} />
      ) : null}
      {renegociando ? <FolhaRenegociar cobrancas={[renegociando]} aoFechar={() => setRenegociando(null)} aoMudar={depoisDeMudar} /> : null}
    </Cartao>
  );
}

/**
 * Tabela (PC): Aluno flex 2 (o nome em até duas linhas e "N cobranças em aberto" embaixo), Total devido, Maior atraso e
 * Último lembrete flex 1, ações na largura de "Cobrar pelo WhatsApp" (cresce com o texto ampliado) mais o ⋯ de 44, 24 px entre
 * colunas. A soma (~850) cabe na coluna de 1280 px com o menu aberto (a tabela antiga pedia 912); abaixo dela a `Tabela` vira
 * cartões, e no celular fica a lista de itens.
 */
const VAO_DA_TABELA = espaco(3);
const MINIMOS = { aluno: 160, total: 110, atraso: 88, lembrete: 104 };
/** "Cobrar pelo WhatsApp" com o ícone, estimada pelo rótulo na fonte de 15 px. */
const LARGURA_DO_WHATSAPP = 222;

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  esmaecido: { opacity: 0.6 },
  lista: { gap: espaco(1) },
  celula: { gap: 2, minWidth: 0 },
  paginacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
});
