import { useRef, useState, type Ref } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { alterarLinkDeReserva, criarLinkDeReserva, type JanelaDeAtendimento, type LinkDeReserva } from '../../api/reserva';
import { textoDaDuracao } from '../../dominio/agendaPresencial';
import { plural } from '../../dominio/formatos';
import {
  ANTECEDENCIAS_PRONTAS, DIAS_PRONTOS, DURACOES_PRONTAS, exemploDeHorarios, LINK_NOVO, linkDigitado, PAUSAS_PRONTAS, rascunhoDoLink,
  type RascunhoDoLink,
} from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { codigoApi, focarPrimeiroComErro, textoDoErro } from '../../ui/erros';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';

const OUTRO = 'outro';
type CampoComOpcoes = 'duracao' | 'intervalo' | 'antecedencia' | 'dias';

const antecedencia = (h: number) => (h === 0 ? 'Sem antecedência' : h < 24 ? plural(h, 'hora', 'horas') : plural(h / 24, 'dia', 'dias'));
const opcoes = (valores: readonly number[], texto: (n: number) => string, outro: string) =>
  [...valores.map((n) => ({ valor: String(n), rotulo: texto(n) })), { valor: OUTRO, rotulo: outro }];

const CAMPOS: Record<CampoComOpcoes, { rotulo: string; opcoes: { valor: string; rotulo: string }[]; digitar: string; unidade: string }> = {
  duracao: { rotulo: 'Duração', opcoes: opcoes(DURACOES_PRONTAS, textoDaDuracao, 'Outra'), digitar: 'Outra duração, em minutos', unidade: 'min' },
  intervalo: { rotulo: 'Pausa entre um e outro', opcoes: opcoes(PAUSAS_PRONTAS, (n) => (n ? textoDaDuracao(n) : 'Sem pausa'), 'Outra'), digitar: 'Outra pausa, em minutos', unidade: 'min' },
  antecedencia: { rotulo: 'Marcar com antecedência de', opcoes: opcoes(ANTECEDENCIAS_PRONTAS, antecedencia, 'Outro'), digitar: 'Outra antecedência, em horas', unidade: 'h' },
  dias: { rotulo: 'Mostrar horários de', opcoes: opcoes(DIAS_PRONTOS, (n) => `${n} dias à frente`, 'Outro'), digitar: 'Outro, em dias à frente', unidade: 'dias' },
};

