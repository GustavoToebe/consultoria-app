import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { salvarSatisfacao, type AreaDaPergunta, type CodigoDaArea, type ConfiguracaoDaSatisfacao as Configuracao } from '../../api/satisfacao';
import { textoDaPesquisaSalva } from '../../dominio/satisfacao';
import { Switch } from '../../components/ui/switch';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinhaDeConfiguracao } from '../../ui/LinhaDeConfiguracao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { ehConflito } from '../financeiro/comum';

export const NOME_DO_INTERRUPTOR = 'Pesquisa de satisfação';
const DESCRICAO_LIGADA = 'Ligada: você pode pedir avaliações e o aluno convidado vê o convite no Início.';
const DESCRICAO_DESLIGADA = 'Desligada: ligue e salve para poder pedir avaliações.';
// Quem não muda a pesquisa (sem a permissão ou com a trava) não ouve que pode pedir.
const DESCRICAO_LIGADA_SO_LEITURA = 'Ligada: o aluno convidado vê o convite no Início.';
const DESCRICAO_DESLIGADA_SO_LEITURA = 'Desligada: o aluno não vê convite.';
export const AVISO_DE_CONFLITO = 'Outra pessoa alterou a pesquisa enquanto você editava. Recarregamos para você conferir.';

type ComoSalvar = {
  dados: Configuracao;
  /** Por que não pode gravar a configuração (`motivoDeAlterarConfiguracao`); `null` libera. */
  motivo: string | null;
  aoSalvar: (nova: Configuracao) => void;
  aoRecarregar: () => void;
  /** Conta à tela se há rascunho, para o "Pedir avaliação" esperar o salvar. */
  aoAlterar: (alterado: boolean) => void;
};

/**
 * O rascunho da configuração (chave por consultoria, desligada por padrão): o interruptor geral e o liga/desliga de cada área.
 * Nada salva sozinho: só o "Salvar pesquisa", com a versão; 409 `CONFLITO_EDICAO` avisa e recarrega (quem usa remonta pela
 * versão, sem resto). O passo a passo e o painel "Configurar pesquisa" usam as mesmas peças sobre o mesmo rascunho.
 */
export function useRascunhoDaSatisfacao({ dados, motivo, aoSalvar, aoRecarregar, aoAlterar }: ComoSalvar) {
  const podeAlterar = motivo === null;
  const { avisar } = useAviso();
  const [ligada, setLigada] = useState(dados.ligada);
  const [ativas, setAtivas] = useState<Record<string, boolean>>(() => Object.fromEntries(dados.areas.map((a) => [a.codigo, a.ativa])));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);

  const difere = (l: boolean, a: Record<string, boolean>) => l !== dados.ligada || dados.areas.some((x) => a[x.codigo] !== x.ativa);
  const ligadaMudou = podeAlterar && ligada !== dados.ligada;
  const areasMudaram = podeAlterar && dados.areas.some((x) => ativas[x.codigo] !== x.ativa);
  const mudou = ligadaMudou || areasMudaram;

  const mudarLigada = (v: boolean) => { setLigada(v); setErro(null); aoAlterar(difere(v, ativas)); };
  const mudarArea = (codigo: CodigoDaArea, v: boolean) => {
    const novas = { ...ativas, [codigo]: v };
    setAtivas(novas);
    setErro(null);
    aoAlterar(difere(ligada, novas));
  };
  const descartar = () => {
    setLigada(dados.ligada);
    setAtivas(Object.fromEntries(dados.areas.map((a) => [a.codigo, a.ativa])));
    setErro(null);
    aoAlterar(false);
  };

  // `true` = salvou (o "Salvar e sair" da janela "Sair sem salvar?" usa a resposta para sair ou ficar).
  const salvar = (): Promise<boolean> => {
    if (enviando) return Promise.resolve(false);
    setEnviando(true);
    setErro(null);
    return salvarSatisfacao({ ligada, areas: dados.areas.map((a) => ({ codigo: a.codigo, ativa: ativas[a.codigo] ?? a.ativa })), versao: dados.versao }).then(
      (nova) => {
        setEnviando(false);
        aoAlterar(false);
        avisar(nova.ligada ? 'Pesquisa salva e ligada.' : 'Pesquisa salva.', 'sucesso');
        aoSalvar(nova);
        return true;
      },
      (e: unknown) => {
        setEnviando(false);
        if (ehConflito(e)) {
          aoAlterar(false);
          avisar(AVISO_DE_CONFLITO, 'neutro');
          aoRecarregar();
          return false;
        }
        setErro(e);
        return false;
      },
    );
  };

  // Sair com alteração pendente: a janela padrão "Sair sem salvar?", com "Salvar e sair".
  useGuardaDeSaida(mudou, salvar);

  /** As áreas ligadas no rascunho, na ordem do servidor: o que a prévia do aluno mostra. */
  const areasLigadas: AreaDaPergunta[] = dados.areas.filter((a) => ativas[a.codigo] ?? a.ativa).map((a) => ({ codigo: a.codigo, nome: a.nome ?? a.codigo }));
  return { dados, podeAlterar, motivo, ligada, ativas, mudou, ligadaMudou, areasMudaram, enviando, erro, areasLigadas, mudarLigada, mudarArea, descartar, salvar };
}

