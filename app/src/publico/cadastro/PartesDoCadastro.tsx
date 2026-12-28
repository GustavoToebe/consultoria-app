import { UFS } from '@plataforma/web';
import { router } from 'expo-router';
import { ChevronLeft, FileText, Mail, MessageCircle } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, findNodeHandle, Platform, StyleSheet, View, type TextInput, type TextInputProps } from 'react-native';

import {
  LIMITES_DO_CADASTRO, PASSOS_DO_CADASTRO, QUEM_RECEBE_NO_CADASTRO, type PassoDoCadastro, type PedidoDeCadastro,
} from '../../dominio/cadastroDeTreinador';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { EscolhaEmFolha, type OpcaoDaFolha } from '../../ui/EscolhaEmFolha';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Texto } from '../../ui/Texto';
import { PassosDaInscricao } from '../inscricao/PassosDaInscricao';

const ALVO_DO_PASSO = 'passo-do-cadastro';

/**
 * Link para os termos ou a privacidade no meio da frase. Na web abre noutra aba: o cadastro não sai da tela (o digitado e o
 * código do link moram só nela). No celular entra na pilha por cima, e voltar devolve o cadastro como estava.
 */
export function LinkDeLeitura({ caminho, texto }: { caminho: '/termos-de-uso' | '/privacidade'; texto: string }) {
  const { cores } = useTema();
  const abrir = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(caminho, '_blank', 'noopener');
    else router.push(caminho);
  };
  return (
    <Texto variante="pequeno" accessibilityRole="link" onPress={abrir} style={[estilos.link, { color: cores.texto }]}>{texto}</Texto>
  );
}

/**
 * Topo de cada passo do cadastro, no molde da inscrição (`CabecalhoDaParte`): a barrinha dos 3 passos, o título (h2) com
 * "N de 3" e, do passo 2 em diante, o "Voltar". Ao trocar de passo (`aviso` muda) a tela rola até ele e o foco vai para ele:
 * quem usa teclado ou leitor de tela não fica num botão que sumiu. A barrinha usa a cor do texto (sem marca de consultoria
 * aqui), a mesma da ação principal das telas públicas.
 */
export function CabecalhoDoPasso({ passo, aviso, aoVoltar }: { passo: PassoDoCadastro; aviso: number; aoVoltar: () => void }) {
  const { cores } = useTema();
  const { rolarAte } = useRolagem();
  const inicio = useRef<View>(null);
  const nome = PASSOS_DO_CADASTRO[passo - 1];
  useEffect(() => {
    if (!aviso) return; // Na abertura da tela o foco fica onde o navegador o deixou.
    rolarAte([ALVO_DO_PASSO]);
    if (Platform.OS === 'web') (inicio.current as unknown as { focus?: (o?: { preventScroll?: boolean }) => void } | null)?.focus?.({ preventScroll: true });
    else {
      const no = findNodeHandle(inicio.current);
      if (no) AccessibilityInfo.setAccessibilityFocus(no);
    }
  }, [aviso, rolarAte]);
  return (
    <AlvoDeRolagem chave={ALVO_DO_PASSO} style={[estilos.topo, { borderBottomColor: cores.divisor }]}>
      <View ref={inicio} accessible tabIndex={-1} aria-label={`Passo ${passo} de 3: ${nome}`}>
        <PassosDaInscricao partes={PASSOS_DO_CADASTRO} atual={passo} cor={cores.texto} />
      </View>
      <View style={estilos.linhaDoTitulo}>
        <View style={estilos.titulo}>
          <Texto variante="subtitulo" nivel={2} style={estilos.textoDoTitulo}>{nome}</Texto>
          <Texto variante="suave" numerico aria-hidden>{`${passo} de 3`}</Texto>
        </View>
        {passo > 1 ? (
          <Botao rotulo="Voltar" rotuloAcessivel={`Voltar para ${PASSOS_DO_CADASTRO[passo - 2]}`} tipo="secundario" tamanho="pequeno" Icone={ChevronLeft}
            aoTocar={aoVoltar} />
        ) : null}
      </View>
    </AlvoDeRolagem>
  );
}

const OPCOES_UF: readonly OpcaoDaFolha<string | null>[] = UFS.map((uf) => ({ valor: uf as string, rotulo: uf as string }));

/** Os tokens de `autocomplete` do endereço, como no `ui/CamposDeEndereco` (o `as` pelo mesmo motivo: `address-*` não está no tipo do React Native). */
const AUTOCOMPLETE = Platform.select<Partial<Record<'logradouro' | 'complemento' | 'bairro' | 'cidade', string>>>({
  web: { logradouro: 'address-line1', complemento: 'address-line2', bairro: 'address-level3', cidade: 'address-level2' },
  default: { logradouro: 'street-address', cidade: 'off' },
}) as Record<string, TextInputProps['autoComplete']>;

/** Os campos do endereço (compartilhado entre o cadastro de treinador e o modal de dados faltantes). */
export type CampoDeEnderecoDoCadastro = 'cep' | 'logradouro' | 'numero' | 'complemento' | 'bairro' | 'cidade' | 'uf';

/** Os refs dos campos do endereço que recebem foco no erro (a UF é uma folha, sem ref). */
type RefsDoEndereco = Record<'cep' | 'logradouro' | 'numero' | 'complemento' | 'bairro' | 'cidade', RefObject<TextInput | null>>;

