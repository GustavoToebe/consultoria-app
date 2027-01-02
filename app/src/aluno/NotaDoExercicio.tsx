import { StickyNote, StickyNotePlus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';

import { contadorDaNota, NOTA_MAXIMA, normalizarNota, notaPertoDoLimite, validarNota } from '../dominio/notaDoExercicio';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { CampoQueCresce } from '../ui/CampoQueCresce';
import { MensagemDeErro } from '../ui/Campo';
import { useEmPrevia } from '../ui/emPrevia';
import { sobre } from '../ui/sobre';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { ESTREITO } from './PartesDaSerie';

/** O que a rota entrega para a nota do exercício (só a do aluno: a prévia do treinador não tem). */
export interface DadosDaNotaDoExercicio {
  /** A nota de hoje (deste exercício, versão e data); `null` = sem nota. */
  texto: string | null;
  /** Quando o treinador viu esta nota (mostra "Visto"); `null`/ausente = não viu ou a nota mudou depois. */
  vistaEm?: string | null;
  /** A nota da última vez desse exercício da biblioteca, de antes desta data; `null` se não há. */
  ultima: { data: string; texto: string } | null;
  /** Grava (texto já validado; `null` apaga). Problema volta como texto fixo, que nunca repete a nota. */
  salvar: (texto: string | null) => Promise<{ ok: true } | { ok: false; problema: string }>;
}

export const MOTIVO_NA_PREVIA = 'Na prévia nada é registrado.';
const ERRO_AO_GUARDAR = 'Não foi possível guardar a nota. Tente de novo.';

/**
 * "Nota" ao lado do "Descanso" (D5): abre o campo logo abaixo; com nota escrita vira "Nota ✓". Na prévia do treinador fica
 * desabilitado como o ✓ da série (`useEmPrevia`). Só desenho e toque: o estado (aberto) é de quem monta o exercício.
 */
export function BotaoDaNota({ nome, comNota, aberto, aoTocar }: { nome: string; comNota: boolean; aberto: boolean; aoTocar: () => void }) {
  const emPrevia = useEmPrevia();
  return (
    <Botao
      rotulo={comNota ? 'Nota ✓' : 'Nota'}
      rotuloAcessivel={`${aberto ? 'Fechar nota' : comNota ? 'Editar nota' : 'Adicionar nota'} de ${nome}`}
      Icone={comNota ? StickyNote : StickyNotePlus}
      tipo="secundario"
      cheio
      style={ESTREITO}
      desabilitado={emPrevia}
      motivo={emPrevia ? MOTIVO_NA_PREVIA : undefined}
      aoTocar={aoTocar}
    />
  );
}

/**
 * O campo da nota (aberto) ou a nota gravada em texto secundário (fechado; toque para editar). Salva no "Salvar", ao sair do campo e
 * ao desmontar (o "Próximo" troca de tela sem passar pelo blur no celular): nada digitado se perde. Em branco = apagar.
 * A nota da última vez fica apagada dentro do campo vazio ("Última vez: …"), do aparelho: funciona sem internet.
 */
export function PainelDaNota({ nota, aberto, aoAbrir, aoFechar }: {
  nota: DadosDaNotaDoExercicio;
  aberto: boolean;
  aoAbrir: () => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const [rascunho, setRascunho] = useState(nota.texto ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  // Abrir (pelo botão "Nota" ou pela nota gravada) parte sempre da nota de agora: a do aparelho pode chegar depois da montagem.
  const [abertoAntes, setAbertoAntes] = useState(aberto);
  if (aberto !== abertoAntes) {
    setAbertoAntes(aberto);
    if (aberto) {
      setRascunho(nota.texto ?? '');
      setErro(null);
    }
  }
  // O que falta gravar enquanto o campo está aberto. Fechar sem o blur (o "Nota" no celular, que não tira o teclado) ou sair
  // da tela grava o que foi digitado; quando o blur já gravou, o texto é o mesmo e nada sai de novo.
  const pendente = useRef<{ texto: string; salvar: DadosDaNotaDoExercicio['salvar']; gravado: string | null } | null>(null);
  useEffect(() => {
    if (aberto) pendente.current = { texto: rascunho, salvar: nota.salvar, gravado: nota.texto };
    else if (pendente.current) {
      gravarPendente(pendente.current);
      pendente.current = null;
    }
  });
  useEffect(() => () => gravarPendente(pendente.current), []);

  const abrir = () => aoAbrir();
  // O toque no "Salvar" também tira o foco do campo: a segunda chamada espera a primeira e nada sai em dobro.
  const emCurso = useRef(false);
  const sair = async () => {
    if (emCurso.current) return;
    const v = validarNota(rascunho);
    if (!v.valida) return setErro(v.problema);
    if (v.texto === nota.texto) return aoFechar();
    emCurso.current = true;
    setSalvando(true);
    const r = await nota.salvar(v.texto).catch(() => ({ ok: false as const, problema: ERRO_AO_GUARDAR }));
    emCurso.current = false;
    setSalvando(false);
    if (!r.ok) return setErro(r.problema);
    setErro(null);
    aoFechar();
  };

  if (aberto) {
    const ultima = nota.ultima ? `Última vez: ${nota.ultima.texto}` : undefined;
    const perto = notaPertoDoLimite(rascunho);
    return (
      <View style={estilos.painel}>
        <CampoQueCresce
          rotulo="Adicione uma nota sobre este exercício"
          valor={rascunho}
          aoMudar={(t) => { setRascunho(t); if (erro) setErro(null); }}
          linhas={2}
          maximoDeLinhas={6}
          maxLength={NOTA_MAXIMA}
          placeholder={ultima}
          autoFocus
          onBlur={() => void sair()}
          erro={erro}
        />
        <View style={estilos.rodape}>
          <Texto variante="pequeno" accessibilityLiveRegion="polite" style={estilos.aviso}>{salvando ? 'Guardando…' : 'Também salva ao sair do campo.'}</Texto>
          <Texto variante="pequeno" numerico cor={perto ? cores.atencao : undefined}
            accessibilityLabel={`${rascunho.length} de ${NOTA_MAXIMA} caracteres`}>
            {contadorDaNota(rascunho)}
          </Texto>
          <Botao rotulo="Salvar" rotuloAcessivel="Salvar nota" tipo="secundario" tamanho="pequeno" carregando={salvando}
            aoTocar={() => { void sair(); Keyboard.dismiss(); }} />
        </View>
      </View>
    );
  }
  const gravada = normalizarNota(nota.texto);
  if (!gravada) return erro ? <MensagemDeErro erro={erro} /> : null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Sua nota: ${gravada}${nota.vistaEm ? '. Vista pelo treinador' : ''}`}
      accessibilityHint="Toque para editar a nota"
      onPress={abrir} style={(estado) => [estilos.gravada, { backgroundColor: sobre(estado) ? cores.superficie3 : 'transparent' }]}>
      <Texto variante="suave" numerico>{gravada}</Texto>
      {nota.vistaEm ? <View style={estilos.visto}><Selo texto="Visto" tipo="sucesso" /></View> : null}
    </Pressable>
  );
}

/** Grava o rascunho pendente se ele mudou a nota (validado; em branco apaga). A falha deixa a nota do aparelho como estava. */
function gravarPendente(p: { texto: string; salvar: DadosDaNotaDoExercicio['salvar']; gravado: string | null } | null) {
  if (!p) return;
  const v = validarNota(p.texto);
  if (v.valida && v.texto !== p.gravado) void p.salvar(v.texto).catch(() => undefined);
}

const estilos = StyleSheet.create({
  painel: { gap: espaco(0.5) },
  rodape: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  aviso: { flex: 1, minWidth: 0 },
  // Recuo de 8 para o fundo do mouse em cima não colar no texto; a margem negativa mantém o texto na borda dos botões.
  gravada: { minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: RAIO_CONTROLE, paddingVertical: espaco(0.5), paddingHorizontal: espaco(1), marginHorizontal: -espaco(1) },
  visto: { flexDirection: 'row', paddingTop: espaco(0.5) },
});
