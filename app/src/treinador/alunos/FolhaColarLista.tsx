import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { confirmarImportacao, liberarAcessoEmLote, listarAlunos, previaDaImportacao } from '../../api/rotas';
import type { AlunoResumo, ResultadoLiberarAcesso } from '../../api/tipos';
import {
  conferirLista, CONFIGURACAO_DO_CSV, csvDasProntas, idsParaConvite, lerListaColada, LINHAS_MAXIMAS, prontas, resumoDaConferencia, TEXTO_DA_SITUACAO,
  textoDosQueFicaramDeFora, type LinhaConferida,
} from '../../dominio/colarListaDeAlunos';
import { aplicarEmFatias, resultadoDaLiberacao } from '../../dominio/manutencaoColetiva';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Alerta } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Selo } from '../../ui/Selo';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { ConvitesEmLote } from '../convites/ConvitesEmLote';
import { copiarTexto } from '../financeiro/comum';
import { formulario } from '../importacao/formularioDaImportacao';

type Fase =
  | { tipo: 'colar' }
  | { tipo: 'buscando' }
  | { tipo: 'conferir'; linhas: LinhaConferida[] }
  | { tipo: 'aplicando'; linhas: LinhaConferida[]; passo: string }
  | { tipo: 'convites'; ids: string[] }
  | { tipo: 'pronto'; linhas: LinhaConferida[]; atualizados: number; comErro: number; liberacao: ResultadoLiberarAcesso | null; parou: string | null };

/** Todos os alunos da consultoria (ativos e inativos), página a página: a conferência casa a lista colada com eles pelo nome. */
async function todosOsAlunos(): Promise<AlunoResumo[]> {
  const todos: AlunoResumo[] = [];
  // shortcut: lê a lista inteira no navegador (até 50 páginas de 100); trocar por uma rota de conferência quando uma consultoria passar de ~5.000 alunos.
  for (let pagina = 0; pagina < 50; pagina++) {
    const r = await listarAlunos({ situacao: 'TODOS', meus: false, pagina, tamanho: 100 });
    todos.push(...r.itens);
    if (r.itens.length === 0 || todos.length >= r.total) break;
  }
  return todos;
}

/**
 * "Colar lista de alunos" (09/12): cola nome, e-mail e telefone, confere com quem já é aluno e, num botão, preenche o cadastro
 * (pela importação de alunos que já existe: chave nome, só completa o que está vazio) e libera o acesso pelo e-mail (o mesmo
 * "Liberar acesso" da manutenção coletiva). Não cria aluno: linha sem aluno correspondente fica de fora e pode ser copiada.
 * A lista colada fica só na memória da folha (nunca no aparelho).
 */
