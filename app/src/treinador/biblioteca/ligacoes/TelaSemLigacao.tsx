import { Portal, PortalHost } from '@rn-primitives/portal';
import { router, useLocalSearchParams } from 'expo-router';
import { Link2, SearchX } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { desfazerLigacoes, ligacoesFeitas, ligarExercicios } from '../../../api/rotas';
import type { ItemParaDesfazer, NomeLigado } from '../../../api/tipos';
import { plural } from '../../../dominio/formatos';
import {
  chaveDaLigacao, enviarEmLotes, type EscolhaDaLigacao, type FiltroDaLigacao, filtrarLigados, filtrarLinhas, itemParaLigar, type LinhaDaLigacao,
  resumoDaLigacao, type ResumoDaLigacao, separarLinhas,
} from '../../../dominio/ligarExercicios';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, LARGURA_LISTA } from '../../../tema/tokens';
import { Abas } from '../../../ui/Abas';
import { useAviso } from '../../../ui/Aviso';
import { BarraDeLote } from '../../../ui/BarraDeLote';
import { Botao } from '../../../ui/Botao';
import { Cabecalho } from '../../../ui/Cabecalho';
import { esquecerDaSessao } from '../../../ui/cacheDaSessao';
import { Campo } from '../../../ui/Campo';
import { Escolha } from '../../../ui/Escolha';
import { Esqueleto } from '../../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { Tela } from '../../../ui/Tela';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { CHAVE_DOS_EXERCICIOS, esquecerTreinos } from '../../plano/cacheDosPlanos';
import { FolhaBiblioteca } from '../../treino/FolhaBiblioteca';
import { CartaoDosNomes } from './CartaoDosNomes';
import { FolhaConfirmarLigacao, type NomeMarcado } from './FolhaConfirmarLigacao';
import { lembrarLigados } from './lembrarLigados';
import { chaveDoLigado, NomesLigados } from './NomesLigados';
import { usePendentesDeLigacao } from './usePendentesDeLigacao';

const BIBLIOTECA = '/treinador/biblioteca?aba=exercicios';
const HOST_DA_BARRA = 'barra-de-ligar-exercicios';
type Aba = 'pendentes' | 'ligados';

/**
 * "Exercícios sem ligação" (item 52, `docs/planos/ligar-exercicio-digitado.md`): o treinador confere a sugestão de cada nome
 * digitado no treino e liga à biblioteca. Nada vem marcado e nada é ligado sozinho. A aba fica no endereço (`?aba=ligados`).
 */