/**
 * Passo Endereço, na ordem do cadastro de Cliente da Central: CEP, rua, número, complemento (o único opcional), bairro, cidade
 * e UF. A busca do CEP (quem chama) preenche rua, bairro, cidade e UF; se falhar, `avisoDoCep` diz e tudo segue editável. Não é
 * o `ui/CamposDeEndereco`: aquele é o endereço opcional da ficha do aluno (bairro opcional, busca com login).
 */
export function EnderecoDoCadastro({ dados, mudar, mudarCep, erros, refs: { cep: refCep, logradouro: refLogradouro, numero: refNumero, complemento: refComplemento, bairro: refBairro, cidade: refCidade }, buscando, avisoDoCep }: {
  dados: Pick<PedidoDeCadastro, CampoDeEnderecoDoCadastro>;
  mudar: (campo: CampoDeEnderecoDoCadastro) => (valor: string) => void;
  mudarCep: (texto: string) => void;
  erros: Partial<Record<CampoDeEnderecoDoCadastro, string>>;
  refs: RefsDoEndereco;
  buscando: boolean;
  avisoDoCep: string | null;
}) {
  const { cores } = useTema();
  return (
    <>
      <Campo ref={refCep} rotulo="CEP" valor={dados.cep} aoMudar={mudarCep} erro={erros.cep} ajuda={buscando ? 'Buscando o endereço…' : avisoDoCep ?? undefined}
        keyboardType="number-pad" inputMode="numeric" autoComplete="postal-code" maxLength={LIMITES_DO_CADASTRO.cep} numerico />
      <Campo ref={refLogradouro} rotulo="Rua, avenida…" valor={dados.logradouro} aoMudar={mudar('logradouro')} erro={erros.logradouro}
        autoComplete={AUTOCOMPLETE.logradouro} maxLength={LIMITES_DO_CADASTRO.logradouro} />
      <View style={estilos.par}>
        <View style={estilos.estreito}>
          <Campo ref={refNumero} rotulo="Número" placeholder="ou s/n" valor={dados.numero} aoMudar={mudar('numero')} erro={erros.numero}
            maxLength={LIMITES_DO_CADASTRO.numero} />
        </View>
        <View style={estilos.largo}>
          <Campo ref={refComplemento} rotulo="Complemento (opcional)" valor={dados.complemento} aoMudar={mudar('complemento')} erro={erros.complemento}
            autoComplete={AUTOCOMPLETE.complemento} maxLength={LIMITES_DO_CADASTRO.complemento} />
        </View>
      </View>
      <Campo ref={refBairro} rotulo="Bairro" valor={dados.bairro} aoMudar={mudar('bairro')} erro={erros.bairro}
        autoComplete={AUTOCOMPLETE.bairro} maxLength={LIMITES_DO_CADASTRO.bairro} />
      <View style={estilos.par}>
        <View style={estilos.largo}>
          <Campo ref={refCidade} rotulo="Cidade" valor={dados.cidade} aoMudar={mudar('cidade')} erro={erros.cidade}
            autoComplete={AUTOCOMPLETE.cidade} maxLength={LIMITES_DO_CADASTRO.cidade} />
        </View>
        <View style={[estilos.estreito, estilos.uf]}>
          <EscolhaEmFolha<string | null> rotulo="UF" titulo="Escolha a UF" valor={dados.uf || null} opcoes={OPCOES_UF} aoMudar={(uf) => mudar('uf')(uf ?? '')}
            rotuloDoValor="—" rotuloEmCima style={erros.uf ? { borderColor: cores.perigo, borderWidth: 2 } : undefined} />
          {erros.uf ? <MensagemDeErro erro={erros.uf} /> : null}
        </View>
      </View>
    </>
  );
}

/** "Quem recebe e por onde": a mesma `ListaComIcones` dos Lembretes, com as frases do domínio. */
export function QuemRecebeNoCadastro() {
  return (
    <View style={estilos.quemRecebe}>
      <ListaComIcones titulo="Quem recebe e por onde" compacta
        itens={comIcones(QUEM_RECEBE_NO_CADASTRO, [Mail, MessageCircle, FileText] as const)} />
    </View>
  );
}

/** Uma área do passo (os campos), com o vão de campo do formulário. */
export function CamposDoPasso({ children }: { children: ReactNode }) {
  return <View style={estilos.campos}>{children}</View>;
}

const estilos = StyleSheet.create({
  link: { textDecorationLine: 'underline', fontFamily: fontes.semi },
  topo: { gap: espaco(1.5), borderBottomWidth: 1, paddingBottom: espaco(1.5) },
  linhaDoTitulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: espaco(1), minHeight: 36 },
  titulo: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1), flexShrink: 1 },
  textoDoTitulo: { fontSize: 20, lineHeight: 26 },
  campos: { gap: espaco(2) },
  quemRecebe: { paddingHorizontal: espaco(0.5) },
  // Número e UF são curtos: ficam ao lado do complemento e da cidade, com o topo alinhado (o erro de um não estica o outro).
  par: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  estreito: { flexBasis: 96, flexGrow: 0, flexShrink: 0 },
  largo: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  uf: { gap: espaco(0.5) },
});
