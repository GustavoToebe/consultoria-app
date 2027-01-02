import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { listarExercicios, orientacoesDeCuidado, salvarOrientacao } from '../../api/rotas';
import type { AlvoDaOrientacao, OrientacaoDeCuidado } from '../../api/tipos';
import { LIMITE_DA_ORIENTACAO, NIVEIS } from '../../dominio/cuidados';
import {
  alvosDaOrientacao, corpoDaOrientacao, formDaOrientacao, LIMITE_DA_LISTA_DA_ORIENTACAO, MARCAS, MAXIMO_DE_EXERCICIOS_LIGADOS, resumoDaOrientacao,
  type FormDaOrientacao,
} from '../../dominio/orientacoesDeCuidado';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CHAVE_DOS_EXERCICIOS } from '../plano/cacheDosPlanos';
import { FolhaBiblioteca } from '../treino/FolhaBiblioteca';

const ABAS: { valor: AlvoDaOrientacao; rotulo: string }[] = [
  { valor: 'ALERGENO', rotulo: 'Alergias e intolerâncias' },
  { valor: 'REGIAO', rotulo: 'Regiões do corpo' },
  { valor: 'CONDICAO', rotulo: 'Condições' },
];

type Aberta = { alvoCodigo: string; rotulo: string; versao: number | null; form: FormDaOrientacao };

/**
 * Orientações de cuidado da consultoria (A4): valem para todos os alunos; o nível e a orientação do cuidado do aluno vencem.
 * Começam vazias e o app não sugere texto.
 */
export function TelaOrientacoes() {
  const { pode, offline } = useSessao();
  const altera = pode('MODELO_ALTERAR');
  const { avisar } = useAviso();
  const { dados, erro, recarregar, definir } = useCarregar('orientacoes-de-cuidado', () => orientacoesDeCuidado());
  const [aba, setAba] = useState<AlvoDaOrientacao>('ALERGENO');
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);

  const gravada = (codigo: string): OrientacaoDeCuidado | undefined => dados?.find((o) => o.alvoTipo === aba && o.alvoCodigo === codigo);
  const abrir = (codigo: string, rotulo: string) => {
    const o = gravada(codigo);
    setFalha(null);
    setAberta({ alvoCodigo: codigo, rotulo, versao: o?.versao ?? null, form: formDaOrientacao(o) });
  };
  const mudar = (parte: Partial<FormDaOrientacao>) => setAberta((a) => (a ? { ...a, form: { ...a.form, ...parte } } : a));
  const salvar = () => {
    if (!aberta) return;
    setEnviando(true);
    setFalha(null);
    salvarOrientacao(corpoDaOrientacao(aba, aberta.alvoCodigo, aberta.form, aberta.versao)).then(
      (lista) => { setEnviando(false); setAberta(null); definir(lista); avisar('Orientação salva.', 'sucesso'); },
      (e: unknown) => { setEnviando(false); setFalha(e); },
    );
  };
  // Outra pessoa salvou antes: o digitado fica na tela até a pessoa pedir a versão atual.
  const conflito = falha instanceof ErroApi && falha.codigo === 'CONFLITO_EDICAO';

  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      <Cabecalho titulo="Orientações de cuidado" voltar="/treinador/planejamento"
        descricao="O que a sua consultoria orienta para cada alergia, região ou condição. Vale para todos os alunos; o que estiver no cuidado do aluno vence." />
      <Abas abas={ABAS} ativa={aba} aoMudar={setAba} />
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && !erro ? <Esqueleto texto="Carregando as orientações" cartoes={2} /> : null}
      {dados ? (
        <Grade ultimaLinha="esticar">
          {alvosDaOrientacao(aba).map((alvo) => {
            const resumo = resumoDaOrientacao(gravada(alvo.codigo));
            return (
              <Cartao key={alvo.codigo}>
                <View testID={`orientacao-${alvo.codigo}`} style={estilos.linha}>
                  <View style={estilos.texto}>
                    <Texto variante="subtitulo">{alvo.rotulo}</Texto>
                    <Texto variante="suave">{resumo ?? 'Sem orientação'}</Texto>
                  </View>
                  {altera || resumo ? (
                    <Botao rotulo={altera ? (resumo ? 'Editar' : 'Escrever') : 'Ver'} rotuloAcessivel={`${altera ? (resumo ? 'Editar' : 'Escrever') : 'Ver'} orientação: ${alvo.rotulo}`}
                      tipo="secundario" tamanho="pequeno" aoTocar={() => abrir(alvo.codigo, alvo.rotulo)} />
                  ) : null}
                </View>
              </Cartao>
            );
          })}
        </Grade>
      ) : null}
      {aberta ? (
        <Folha visivel titulo={aberta.rotulo} aoFechar={() => setAberta(null)}
          statusDoRodape={falha ? <MensagemErro texto={textoDoErro(falha)} /> : undefined}
          rodape={altera ? (
            <View style={estilos.acoes}>
              {conflito ? <Botao rotulo="Descartar e recarregar" aoTocar={() => { setAberta(null); recarregar(); }} /> : (
                <Botao rotulo="Salvar" aoTocar={salvar} carregando={enviando} desabilitado={offline} motivo={offline ? 'Precisa de conexão' : undefined} />
              )}
            </View>
          ) : undefined}>
          {altera ? (
            <View style={estilos.campos}>
              <Campo rotulo="Orientação" valor={aberta.form.texto} aoMudar={(texto) => mudar({ texto })} maxLength={LIMITE_DA_ORIENTACAO} linhas={4} />
              <Escolha rotulo="Nível padrão" chips limpavel valor={aberta.form.nivelPadrao} opcoes={NIVEIS.map((n) => ({ ...n }))}
                aoMudar={(nivelPadrao) => mudar({ nivelPadrao })} />
              <Campo rotulo="Evitar" valor={aberta.form.evitar} aoMudar={(evitar) => mudar({ evitar })} maxLength={LIMITE_DA_LISTA_DA_ORIENTACAO} linhas={2} />
              <Campo rotulo="Preferir" valor={aberta.form.preferir} aoMudar={(preferir) => mudar({ preferir })} maxLength={LIMITE_DA_LISTA_DA_ORIENTACAO} linhas={2} />
              {aba !== 'ALERGENO' && pode('BIBLIOTECA_LER') ? (
                <>
                  <ExerciciosLigados titulo="Exercícios a evitar" ids={aberta.form.evitarExercicios} aoMudar={(evitarExercicios) => mudar({ evitarExercicios })} />
                  <ExerciciosLigados titulo="Exercícios a preferir" ids={aberta.form.preferirExercicios} aoMudar={(preferirExercicios) => mudar({ preferirExercicios })} />
                </>
              ) : null}
              {aba !== 'ALERGENO' ? (
                <View>
                  <Texto variante="rotulo">Avisar nos exercícios com estas marcas</Texto>
                  {MARCAS.map((m) => (
                    <CaixaSelecao key={m.valor} semMoldura rotulo={m.rotulo} marcado={aberta.form.evitarMarcas.includes(m.valor)}
                      aoMudar={(marcado) => mudar({
                        evitarMarcas: marcado ? [...aberta.form.evitarMarcas, m.valor] : aberta.form.evitarMarcas.filter((x) => x !== m.valor),
                      })} />
                  ))}
                </View>
              ) : null}
              <Texto variante="suave">Deixar tudo em branco apaga a orientação.</Texto>
            </View>
          ) : (
            <View style={estilos.campos}>
              {[['Orientação', aberta.form.texto], ['Evitar', aberta.form.evitar], ['Preferir', aberta.form.preferir]].map(([rotulo, texto]) => (texto ? (
                <View key={rotulo}>
                  <Texto variante="rotulo">{rotulo}</Texto>
                  <Texto>{texto}</Texto>
                </View>
              ) : null))}
              <Texto variante="suave">{resumoDaOrientacao(gravada(aberta.alvoCodigo))}</Texto>
            </View>
          )}
        </Folha>
      ) : null}
    </Tela>
  );
}

