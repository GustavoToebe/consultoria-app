import { CircleAlert, FileText, Plus, ShieldCheck } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Exame, FonteDeExames, PropostaDoExame } from '../api/exames';
import {
  AVISOS_DA_LEITURA_POR_IA, COMO_FUNCIONA_DOS_EXAMES, DICA_DA_PRIVACIDADE_DOS_EXAMES, podeAlterarOExame, SELO_DE_PRIVACIDADE, tituloDoExame,
} from '../dominio/exames';
import { acompanharLeitura, esquecerLeitura, leituraPendente } from '../servicos/leitura';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Divisor } from '../ui/Divisor';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { comIcones, ListaComIcones } from '../ui/ListaComIcones';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { SeloDePrivacidade } from '../ui/RotuloDoCampo';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { baixarOriginal } from './baixarOriginal';
import { FolhaDoExame } from './FolhaDoExame';
import { HistoricoDosMarcadores } from './HistoricoDosMarcadores';
import { ItemDoExame } from './ItemDoExame';

const ICONES_DO_COMO_FUNCIONA = [FileText, ShieldCheck, CircleAlert, CircleAlert] as const;
const ICONES_DA_LEITURA = [FileText, ShieldCheck, CircleAlert] as const;

type Aberto =
  | { tipo: 'folha'; exame: Exame | null; somenteLeitura?: boolean; proposta?: PropostaDoExame }
  | { tipo: 'ler'; exame: Exame }
  | { tipo: 'conferir'; exame: Exame }
  | { tipo: 'apagar'; exame: Exame };

/**
 * O miolo dos exames de sangue, igual para a equipe (aba Exames da ficha, `treinador/CartaoExames`) e para o aluno (Conta ›
 * Meus exames): a lista, "Novo exame", baixar o original, conferir (só a equipe), apagar, "Ler laudo" com a conferência dos
 * valores e o histórico por marcador. A fonte (`api/exames`) é o que muda entre os dois. O app só organiza o que o laudo traz.
 */
