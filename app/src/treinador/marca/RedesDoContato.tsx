import { Check, Pencil, Trash2 } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import type { RedeDaConsultoria } from '../../api/tipos';
import { NOME_DA_REDE, redesAdicionadas, redesDisponiveisParaAdicionar, rotuloCurto, type ValoresDasRedes } from '../../dominio/redesSociais';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { MenuAdicionarRede, QuadradoDaRede } from '../../ui/RedesSociais';
import { Texto } from '../../ui/Texto';

interface Props<R extends RedeDaConsultoria> {
  redesPermitidas: readonly R[];
  valores: ValoresDasRedes<R>;
  aoMudar: (valores: ValoresDasRedes<R>) => void;
  erros?: Partial<Record<R, string | undefined>>;
  /** Trocar o valor desta chave fecha as linhas em edição (depois de salvar ou cancelar, tudo volta à leitura). */
  versao: unknown;
}

const TEXTO_DO_CAMPO = '@usuário ou link';
const textoDoCampo = (rede: RedeDaConsultoria) => (rede === 'site' ? 'link' : TEXTO_DO_CAMPO);

/**
 * Redes do Contato (15/12, lote D de `docs/planos/configuracoes-tres-telas-15-12.md`): a linha de contato da ficha
 * (`LinhaDeDado`: a rede como rótulo, o quadrado e o valor) com "Editar" e "Remover" à direita, e o "Adicionar rede" do
 * editor (`MenuAdicionarRede`). "Editar" troca só aquela linha pelo campo, que fica na mesma posição; a rede recém-adicionada,
 * a vazia e a que voltou com erro da API já abrem em edição. Nada grava aqui: o valor vai para quem chama a cada tecla (a
 * prévia acompanha) e o "Salvar contato" manda tudo.
 */
export function RedesDoContato<R extends RedeDaConsultoria>({ redesPermitidas, valores, aoMudar, erros, versao }: Props<R>) {
  const { cores } = useTema();
  const adicionadas = redesAdicionadas(valores, redesPermitidas);
  const disponiveis = redesDisponiveisParaAdicionar(valores, redesPermitidas);
  const [editando, setEditando] = useState<{ versao: unknown; redes: ReadonlySet<R> }>({ versao, redes: new Set() });
  // Salvou ou cancelou (a versão mudou): todas voltam à leitura, sem efeito (o estado de antes é descartado na hora).
  const abertas = editando.versao === versao ? editando.redes : new Set<R>();
  const campos = useRef<Partial<Record<R, TextInput | null>>>({});
  const botoes = useRef<Partial<Record<R, View | null>>>({});
  const botao = useRef<View>(null);
  const emEdicao = (rede: R) => abertas.has(rede) || !(valores[rede] ?? '').trim() || !!erros?.[rede];

  const abrir = (rede: R) => {
    setEditando({ versao, redes: new Set(abertas).add(rede) });
    setTimeout(() => campos.current[rede]?.focus(), 0);
  };
  const fechar = (rede: R) => {
    const resto = new Set(abertas);
    resto.delete(rede);
    setEditando({ versao, redes: resto });
    if (Platform.OS === 'web') setTimeout(() => (botoes.current[rede] as unknown as HTMLElement | null)?.focus?.(), 0);
  };
  const adicionar = (rede: R) => {
    aoMudar({ ...valores, [rede]: '' });
    setEditando({ versao, redes: new Set(abertas).add(rede) });
    setTimeout(() => campos.current[rede]?.focus(), 0);
  };
  const remover = (rede: R) => {
    const resto = { ...valores };
    delete resto[rede];
    aoMudar(resto);
    if (Platform.OS === 'web') setTimeout(() => (botao.current as unknown as HTMLElement | null)?.focus?.(), 0);
  };

  return (
    <View style={estilos.redes}>
      {adicionadas.length ? (
        <ListaDeDados>
          {adicionadas.map((rede) => {
            const nome = NOME_DA_REDE[rede];
            const valor = (valores[rede] ?? '').trim();
            const remove = <IconeBotao Icone={Trash2} moldura compacto rotulo={`Remover ${nome}`} aoTocar={() => remover(rede)} />;
            if (emEdicao(rede)) {
              // A rede vazia não tem o "Pronto": a linha de leitura sem valor não diria nada.
              return (
                <LinhaEmEdicao key={rede} nome={nome}>
                  <View style={estilos.lugarDoQuadrado}><QuadradoDaRede marca={rede} pequeno /></View>
                  <View style={estilos.campo}>
                    <Campo ref={(no) => { campos.current[rede] = no; }} rotulo={nome} rotuloOculto rotuloAcessivel={`${nome}: ${textoDoCampo(rede)}`}
                      valor={valores[rede] ?? ''} aoMudar={(texto) => aoMudar({ ...valores, [rede]: texto })} erro={erros?.[rede]}
                      placeholder={rede === 'site' ? 'seusite.com.br' : TEXTO_DO_CAMPO} autoCapitalize="none" autoCorrect={false} spellCheck={false}
                      onSubmitEditing={valor && !erros?.[rede] ? () => fechar(rede) : undefined} />
                  </View>
                  <View style={estilos.acoes}>
                    {valor && !erros?.[rede] ? <IconeBotao Icone={Check} moldura compacto rotulo={`Pronto: ${nome}`} aoTocar={() => fechar(rede)} /> : null}
                    {remove}
                  </View>
                </LinhaEmEdicao>
              );
            }
            const visivel = rotuloCurto(rede, valor);
            return (
              <LinhaDeDado key={rede} rotulo={nome} valor={visivel}
                conteudo={(
                  <View style={estilos.valor}>
                    <QuadradoDaRede marca={rede} pequeno />
                    <Texto numberOfLines={1} style={[estilos.identificador, { color: cores.texto }]}>{visivel}</Texto>
                  </View>
                )}
                acoes={(
                  <>
                    <View ref={(no) => { botoes.current[rede] = no; }}>
                      <IconeBotao Icone={Pencil} moldura compacto rotulo={`Editar ${nome}`} aoTocar={() => abrir(rede)} />
                    </View>
                    {remove}
                  </>
                )} />
            );
          })}
        </ListaDeDados>
      ) : null}
      {disponiveis.length ? <MenuAdicionarRede botao={botao} redes={disponiveis} aoEscolher={adicionar} /> : null}
    </View>
  );
}

/** A linha em edição no lugar da de leitura: o nome em cima (o campo tem o nome completo), o quadrado, o campo e as ações. */
function LinhaEmEdicao({ nome, children }: { nome: string; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={[estilos.emEdicao, { borderBottomColor: cores.divisor }]}>
      <Texto variante="rotulo" aria-hidden>{nome}</Texto>
      <View style={estilos.linhaDoCampo}>{children}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  redes: { gap: espaco(1.5) },
  valor: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minWidth: 0 },
  identificador: { flexShrink: 1, fontFamily: fontes.semi },
  // A mesma folga da linha de leitura (8 em cima e embaixo) e o fio dela.
  emEdicao: { gap: espaco(0.5), paddingVertical: espaco(1), borderBottomWidth: 1 },
  linhaDoCampo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  lugarDoQuadrado: { height: ALVO_TOQUE, justifyContent: 'center' },
  campo: { flex: 1, minWidth: 0 },
  // O quadrado (32) e os botões (32 no alvo de 44) centrados na altura do campo (44).
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE },
});