/** Exercícios da biblioteca ligados à orientação: "evitar" avisa no treino como a região; "preferir" aparece no alto dele. */
function ExerciciosLigados({ titulo, ids, aoMudar }: { titulo: string; ids: string[]; aoMudar: (ids: string[]) => void }) {
  const [escolhendo, setEscolhendo] = useState(false);
  const { dados } = useCarregarDaSessao(ids.length ? CHAVE_DOS_EXERCICIOS : null, () => listarExercicios());
  const cheio = ids.length >= MAXIMO_DE_EXERCICIOS_LIGADOS;
  return (
    <View style={estilos.ligados}>
      <Texto variante="rotulo">{titulo}</Texto>
      {ids.map((id) => {
        const nome = dados?.find((e) => e.id === id)?.nome ?? 'Exercício';
        return (
          <View key={id} style={estilos.linha}>
            <Texto style={estilos.texto}>{nome}</Texto>
            <IconeBotao compacto Icone={X} rotulo={`Remover de ${titulo.toLowerCase()}: ${nome}`} aoTocar={() => aoMudar(ids.filter((x) => x !== id))} />
          </View>
        );
      })}
      <View style={estilos.linha}>
        <Botao rotulo="Escolher" rotuloAcessivel={`Escolher ${titulo.toLowerCase()}`} tipo="secundario" tamanho="pequeno" Icone={Plus}
          aoTocar={() => setEscolhendo(true)} desabilitado={cheio} motivo={cheio ? `Até ${MAXIMO_DE_EXERCICIOS_LIGADOS}` : undefined} />
      </View>
      {escolhendo ? (
        <FolhaBiblioteca visivel multiplo soDaBiblioteca aoFechar={() => setEscolhendo(false)} aoEscolher={(escolhidos) => {
          setEscolhendo(false);
          const novos = escolhidos.flatMap((e) => ('id' in e && e.id ? [e.id] : []));
          aoMudar([...new Set([...ids, ...novos])].slice(0, MAXIMO_DE_EXERCICIOS_LIGADOS));
        }} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  ligados: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  texto: { flex: 1, minWidth: 0 },
  campos: { gap: espaco(2) },
  acoes: { flexDirection: 'row', justifyContent: 'flex-end' },
});