export function PainelDeExames({ fonte, podeAlterar }: { fonte: FonteDeExames; podeAlterar: boolean }) {
  const { avisar } = useAviso();
  const lista = useCarregar(fonte.chave, () => fonte.listar());
  const dados = lista.dados;
  const temValores = (dados?.exames ?? []).some((e) => e.marcadores.length > 0);
  const series = useCarregar(temValores ? `${fonte.chave}:marcadores` : null, () => fonte.marcadores());
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const { emTeste } = useSessao();
  const naTela = useRef(true);
  useEffect(() => {
    naTela.current = true;
    return () => { naTela.current = false; };
  }, []);
  const leituraPorIa = dados?.leituraPorIa === true && !emTeste;
  const podeLer = (e: Exame) => !emTeste && dados?.arquivoHabilitado === true && (leituraPorIa || e.arquivos.some((a) => a.tipo === 'PDF'));
  const chaveDaLeitura = (e: Exame) => `exame:${fonte.chave}:${e.id}`;

  const recarregar = () => { lista.recarregar(); series.recarregar(); };
  const falha = (e: unknown) => { setOcupado(null); setErro(e); };

  const baixar = (e: Exame) => {
    const [arquivo] = e.arquivos;
    if (!arquivo) return;
    setErro(null);
    setOcupado(`baixar:${e.id}`);
    baixarOriginal(() => fonte.baixar(e.id, arquivo.id), arquivo.tipo).then(() => setOcupado(null), falha);
  };
  const ler = (e: Exame) => {
    setAberto(null);
    setErro(null);
    setOcupado(`ler:${e.id}`);
    const chave = chaveDaLeitura(e);
    const pendente = leituraPendente(chave);
    // A leitura que ficou rodando quando a tela fechou é retomada, sem pedir (e contar) outra.
    (pendente ? fonte.leituras.buscar(pendente).catch(() => fonte.lerExame(e.id)) : fonte.lerExame(e.id))
      .then(async (inicial) => {
        const proposta = await acompanharLeitura(chave, inicial, fonte.leituras, { parou: () => !naTela.current });
        if (!proposta) return;
        esquecerLeitura(chave);
        // Já está na tela de conferência: o servidor não precisa guardar.
        void fonte.leituras.cancelar(inicial.id).catch(() => undefined);
        setOcupado(null);
        setAberto({ tipo: 'folha', exame: e, proposta });
      })
      .catch(falha);
  };
  const pedirLeitura = (e: Exame) => (leituraPorIa && !leituraPendente(chaveDaLeitura(e)) ? setAberto({ tipo: 'ler', exame: e }) : ler(e));
  const conferir = (e: Exame) => {
    setAberto(null);
    setErro(null);
    setOcupado(`conferir:${e.id}`);
    fonte.conferir?.(e.id).then(() => { setOcupado(null); avisar('Exame conferido.'); recarregar(); }, falha);
  };
  const apagar = (e: Exame) => {
    setAberto(null);
    setErro(null);
    setOcupado(`apagar:${e.id}`);
    fonte.remover(e.id).then(() => { setOcupado(null); avisar('Exame apagado.'); recarregar(); }, falha);
  };

  const exames = dados?.exames ?? [];
  return (
    <View style={estilos.pilha}>
      <View style={estilos.topo}>
        <SeloDePrivacidade texto={SELO_DE_PRIVACIDADE} dica={DICA_DA_PRIVACIDADE_DOS_EXAMES} />
        {podeAlterar ? <Botao rotulo="Novo exame" tipo="acao" Icone={Plus} aoTocar={() => setAberto({ tipo: 'folha', exame: null })} /> : null}
      </View>
      <ListaComIcones itens={comIcones(COMO_FUNCIONA_DOS_EXAMES, ICONES_DO_COMO_FUNCIONA)} colunas={1} />
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} /> : null}
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {!dados && lista.carregando ? <Esqueleto cartoes={1} texto="Carregando exames" /> : null}
      {dados && exames.length === 0 ? <Texto variante="suave">Nenhum exame cadastrado.</Texto> : null}
      {exames.map((e, i) => (
        <View key={e.id} style={estilos.pilha}>
          {i > 0 ? <Divisor /> : null}
          <ItemDoExame exame={e} daEquipe={fonte.daEquipe} podeAlterar={podeAlterar} podeLer={podeLer(e)} ocupado={ocupado}
            aoEditar={(x) => setAberto({ tipo: 'folha', exame: x })} aoVer={(x) => setAberto({ tipo: 'folha', exame: x, somenteLeitura: true })}
            aoBaixar={baixar} aoConferir={(x) => setAberto({ tipo: 'conferir', exame: x })}
            aoApagar={(x) => setAberto({ tipo: 'apagar', exame: x })} aoLerLaudo={pedirLeitura} />
        </View>
      ))}
      {temValores && series.dados && series.dados.length > 0 ? (
        <>
          <Divisor />
          <Texto variante="subtitulo" nivel={3}>Histórico por marcador</Texto>
          <HistoricoDosMarcadores series={series.dados} />
        </>
      ) : null}

      {aberto?.tipo === 'folha' ? (
        // A chave remonta a folha quando "Abrir aquele?" troca o exame novo pelo que já existe.
        <FolhaDoExame key={aberto.exame?.id ?? 'novo'} fonte={fonte} exame={aberto.exame} somenteLeitura={aberto.somenteLeitura} proposta={aberto.proposta} leituraPorIa={leituraPorIa}
          exames={exames} series={series.dados ?? []} arquivoHabilitado={dados?.arquivoHabilitado === true}
          aoAbrir={(e) => setAberto({ tipo: 'folha', exame: e, somenteLeitura: !podeAlterarOExame(e, fonte.daEquipe) })}
          aoFechar={(mudou) => { setAberto(null); if (mudou) recarregar(); }} aoSalvar={(mensagem) => { setAberto(null); avisar(mensagem); recarregar(); }} />
      ) : null}
      <PainelConfirmacao visivel={aberto?.tipo === 'ler'} titulo="Ler o laudo?" rotuloConfirmar="Ler laudo" rotuloCancelar="Cancelar"
        aoConfirmar={() => { if (aberto?.tipo === 'ler') ler(aberto.exame); }} aoCancelar={() => setAberto(null)}>
        <ListaComIcones itens={comIcones(AVISOS_DA_LEITURA_POR_IA, ICONES_DA_LEITURA)} colunas={1} compacta />
      </PainelConfirmacao>
      <PainelConfirmacao visivel={aberto?.tipo === 'conferir'} titulo="Marcar este exame como conferido?" rotuloConfirmar="Conferir" rotuloCancelar="Cancelar"
        mensagem="Depois de conferido, o aluno não altera mais os valores. Confira cada linha com o laudo antes."
        aoConfirmar={() => { if (aberto?.tipo === 'conferir') conferir(aberto.exame); }} aoCancelar={() => setAberto(null)} />
      <PainelConfirmacao visivel={aberto?.tipo === 'apagar'} titulo="Apagar este exame?" perigo rotuloConfirmar="Apagar exame" rotuloCancelar="Cancelar"
        mensagem={aberto?.tipo === 'apagar' ? `${tituloDoExame(aberto.exame)}. Os valores e o arquivo anexado serão apagados.` : undefined}
        aoConfirmar={() => { if (aberto?.tipo === 'apagar') apagar(aberto.exame); }} aoCancelar={() => setAberto(null)} />
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
});
