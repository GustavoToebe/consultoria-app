import { useState } from 'react';
import { StyleSheet } from 'react-native';

import type { SubstitutoComido, SubstitutoDieta } from '../../api/tipos';
import { textoDoSubstituto } from '../../dominio/substitutos';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { ItemDeLista } from '../../ui/ItemDeLista';

const mesmo = (a: SubstitutoDieta, b: SubstitutoComido | null) => !!b && a.nome === b.nome && a.quantidade === b.quantidade && a.unidade === b.unidade;

/**
 * "Comi o substituto": abre a folha com os substitutos do alimento (nome, quantidade e, com kcal visível, a kcal) e marca o
 * item com o escolhido. O que já foi marcado vem com "Marcado" ao lado. Na prévia fica desabilitado; o motivo aparece uma vez
 * só, no "Marcado hoje" (`PREVIA_NAO_MARCA`), e não embaixo de cada item.
 */
export function ComiOSubstituto({ nome, substitutos, comido, comKcal, previa, aoEscolher }: {
  nome: string; substitutos: SubstitutoDieta[]; comido: SubstitutoComido | null; comKcal: boolean; previa: boolean;
  aoEscolher: (s: SubstitutoDieta) => void;
}) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <Botao rotulo="Comi o substituto" rotuloAcessivel={`Comi o substituto de ${nome}`} tipo="secundario" tamanho="pequeno" style={estilos.botao}
        desabilitado={previa} aoTocar={() => setAberta(true)} />
      <Folha visivel={aberta} titulo="O que você comeu no lugar?" subtitulo={nome} aoFechar={() => setAberta(false)}>
        {substitutos.map((s, i) => (
          <ItemDeLista key={`${s.alimentoId ?? s.nome}-${i}`} titulo={textoDoSubstituto(s, comKcal)} numerico
            selo={mesmo(s, comido) ? { texto: 'Marcado', tipo: 'sucesso' } : undefined}
            aoTocar={() => { setAberta(false); aoEscolher(s); }} />
        ))}
      </Folha>
    </>
  );
}

// Sem ícone e no máximo a largura da coluna do nome: em 360 px o rótulo quebra em vez de empurrar a etiqueta da quantidade.
const estilos = StyleSheet.create({ botao: { maxWidth: '100%' } });