export function TelaSemLigacao() {
  const { pode } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { aba: abaPedida } = useLocalSearchParams<{ aba?: string }>();
  const aba: Aba = abaPedida === 'ligados' ? 'ligados' : 'pendentes';
  const setAba = (valor: Aba) => router.setParams({ aba: valor === 'ligados' ? valor : undefined });

  const { pendentes, biblioteca, catalogo, linhas } = usePendentesDeLigacao();
  const feitas = useCarregar('ligacoes-feitas', ligacoesFeitas);
  const ligados = feitas.dados?.ligados;
  const trocaLivre = pendentes.dados?.trocaLivreLigada ?? true;

  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroDaLigacao>('TODOS');
  const [manuais, setManuais] = useState<ReadonlyMap<string, EscolhaDaLigacao>>(new Map());
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [escolhendo, setEscolhendo] = useState<LinhaDaLigacao | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroDoEnvio, setErroDoEnvio] = useState<unknown>(null);
  const [resultado, setResultado] = useState<ResumoDaLigacao | null>(null);
  const [desfazendo, setDesfazendo] = useState<string | null>(null);

  // Quem saiu pelo voltar do navegador durante o envio não tem o endereço da outra tela mexido.
  const naTela = useRef(true);
  useEffect(() => { naTela.current = true; return () => { naTela.current = false; }; }, []);

  const escolhaDe = (l: LinhaDaLigacao) => manuais.get(l.chave) ?? l.sugestao;
  // A marca de um nome que saiu da lista (ligado por outra pessoa) deixa de contar sozinha.
  const aLigar = (linhas ?? []).flatMap((l): NomeMarcado[] => {
    const escolha = escolhaDe(l);
    return escolha && marcados.has(l.chave) ? [{ ...l, escolha }] : [];
  });
  const marcar = (chaves: readonly string[], ligar: boolean) => setMarcados((antes) => {
    const novo = new Set(antes);
    for (const c of chaves) { if (ligar) novo.add(c); else novo.delete(c); }
    return novo;
  });
  /** Ligou ou desfez: as listas daqui e os treinos guardados mudaram (desfazer também sobe a versão do plano). */
  const recarregar = () => { esquecerTreinos(); pendentes.recarregar(); feitas.recarregar(); };

  const confirmar = async (lembrar: boolean) => {
    setEnviando(true);
    setErroDoEnvio(null);
    const { feitos, erro } = await enviarEmLotes(aLigar.map((m) => itemParaLigar(m, m.escolha)), (lote) => ligarExercicios(lote).then((r) => r.resultados));
    setEnviando(false);
    if (erro && !feitos.length) { setErroDoEnvio(erro); return; }
    const resumo = resumoDaLigacao(feitos, aLigar.length);
    const respondidos = new Set(feitos.map(chaveDaLigacao));
    setConfirmando(false);
    setResultado(resumo);
    setMarcados((antes) => new Set([...antes].filter((c) => !respondidos.has(c))));
    setManuais((antes) => new Map([...antes].filter(([c]) => !respondidos.has(c))));
    // O catálogo criou exercícios, e "saiu da biblioteca" quer dizer que a lista daqui está velha.
    esquecerDaSessao(CHAVE_DOS_EXERCICIOS);
    biblioteca.recarregar();
    recarregar();
    if (!resumo.ligados.length) return;
    if (naTela.current) setAba('ligados');
    if (!lembrar) return;
    const jaSabidos = new Set(aLigar.filter((m) => m.escolha.origem === 'dicionario').map((m) => m.chave));
    const fora = await lembrarLigados(resumo.ligados.filter((l) => !jaSabidos.has(chaveDaLigacao(l))));
    if (fora) avisar(`${plural(fora, 'nome não entrou', 'nomes não entraram')} no Dicionário; a ligação vale normalmente.`, 'atencao');
  };

  const desfazer = async (itens: ItemParaDesfazer[], marca: string) => {
    setDesfazendo(marca);
    const { erro } = await enviarEmLotes(itens, (lote) => desfazerLigacoes(lote).then((r) => r.resultados));
    setDesfazendo(null);
    recarregar();
    if (erro) { avisar(textoDoErro(erro), 'perigo'); return; }
    setResultado(null);
    avisar(itens.length === 1 ? 'Ligação desfeita.' : `${itens.length} ligações desfeitas.`, 'sucesso');
  };
  const desfazerUm = (l: NomeLigado) => void desfazer([{ nome: l.nome, cardio: l.cardio, exercicioId: l.exercicioId }], chaveDoLigado(l));
  const desfazerTudo = () => void desfazer((resultado?.ligados ?? []).flatMap((l) => (l.exercicioId ? [{ nome: l.nome, cardio: l.cardio, exercicioId: l.exercicioId }] : [])), 'todos');

  const visiveis = filtrarLinhas(linhas ?? [], busca, filtro);
  const grupos = separarLinhas(visiveis);
  const doCartao = { escolhaDe, marcados, aoMarcar: marcar, aoEscolher: setEscolhendo };
  const comSugestao = linhas?.filter((l) => l.sugestao).length ?? 0;
  const campoDeBusca = <Campo rotulo="Buscar" rotuloAcessivel="Buscar exercício" placeholder="Nome no treino ou na biblioteca" valor={busca} aoMudar={setBusca} autoCorrect={false} />;
  const nadaNaBusca = (
    <Vazio Icone={SearchX} titulo="Nenhum exercício encontrado" texto="Tente outro nome ou limpe os filtros."
      acao={{ rotulo: 'Limpar filtros', tipo: 'secundario', aoTocar: () => { setBusca(''); setFiltro('TODOS'); } }} />
  );
  const erroDaLista = pendentes.erro ?? (linhas ? null : biblioteca.erro);

  return (
    <View style={estilos.raiz}>
      <Tela bordas={['top']} largura={LARGURA_LISTA}>
        <Cabecalho titulo="Exercícios sem ligação" voltar={BIBLIOTECA}
          trilha={[{ rotulo: 'Biblioteca', href: BIBLIOTECA }, { rotulo: 'Exercícios sem ligação' }]}
          descricao="Os nomes digitados no treino que ainda não são um exercício da biblioteca. Ligar não muda o treino nem publica nada." />
        <Abas abas={[
          { valor: 'pendentes', rotulo: 'Sem ligação', contagem: pendentes.dados?.nomes.length },
          { valor: 'ligados', rotulo: 'Ligados', contagem: ligados?.length },
        ]} ativa={aba} aoMudar={setAba} vao={espaco(3)}>
          {resultado ? (
            <View aria-live="polite" accessibilityLiveRegion="polite">
              <Alerta tom={resultado.falhas.length ? 'atencao' : 'sucesso'} titulo={resultado.titulo}>
                {resultado.falhas.map((f) => <Texto key={f} cor={cores.texto}>{f}</Texto>)}
                {resultado.ligados.length ? (
                  <Botao rotulo="Desfazer" rotuloAcessivel={resultado.ligados.length === 1 ? 'Desfazer esta ligação' : `Desfazer estas ${resultado.ligados.length} ligações`} tipo="secundario"
                    carregando={desfazendo === 'todos'} desabilitado={desfazendo !== null} aoTocar={desfazerTudo} style={estilos.noInicio} />
                ) : null}
              </Alerta>
            </View>
          ) : null}
          {aba === 'pendentes' ? (
            <>
              {erroDaLista ? <MensagemErro texto={textoDoErro(erroDaLista)} erro={erroDaLista} tentarDeNovo={pendentes.erro ? pendentes.recarregar : biblioteca.recarregar} /> : null}
              {!linhas && !erroDaLista ? <Esqueleto /> : null}
              {linhas && !linhas.length && !erroDaLista ? (
                <Vazio Icone={Link2} titulo="Nenhum exercício sem ligação"
                  texto="Todos os treinos em uso estão ligados à biblioteca. Se entrar algum exercício novo sem ligação, ele aparece aqui."
                  acao={{ rotulo: 'Voltar à biblioteca', tipo: 'secundario', aoTocar: () => router.navigate(BIBLIOTECA) }} />
              ) : null}
              {linhas?.length ? (
                <>
                  <Texto variante="suave">
                    {`Neles ${trocaLivre ? 'o aluno não vê “Trocar exercício”, e ' : ''}não há recorde nem gráfico. Confira e confirme: nada é ligado sozinho.`}
                  </Texto>
                  {trocaLivre ? null : (
                    <Alerta tom="atencao" titulo="A troca livre está desligada"
                      texto="Ligar já vale para a carga anterior, o gráfico e os recordes. Para o aluno poder trocar por qualquer exercício, ligue a opção em Metodologias.">
                      {pode('MODELO_LER') ? (
                        <Botao rotulo="Abrir Metodologias" tipo="secundario" style={estilos.noInicio}
                          aoTocar={() => router.push('/treinador/planejamento?aba=treino&tipo=metodologia')} />
                      ) : null}
                    </Alerta>
                  )}
                  {catalogo.erro ? <MensagemErro texto="O catálogo padrão não carregou: as sugestões são só da sua biblioteca." erro={catalogo.erro} tentarDeNovo={catalogo.recarregar} /> : null}
                  {campoDeBusca}
                  <Escolha<FiltroDaLigacao> chips descricao="Filtrar por sugestão" valor={filtro} aoMudar={setFiltro} opcoes={[
                    { valor: 'TODOS', rotulo: 'Todos', contagem: linhas.length },
                    { valor: 'COM', rotulo: 'Com sugestão', contagem: comSugestao },
                    { valor: 'SEM', rotulo: 'Sem sugestão', contagem: linhas.length - comSugestao },
                  ]} />
                  {visiveis.length ? null : nadaNaBusca}
                  <CartaoDosNomes {...doCartao} titulo="Com sugestão" descricao="Pelo Dicionário da consultoria ou pelo nome parecido." linhas={grupos.comSugestao} />
                  <CartaoDosNomes {...doCartao} titulo="Sem sugestão" descricao="Escolha na biblioteca ou crie o exercício lá." linhas={grupos.semSugestao} />
                  <CartaoDosNomes {...doCartao} titulo="Só em modelos" descricao="Nenhum aluno treina com estes nomes. Ligar arruma o modelo para os próximos treinos." linhas={grupos.soEmModelos} />
                </>
              ) : null}
            </>
          ) : (
            <>
              {feitas.erro ? <MensagemErro texto={textoDoErro(feitas.erro)} erro={feitas.erro} tentarDeNovo={feitas.recarregar} /> : null}
              {!ligados && feitas.carregando ? <Esqueleto /> : null}
              {ligados && !ligados.length ? (
                <Vazio Icone={Link2} titulo="Nada ligado ainda" texto="O que você ligar na aba Sem ligação aparece aqui, com o desfazer." />
              ) : null}
              {ligados?.length ? (
                <>
                  {campoDeBusca}
                  {filtrarLigados(ligados, busca).length ? (
                    <NomesLigados ligados={filtrarLigados(ligados, busca)} desfazendo={desfazendo} ocupado={desfazendo !== null} aoDesfazer={desfazerUm} />
                  ) : nadaNaBusca}
                </>
              ) : null}
            </>
          )}
        </Abas>
      </Tela>
      <PortalHost name={HOST_DA_BARRA} />
      {aba === 'pendentes' && aLigar.length ? (
        <Portal name="ligar-exercicios" hostName={HOST_DA_BARRA}>
          <BarraDeLote texto={plural(aLigar.length, 'exercício marcado', 'exercícios marcados')}>
            <Botao rotulo="Limpar seleção" tipo="secundario" aoTocar={() => setMarcados(new Set())} />
            <Botao rotulo={`Ligar ${plural(aLigar.length, 'exercício', 'exercícios')}`} aoTocar={() => { setErroDoEnvio(null); setConfirmando(true); }} />
          </BarraDeLote>
        </Portal>
      ) : null}
      {confirmando && aLigar.length ? (
        <FolhaConfirmarLigacao marcados={aLigar} ligados={ligados ?? []} trocaLivre={trocaLivre} podeEnsinar={pode('ALUNO_ALTERAR')}
          enviando={enviando} erro={erroDoEnvio} aoConfirmar={(lembrar) => void confirmar(lembrar)} aoFechar={() => setConfirmando(false)} />
      ) : null}
      {escolhendo ? (
        <FolhaBiblioteca visivel soDaBiblioteca cardio={escolhendo.cardio} soForca={!escolhendo.cardio} buscaInicial={escolhendo.nome} aoFechar={() => setEscolhendo(null)}
          aoEscolher={([ex]) => {
            if (ex && 'id' in ex) {
              const { chave } = escolhendo;
              setManuais((antes) => new Map(antes).set(chave, { origem: 'manual', id: ex.id, nome: ex.nome, nota: 1 }));
              marcar([chave], true);
            }
            setEscolhendo(null);
          }} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  noInicio: { alignSelf: 'flex-start' },
});
