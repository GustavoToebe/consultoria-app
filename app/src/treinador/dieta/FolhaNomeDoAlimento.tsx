import { RotateCcw } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { erroDoNomeDeExibicao, NOME_DO_ITEM_MAXIMO } from '../../dominio/nomeDoAlimento';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';

/**
 * "Alterar nome de exibição" do ⋯ do alimento (D2, 14/12): o nome que o aluno vê na dieta e no PDF, sem soltar o item da
 * biblioteca (o `alimentoId`, os fatores, o grupo e os valores ficam). Diferente das folhas do Simples, o texto é um rascunho
 * local: só "Salvar nome" grava, para o nome vazio nunca chegar ao plano. "Restaurar nome da biblioteca" põe o original no
 * campo (falta salvar), e só aparece quando a biblioteca está carregada e o nome do campo difere dela.
 */
export function FolhaNomeDoAlimento({ nomeAtual, nomeDaBiblioteca, aoSalvar, aoFechar }: {
  nomeAtual: string;
  /** Nulo quando a biblioteca não está carregada: sem a linha de apoio nem o "Restaurar". */
  nomeDaBiblioteca: string | null;
  aoSalvar: (nome: string) => void;
  aoFechar: () => void;
}) {
  const [texto, setTexto] = useState(nomeAtual);
  const erro = erroDoNomeDeExibicao(texto);
  const salvar = () => {
    if (erro) return;
    // Sem mudança, só fecha: o rascunho não fica marcado como alterado.
    if (texto.trim() !== nomeAtual.trim()) aoSalvar(texto);
    aoFechar();
  };
  const podeRestaurar = nomeDaBiblioteca !== null && texto.trim() !== nomeDaBiblioteca.trim();
  return (
    <Folha visivel titulo="Nome de exibição" aoFechar={aoFechar} largura={LARGURA_FOLHA}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
        <Botao rotulo="Salvar nome" aoTocar={salvar} desabilitado={erro !== null} motivo={erro ?? undefined} />
      </>}>
      <View style={estilos.corpo}>
        <Texto variante="suave">É o nome que o aluno vê na dieta e no PDF. O alimento continua o da biblioteca: quantidade, valores e fatores não mudam.</Texto>
        <View style={estilos.campo}>
          <Campo rotulo="Nome de exibição" valor={texto} aoMudar={setTexto} erro={erro} maxLength={NOME_DO_ITEM_MAXIMO}
            autoFocus returnKeyType="done" onSubmitEditing={salvar} />
          {nomeDaBiblioteca !== null ? <Texto variante="pequeno" cor="suave">{`Na biblioteca: ${nomeDaBiblioteca}`}</Texto> : null}
        </View>
        {podeRestaurar ? (
          <View style={estilos.restaurar}>
            <Botao rotulo="Restaurar nome da biblioteca" tipo="secundario" Icone={RotateCcw} aoTocar={() => setTexto(nomeDaBiblioteca)} />
          </View>
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  campo: { gap: espaco(0.75) },
  restaurar: { alignItems: 'flex-start' },
});
