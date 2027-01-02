import { CalendarDays, Video } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CompromissoDoAluno, ConfirmacaoDePresenca } from '../api/agendaTipos';
import { confirmarPresencaNoCompromisso } from '../api/rotas';
import { podeResponderPresenca, seloDaSituacao, textosDoCompromissoDoAluno } from '../dominio/agendaPresencial';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { AlvoDeRolagem } from '../ui/AlvoDeRolagem';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { textoDoErro } from '../ui/erros';
import { Escolha } from '../ui/Escolha';
import { useRolagem } from '../ui/RolagemComTopo';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { useCompromissosDoAluno, useRecarregarCompromissosAoFocar } from './compromissos/CompromissosDoAlunoProvider';
import { SecaoDoInicio } from './SecaoDoInicio';
import { useHojeEmBrasilia } from './useDiaDeHoje';

/** Destino do toque num aviso de compromisso (`/aluno?secao=compromissos`, `useRolagem().rolarAte`). */
export const CHAVE_DOS_COMPROMISSOS = 'compromissos-do-aluno';

/**
 * "Seus compromissos" no início do aluno: os próximos compromissos que a equipe marcou (o aluno não marca nem escolhe
 * horário). Data e hora de Brasília, local e com quem; no agendado que não começou, "Vou" / "Não posso"; no online,
 * "Entrar" na chamada. Cancelado aparece com o selo, para o aluno saber que não vai acontecer. Sem compromisso, sem internet ou com erro, o bloco some (nada fica no aparelho; a
 * lista vem do `CompromissosDoAlunoProvider`, que também alimenta os avisos, o ponto e os lembretes).
 */
export function CartaoCompromissos({ assentou }: {
  /** O que fica acima já tem os dados (não cresce mais). */
  assentou: boolean;
}) {
  const hoje = useHojeEmBrasilia();
  const { compromissos } = useCompromissosDoAluno();
  useRecarregarCompromissosAoFocar();
  const itens = compromissos ?? [];
  const { secao } = useLocalSearchParams<{ secao?: string }>();
  const { rolarAte } = useRolagem();
  const chegou = secao === 'compromissos' && itens.length > 0;
  // Como o "Meu plano" da conta: rola quando chega, de novo quando assenta, e aí tira o parâmetro para um segundo toque valer.
  useEffect(() => {
    if (!chegou) return;
    rolarAte([CHAVE_DOS_COMPROMISSOS]);
    if (assentou) router.setParams({ secao: undefined });
  }, [chegou, assentou, rolarAte]);
  if (!itens.length) return null;
  return (
    <AlvoDeRolagem chave={CHAVE_DOS_COMPROMISSOS}>
    <SecaoDoInicio titulo="Seus compromissos">
      <Cartao>
        <View style={estilos.lista} accessibilityRole="list">
          {itens.map((c) => <Item key={c.id} c={c} hoje={hoje} />)}
        </View>
      </Cartao>
    </SecaoDoInicio>
    </AlvoDeRolagem>
  );
}

function Item({ c, hoje }: { c: CompromissoDoAluno; hoje: string }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { recarregar } = useCompromissosDoAluno();
  // A resposta recém-tocada aparece na hora, só enquanto o que veio do servidor for o mesmo de quando foi tocada.
  const doServidor = `${c.inicio}|${c.confirmacao ?? ''}|${c.situacao}`;
  const [tocada, setTocada] = useState<{ valor: ConfirmacaoDePresenca; doServidor: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  if (tocada && tocada.doServidor !== doServidor) setTocada(null);
  const { titulo, tituloFalado, detalhe } = textosDoCompromissoDoAluno(c, hoje);
  const cancelado = c.situacao === 'CANCELADO';
  const selo = seloDaSituacao(c.situacao);
  const link = c.situacao === 'AGENDADO' ? c.linkChamada : null;
  const responder = (valor: ConfirmacaoDePresenca) => {
    setTocada({ valor, doServidor });
    setEnviando(true);
    confirmarPresencaNoCompromisso(c.id, valor, c.inicio).catch((e: unknown) => {
      // Inclusive o 409 de horário remarcado: volta ao que o servidor tem e mostra o novo horário.
      setTocada(null);
      avisar(textoDoErro(e), 'perigo');
    }).finally(() => {
      setEnviando(false);
      recarregar();
    });
  };
  return (
    <View style={[estilos.item, { backgroundColor: cores.superficie2, borderColor: cores.divisor }, cancelado && estilos.apagado]}>
      <View style={estilos.linha}>
        <CalendarDays size={20} color={cores.textoSuave} />
        <View style={estilos.textos}>
          {/* O leitor de tela ouve "das 9h às 10h" no lugar de "09:00 – 10:00". */}
          <View accessible accessibilityRole="text" accessibilityLabel={tituloFalado}>
            <Texto variante="rotulo" cor={cores.texto} style={estilos.tabular}>{titulo}</Texto>
          </View>
          {detalhe ? <Texto>{detalhe}</Texto> : null}
        </View>
        {cancelado ? <Selo texto={selo.texto} tipo={selo.tipo} /> : null}
      </View>
      {podeResponderPresenca(c) ? (
        <Escolha descricao={`Confirmar presença: ${tituloFalado}`} valor={tocada?.valor ?? c.confirmacao ?? null} aoMudar={(r) => { if (r) responder(r); }}
          opcoes={[{ valor: 'VOU', rotulo: 'Vou', desabilitada: enviando }, { valor: 'NAO_VOU', rotulo: 'Não posso', desabilitada: enviando }]} />
      ) : null}
      {link ? <Botao rotulo="Entrar" rotuloAcessivel={`Entrar na chamada: ${tituloFalado}`} Icone={Video}
        aoTocar={() => void abrirLinkExterno(link).then((ok) => { if (!ok) avisar('Não foi possível abrir o link.', 'perigo'); })} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1) },
  // A resposta fica ao lado do texto quando cabe (computador) e desce para a linha de baixo quando não (celular).
  item: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5), padding: espaco(1.5), borderRadius: RAIO, borderWidth: 1 },
  linha: { flexGrow: 1, flexShrink: 1, flexBasis: 240, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  textos: { flex: 1, gap: espaco(0.5) },
  tabular: { fontVariant: ['tabular-nums'] },
  apagado: { opacity: 0.7 },
});