export function FolhaColarLista({ aoFechar, aoConcluir }: { aoFechar: () => void; aoConcluir: () => void }) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const [texto, setTexto] = useState('');
  const [fase, setFase] = useState<Fase>({ tipo: 'colar' });
  const [erro, setErro] = useState<string | null>(null);
  const [semCopia, setSemCopia] = useState(false);
  const podeLiberar = pode('ALUNO_CONVITE');

  const conferir = () => {
    const lidas = lerListaColada(texto);
    if (lidas.length === 0) { setErro('Cole ao menos uma linha com o nome e o e-mail do aluno.'); return; }
    if (lidas.length > LINHAS_MAXIMAS) { setErro(`Cole até ${LINHAS_MAXIMAS} linhas por vez (a lista tem ${lidas.length}).`); return; }
    setErro(null);
    setFase({ tipo: 'buscando' });
    todosOsAlunos().then(
      (alunos) => setFase({ tipo: 'conferir', linhas: conferirLista(lidas, alunos) }),
      (e: unknown) => { setErro(textoDoErro(e)); setFase({ tipo: 'colar' }); },
    );
  };

  const aplicar = async (linhas: LinhaConferida[]) => {
    const csv = { nome: 'lista-colada.csv', parte: new Blob([csvDasProntas(linhas)], { type: 'text/csv' }) };
    const envio = () => formulario(csv, CONFIGURACAO_DO_CSV);
    setErro(null);
    setFase({ tipo: 'aplicando', linhas, passo: 'Conferindo com o servidor…' });
    try {
      const previa = await previaDaImportacao('alunos', await envio());
      // A conferência daqui e a do servidor têm de concordar: se alguma linha fosse virar aluno novo, nada é gravado.
      if (previa.novos > 0) {
        setErro('A lista não bateu com o cadastro no servidor (alguma linha viraria aluno novo). Nada foi gravado; confira de novo.');
        setFase({ tipo: 'conferir', linhas });
        return;
      }
      setFase({ tipo: 'aplicando', linhas, passo: 'Atualizando os cadastros…' });
      await confirmarImportacao('alunos', await envio(), previa.hash);
      // A linha N do CSV (cabeçalho na 1) é a pronta N - 2: quem a importação recusou não entra no liberar acesso.
      const recusadas = new Set(previa.erros.map((e) => e.linha));
      const ids = prontas(linhas).filter((_, i) => !recusadas.has(i + 2)).map((l) => l.alunoId).filter((id): id is string => id !== null);
      let liberacao: ResultadoLiberarAcesso | null = null;
      let parou: string | null = null;
      if (podeLiberar && ids.length > 0) {
        const desfecho = await aplicarEmFatias(ids, liberarAcessoEmLote,
          (n, total) => setFase({ tipo: 'aplicando', linhas, passo: `Liberando o acesso: ${n} de ${total}…` }));
        liberacao = desfecho.resumo;
        if (desfecho.pendentes.length > 0) parou = `O acesso de ${desfecho.pendentes.length} ficou por liberar: ${textoDoErro(desfecho.erro)} Libere em Alunos › Selecionar › Manutenção coletiva.`;
      }
      setFase({ tipo: 'pronto', linhas, atualizados: ids.length, comErro: previa.comErro, liberacao, parou });
    } catch (e) {
      setErro(textoDoErro(e));
      setFase({ tipo: 'conferir', linhas });
    }
  };

  const linhas = fase.tipo === 'conferir' || fase.tipo === 'aplicando' || fase.tipo === 'pronto' ? fase.linhas : [];
  const nProntas = prontas(linhas).length;
  const deFora = textoDosQueFicaramDeFora(linhas);
  const copiarDeFora = () => {
    void copiarTexto(deFora).then((ok) => {
      setSemCopia(!ok);
      avisar(ok ? 'Lista copiada.' : 'Não foi possível copiar. Selecione o texto e copie à mão.', ok ? 'sucesso' : 'neutro');
    });
  };
  const fechar = fase.tipo === 'pronto' ? aoConcluir : aoFechar;
  // Sem e-mail na linha: o link de convite resolve (o aluno informa o e-mail e cria a senha). Só para quem pode convidar.
  const semEmail = podeLiberar ? idsParaConvite(linhas) : [];
  const botaoDoConvite = semEmail.length > 0 ? (
    <Botao rotulo={`Gerar links de convite (${semEmail.length})`} tipo="secundario" aoTocar={() => setFase({ tipo: 'convites', ids: semEmail })} />
  ) : null;
  if (fase.tipo === 'convites') return <ConvitesEmLote alunoIds={fase.ids} aoFechar={aoConcluir} />;


  const rodape = fase.tipo === 'colar' || fase.tipo === 'buscando' ? (
    <Botao rotulo="Conferir a lista" carregando={fase.tipo === 'buscando'} desabilitado={!texto.trim()} motivo="Cole a lista antes." aoTocar={conferir} />
  ) : fase.tipo === 'conferir' || fase.tipo === 'aplicando' ? (
    <>
      <Botao rotulo="Voltar" tipo="secundario" desabilitado={fase.tipo === 'aplicando'} motivo="Aguarde terminar." aoTocar={() => { setErro(null); setFase({ tipo: 'colar' }); }} />
      {fase.tipo === 'conferir' && nProntas === 0 ? botaoDoConvite : null}
      <Botao rotulo={podeLiberar ? `Atualizar e liberar acesso (${nProntas})` : `Atualizar os cadastros (${nProntas})`} carregando={fase.tipo === 'aplicando'}
        desabilitado={nProntas === 0} motivo="Nenhuma linha pronta para atualizar." aoTocar={() => { void aplicar(fase.linhas); }} />
    </>
  ) : <>{botaoDoConvite}<Botao rotulo="Concluir" aoTocar={aoConcluir} /></>;

  return (
    <Folha visivel titulo="Colar lista de alunos" largura={LARGURA_FOLHA_LARGA} aoFechar={fechar} rodape={rodape}>
      <View style={estilos.corpo}>
        {erro ? <Alerta tom="perigo" texto={erro} /> : null}
        {fase.tipo === 'colar' || fase.tipo === 'buscando' ? (
          <>
            <Texto variante="suave">
              Um aluno por linha, com o nome e o e-mail (o telefone é opcional; sem e-mail, o app oferece o link de convite), em qualquer ordem: pode colar do WhatsApp, de uma planilha ou de um formulário.
              O app acha quem já é seu aluno pelo nome, preenche o e-mail e o telefone que faltam no cadastro e libera o acesso. Ninguém novo é cadastrado por aqui.
            </Texto>
            <Campo rotulo="Lista de alunos" valor={texto} aoMudar={(t) => { setTexto(t); setErro(null); }} linhas={12}
              placeholder={'Ana Fictícia; ana@exemplo.com; (45) 99999-0001\nBruno Exemplo; bruno@exemplo.com'} autoCapitalize="none" autoCorrect={false} />
          </>
        ) : null}
        {fase.tipo === 'conferir' || fase.tipo === 'aplicando' ? (
          <>
            <Texto variante="rotulo" accessibilityLiveRegion="polite" aria-live="polite">{fase.tipo === 'aplicando' ? fase.passo : resumoDaConferencia(linhas)}</Texto>
            <Texto variante="pequeno">
              Só as linhas marcadas Pronto são gravadas. O e-mail e o telefone que o aluno já tem no cadastro não são trocados.
              {semEmail.length > 0 ? ' Para quem veio sem e-mail, gere os links de convite no fim: o próprio aluno informa o e-mail e cria a senha.' : ''}
              {podeLiberar ? '' : ' O seu perfil não libera acesso: os cadastros são atualizados e um administrador libera depois.'}
            </Texto>
            <Tabela rotulo="Linhas coladas" linhas={linhas} chave={(l) => String(l.linha)} colunas={[
              { chave: 'nome', titulo: 'Nome colado', principal: true, flex: 1.4, render: (l) => <Texto>{l.nome}</Texto> },
              { chave: 'email', titulo: 'E-mail', flex: 1.6, render: (l) => <Texto variante="suave">{l.email ?? '—'}</Texto> },
              { chave: 'situacao', titulo: 'Situação', flex: 1.2, render: (l) => <Selo texto={TEXTO_DA_SITUACAO[l.situacao]}
                tipo={l.situacao === 'PRONTO' ? 'sucesso' : l.situacao === 'JA_TEM_ACESSO' ? 'neutro' : 'atencao'} /> },
            ]} />
          </>
        ) : null}
        {fase.tipo === 'pronto' ? (
          <View style={estilos.corpo} accessibilityLiveRegion="polite" aria-live="polite">
            <Alerta tom={fase.parou ? 'atencao' : 'sucesso'}
              titulo={`${fase.atualizados} ${fase.atualizados === 1 ? 'cadastro conferido' : 'cadastros conferidos'}${fase.liberacao ? ` · ${resultadoDaLiberacao(fase.liberacao).titulo.toLocaleLowerCase('pt-BR')}` : ''}`}>
              {fase.liberacao ? resultadoDaLiberacao(fase.liberacao).linhas.map((l) => <Texto key={l}>{l}</Texto>) : null}
              {fase.comErro > 0 ? <Texto>{fase.comErro} {fase.comErro === 1 ? 'linha foi recusada' : 'linhas foram recusadas'} pela importação (veja em Importação › histórico).</Texto> : null}
              {fase.parou ? <Texto>{fase.parou}</Texto> : null}
              {fase.liberacao && fase.liberacao.liberados > 0 ? <Texto>Avise os alunos: eles entram no app com o e-mail do cadastro.</Texto> : null}
            </Alerta>
          </View>
        ) : null}
        {deFora && fase.tipo !== 'aplicando' && fase.tipo !== 'colar' && fase.tipo !== 'buscando' ? (
          <View style={estilos.deFora}>
            <Texto variante="pequeno">Quem ficou de fora você resolve na ficha de cada um (ou cadastra em Novo aluno).</Texto>
            <Botao rotulo="Copiar quem ficou de fora" tipo="secundario" aoTocar={copiarDeFora} />
            {semCopia ? <Texto selectable>{deFora}</Texto> : null}
          </View>
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  deFora: { gap: espaco(1), alignItems: 'flex-start' },
});