/** Criar ou editar um link. O exemplo usa os horários salvos: é o que a pessoa vai ver, não o rascunho da semana. */
export function FolhaDoLink({ link, janelas, aoSalvar, aoConflito, aoFechar }: {
  link?: LinkDeReserva;
  janelas: readonly JanelaDeAtendimento[];
  aoSalvar: () => void;
  /** O link mudou em outro lugar: quem usa busca de novo e a versão nova chega por `link`. */
  aoConflito: () => void;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const [inicial] = useState(() => (link ? rascunhoDoLink(link) : LINK_NOVO));
  const [r, setR] = useState<RascunhoDoLink>(inicial);
  const [erros, setErros] = useState<Partial<RascunhoDoLink>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const nome = useRef<TextInput>(null);
  const duracao = useRef<TextInput>(null);
  const intervalo = useRef<TextInput>(null);
  const antecedenciaMinima = useRef<TextInput>(null);
  const dias = useRef<TextInput>(null);
  const { fechar, aviso } = useFecharComAviso(true, JSON.stringify(r) !== JSON.stringify(inicial), aoFechar);
  const exemplo = exemploDeHorarios(janelas, r);

  const mudar = (campo: keyof RascunhoDoLink, valor: string) => {
    setR((atual) => ({ ...atual, [campo]: valor }));
    setErros((atual) => ({ ...atual, [campo]: undefined }));
  };
  /** Ao sair do campo, só o erro dele. */
  const conferir = (campo: keyof RascunhoDoLink) => setErros((atual) => ({ ...atual, [campo]: linkDigitado(r).erros[campo] }));

  const doCampo = (campo: CampoComOpcoes) => ({
    campo, valor: r[campo], erro: erros[campo] ?? null, aoMudar: (v: string) => mudar(campo, v), aoSair: () => conferir(campo),
  });

  const salvar = async () => {
    const { corpo, erros: locais } = linkDigitado(r);
    setErros(locais);
    setErro(null);
    if (!corpo) {
      focarPrimeiroComErro(locais as Record<string, string>, [['nome', nome], ['duracao', duracao], ['intervalo', intervalo], ['antecedencia', antecedenciaMinima], ['dias', dias]]);
      return;
    }
    setSalvando(true);
    try {
      if (link) await alterarLinkDeReserva(link.id, { ...corpo, versao: link.versao });
      else await criarLinkDeReserva(corpo);
      avisar(link ? 'Link salvo.' : 'Link criado.', 'sucesso');
      aoSalvar();
    } catch (e) {
      if (codigoApi(e) === 'CONFLITO_EDICAO') {
        aoConflito();
        setErro('Este link mudou em outro lugar. O que você digitou continua aqui: salve de novo para ficar com ele.');
      } else {
        setErro(textoDoErro(e));
      }
      setSalvando(false);
    }
  };

  return (
    <Folha visivel titulo={link ? 'Editar link' : 'Novo link'} aoFechar={fechar} statusDoRodape={erro ? <MensagemErro texto={erro} /> : undefined} rodape={<>
      <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={fechar} />
      <Botao rotulo={link ? 'Salvar link' : 'Criar link'} carregando={salvando} aoTocar={() => void salvar()} />
    </>}>
      <Campo ref={nome} rotulo="Tipo de atendimento" placeholder="Avaliação inicial" valor={r.nome} erro={erros.nome ?? null} maxLength={60}
        aoMudar={(v) => mudar('nome', v)} onBlur={() => { if (r.nome) conferir('nome'); }} />
      <OpcoesOuNumero {...doCampo('duracao')} refDoNumero={duracao} />
      <OpcoesOuNumero {...doCampo('intervalo')} refDoNumero={intervalo} />
      <View style={estilos.par}>
        <View style={estilos.metade}><OpcoesOuNumero {...doCampo('antecedencia')} refDoNumero={antecedenciaMinima} /></View>
        <View style={estilos.metade}><OpcoesOuNumero {...doCampo('dias')} refDoNumero={dias} /></View>
      </View>
      <Campo rotulo="Local ou como vai ser (opcional)" placeholder="Estúdio, ou chamada de vídeo" valor={r.local} maxLength={120} aoMudar={(v) => mudar('local', v)} />
      {exemplo ? (
        <View role="status" aria-live="polite" style={[estilos.exemplo, { backgroundColor: cores.superficie2 }]}>
          <Texto variante="pequeno">{`Exemplo ${exemplo.dia}`}</Texto>
          <Texto numerico>{exemplo.horas.length ? exemplo.horas.join(' · ') : 'Nenhum horário: esta duração não cabe nos seus horários salvos.'}</Texto>
        </View>
      ) : null}
      {aviso}
    </Folha>
  );
}

/** As opções prontas do campo; "Outra" (ou um valor fora delas) abre o número. */
function OpcoesOuNumero({ campo, valor, erro, aoMudar, aoSair, refDoNumero }: {
  campo: CampoComOpcoes; valor: string; erro: string | null; aoMudar: (valor: string) => void; aoSair: () => void; refDoNumero: Ref<TextInput>;
}) {
  const { rotulo, opcoes: prontas, digitar, unidade } = CAMPOS[campo];
  const [pediuOutro, setPediuOutro] = useState(false);
  const outro = pediuOutro || !prontas.some((o) => o.valor === valor);
  const escolher = (v: string) => {
    setPediuOutro(v === OUTRO);
    if (v !== OUTRO) aoMudar(v);
  };
  const escolha = { rotulo, opcoes: prontas, valor: outro ? OUTRO : valor, aoMudar: escolher };
  return (
    <View style={estilos.grupo}>
      {campo === 'duracao' || campo === 'intervalo' ? <Escolha chips {...escolha} /> : <EscolhaSuspensa semBusca {...escolha} />}
      {outro ? (
        <View style={estilos.numero}>
          <Campo ref={refDoNumero} autoFocus={pediuOutro} rotulo={digitar} valor={valor} sufixo={unidade} erro={erro} numerico keyboardType="number-pad"
            inputMode="numeric" maxLength={3} aoMudar={aoMudar} onBlur={aoSair} />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  numero: { maxWidth: 240 },
  par: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  metade: { flexGrow: 1, flexBasis: 220 },
  exemplo: { gap: espaco(0.5), padding: espaco(1.5), borderRadius: RAIO_CONTROLE },
});