export type RascunhoDaSatisfacao = ReturnType<typeof useRascunhoDaSatisfacao>;

/** O interruptor geral, numa `LinhaDeConfiguracao`; sem permissão ou com a trava fica à vista, desabilitado, com o motivo no leitor de tela. */
export function InterruptorDaPesquisa({ r, descricao }: { r: RascunhoDaSatisfacao; descricao: string }) {
  return (
    <LinhaDeConfiguracao nome={NOME_DO_INTERRUPTOR} descricao={descricao} forma="interruptor">
      <Switch checked={r.ligada} onCheckedChange={r.mudarLigada} disabled={!r.podeAlterar}
        accessibilityLabel={NOME_DO_INTERRUPTOR} accessibilityHint={r.motivo ?? undefined} />
    </LinhaDeConfiguracao>
  );
}

/**
 * Um interruptor por área (os nomes vêm do servidor), com o fio entre as linhas; `solta`: sem lista em volta, recolhe o respiro.
 * `colunas={2}` (passo 1 do passo a passo, 15/12): duas por linha, na ordem do servidor, a última sozinha na metade esquerda.
 */
export function AreasDaPesquisa({ r, solta, colunas = 1 }: { r: RascunhoDaSatisfacao; solta?: boolean; colunas?: 1 | 2 }) {
  const { cores } = useTema();
  const { areas } = r.dados;
  const linhas = Array.from({ length: Math.ceil(areas.length / colunas) }, (_, i) => areas.slice(i * colunas, (i + 1) * colunas));
  return (
    <View style={solta ? estilos.lista : null}>
      {linhas.map((linha, i) => (
        <View key={linha[0].codigo} style={[colunas > 1 ? estilos.emColunas : null, i < linhas.length - 1 ? [estilos.linha, { borderBottomColor: cores.divisor }] : null]}>
          {Array.from({ length: colunas }, (_, j) => {
            const a = linha[j];
            if (!a) return <View key={`vazio-${j}`} style={estilos.celula} />;
            return (
              <View key={a.codigo} style={colunas > 1 ? estilos.celula : null}>
                <LinhaDeConfiguracao nome={a.nome ?? a.codigo} forma="interruptor">
                  <Switch checked={r.ativas[a.codigo] ?? a.ativa} onCheckedChange={(v) => r.mudarArea(a.codigo, v)} disabled={!r.podeAlterar}
                    accessibilityLabel={`Avaliar ${a.nome ?? a.codigo}`} accessibilityHint={r.motivo ?? undefined} />
                </LinhaDeConfiguracao>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** "Áreas avaliadas" em uma linha: o que o aluno faz com elas (ou que a etapa some sem nenhuma). */
export function TextoDasAreas({ r }: { r: RascunhoDaSatisfacao }) {
  return (
    <Texto variante="pequeno">
      {r.areasLigadas.length === 0 ? 'Nenhuma área ligada: a pesquisa pula a etapa das áreas.' : 'As 5 áreas são fixas: ligue as que entram. O aluno dá uma nota a cada uma, ou marca “Não se aplica”.'}
    </Texto>
  );
}

/**
 * A barra de salvar da pesquisa (o desenho da `BarraDeSalvar` dos ajustes do Financeiro, com o fio de borda a borda): com
 * QUALQUER alteração pendente, ligada ou desligada, "● Alterações não salvas" (ponto âmbar), "Descartar" e "Salvar pesquisa"
 * (o principal); sem pendência, "Tudo salvo" e o que falta (desligada ou nunca salva, `textoDaPesquisaSalva`).
 */
export function BarraDaPesquisa({ r }: { r: RascunhoDaSatisfacao }) {
  const { cores, bordas } = useTema();
  const { width } = useWindowDimensions();
  const status = useRef<View>(null);
  if (!r.podeAlterar) return null;
  const recuo = espaco(width >= LARGURA_MENU_LATERAL ? 2.5 : 2);
  const descartar = () => {
    r.descartar();
    requestAnimationFrame(() => status.current?.focus());
  };
  return (
    <View style={[estilos.barra, { borderTopWidth: bordas.item, borderTopColor: cores.divisor, marginHorizontal: -recuo, paddingHorizontal: recuo }]}>
      {r.erro ? <MensagemErro texto={`Não foi possível salvar. ${textoDoErro(r.erro)}`} erro={r.erro} /> : null}
      <RodapeDeAcoes empilhar={width < LARGURA_MENU_LATERAL} status={(
        <View ref={status} tabIndex={-1} aria-live="polite" style={estilos.status} testID="estado-da-pesquisa">
          {r.mudou ? <View aria-hidden style={[estilos.ponto, { backgroundColor: cores.atencao }]} /> : null}
          <Texto variante={r.mudou ? undefined : 'suave'} cor={r.mudou ? cores.texto : undefined} style={estilos.textoDoStatus}>
            {r.mudou ? 'Alterações não salvas' : textoDaPesquisaSalva(r.dados)}
          </Texto>
        </View>
      )}>
        {r.mudou ? (
          <>
            <Botao rotulo="Descartar" tipo="secundario" desabilitado={r.enviando} aoTocar={descartar} />
            <Botao rotulo="Salvar pesquisa" carregando={r.enviando} aoTocar={() => void r.salvar()} />
          </>
        ) : null}
      </RodapeDeAcoes>
    </View>
  );
}

/**
 * O selo do estado salvo, sempre com o texto: ligada em verde, desligada em âmbar (o aluno não vê convite: pede ação).
 * `corpo`: o tamanho do texto do corpo, ao lado do título da tela.
 */
export function SeloDaPesquisa({ ligada, corpo }: { ligada: boolean; corpo?: boolean }) {
  return <Selo texto={ligada ? 'Pesquisa ligada' : 'Pesquisa desligada'} tipo={ligada ? 'sucesso' : 'atencao'} corpo={corpo} />;
}

/**
 * "Configurar pesquisa" do painel de resultados: o cartão com o selo do estado salvo, o interruptor, as áreas e a barra
 * de salvar no rodapé. Sem poder gravar (permissão ou trava) os controles ficam à vista, desabilitados, com o motivo só no topo do cartão.
 */
export function ConfiguracaoDaSatisfacao(props: ComoSalvar) {
  const { cores } = useTema();
  const r = useRascunhoDaSatisfacao(props);
  // `r.ligada` é o rascunho; o selo mostra o que está salvo (o que o aluno vê agora).
  return (
    <Cartao titulo="Pesquisa" aoLadoDoTitulo={<SeloDaPesquisa ligada={props.dados.ligada} />} descricao={r.podeAlterar ? (r.ligada ? DESCRICAO_LIGADA : DESCRICAO_DESLIGADA) : (r.ligada ? DESCRICAO_LIGADA_SO_LEITURA : DESCRICAO_DESLIGADA_SO_LEITURA)}
      rodape={r.podeAlterar ? <BarraDaPesquisa r={r} /> : undefined}>
      {r.motivo ? <Texto variante="suave" cor={cores.texto}>{r.motivo}</Texto> : null}
      <View style={estilos.lista}>
        <View style={[estilos.linha, { borderBottomColor: cores.divisor }]}>
          <InterruptorDaPesquisa r={r} descricao="Notas de 0 a 6 e quem relatou problema entram em “Precisam de atenção”." />
        </View>
        <View style={estilos.titulo}>
          <Texto variante="rotulo" nivel={3} cor={cores.texto}>Áreas avaliadas</Texto>
          <TextoDasAreas r={r} />
        </View>
        <AreasDaPesquisa r={r} />
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  // O respiro da primeira e da última linha soma com o do cartão (como a `SecaoDeConfiguracao`).
  lista: { marginVertical: -espaco(1) },
  linha: { borderBottomWidth: 1 },
  emColunas: { flexDirection: 'row', gap: espaco(3) },
  celula: { flex: 1, minWidth: 0 },
  titulo: { gap: 2, paddingTop: espaco(2), paddingBottom: espaco(0.5) },
  barra: { paddingTop: espaco(2), gap: espaco(1) },
  status: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  textoDoStatus: { flexShrink: 1 },
});
