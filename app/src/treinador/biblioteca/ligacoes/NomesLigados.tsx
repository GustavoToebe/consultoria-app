import type { NomeLigado } from '../../../api/tipos';
import { dataHoraParaTela } from '../../../dominio/formatos';
import { chaveDaLigacao, ondeEsta } from '../../../dominio/ligarExercicios';
import { Botao } from '../../../ui/Botao';
import { Cartao } from '../../../ui/Cartao';
import { LinhaDaLista, ListaDeLinhas } from '../../../ui/LinhaDaLista';

export const chaveDoLigado = (l: NomeLigado) => `${chaveDaLigacao(l)}:${l.exercicioId}`;

/** O que já foi ligado, do mais novo ao mais antigo. Desfazer é na hora: dá para ligar de novo. */
export function NomesLigados({ ligados, desfazendo, ocupado, aoDesfazer }: {
  ligados: readonly NomeLigado[];
  desfazendo: string | null;
  ocupado: boolean;
  aoDesfazer: (l: NomeLigado) => void;
}) {
  return (
    <Cartao titulo="Ligados à biblioteca" descricao="Desfazer não apaga nenhum treino registrado, mas quem estiver com um desses treinos aberto no editor precisa recarregar e perde o que não salvou.">
      {/* shortcut: desenha todos; paginar se uma consultoria passar de umas 300 ligações. */}
      <ListaDeLinhas divisorias>
        {ligados.map((l) => (
          <LinhaDaLista key={chaveDoLigado(l)} titulo={l.nome} descricao={`→ ${l.exercicioNome}`}
            metadados={[l.cardio ? 'Cardio' : '', ondeEsta(l), `ligado em ${dataHoraParaTela(l.ligadoEm)}`].filter(Boolean).join(' · ')}
            acoes={<Botao rotulo="Desfazer" rotuloAcessivel={`Desfazer a ligação de ${l.nome} com ${l.exercicioNome}`} tipo="secundario" tamanho="pequeno"
              carregando={desfazendo === chaveDoLigado(l)} desabilitado={ocupado} aoTocar={() => aoDesfazer(l)} />} />
        ))}
      </ListaDeLinhas>
    </Cartao>
  );
}
