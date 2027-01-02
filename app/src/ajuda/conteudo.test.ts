import { PROTOCOLOS } from '../dominio/cardio';
import { blocosDoTexto, idDoTopico, semMarcacao } from './blocos';
import { GUIAS, SECAO_CARDIO_E_HIIT, secoesDoGuia, textoDoItem } from './conteudo';

describe('seção Cardio e HIIT', () => {
  it('traz cada protocolo com o mesmo texto do ⓘ do editor (o conteudo.ts não importa nada, então o teste amarra)', () => {
    const secao = GUIAS.treinador.secoes.find((s) => s.id === SECAO_CARDIO_E_HIIT);
    expect(secao?.titulo).toBe('Cardio e HIIT');
    for (const p of PROTOCOLOS) {
      const item = secao?.itens.find((i) => i.titulo === p.rotulo);
      expect(item?.texto.startsWith(p.definicao)).toBe(true);
    }
  });

  it('os guias explicam a folha "Escolher cardio", os blocos, o all-out e o timer do aluno, sem calcular nada de saúde', () => {
    const treinador = textoDoGuia('treinador');
    for (const termo of ['Escolher cardio', 'Cardio · Escada', 'cardio manual', '+ Novo bloco de cardio', 'all-out', 'Timer do aluno']) expect(treinador).toContain(termo);
    const aluno = textoDoGuia('aluno');
    for (const termo of ['em tela cheia', 'Intervalo 3 de 10', 'all-out', 'marcar como feito', 'O tempo continua contando']) expect(aluno).toContain(termo);
    // O cardio não tem mais a série de antes ("tempo de esforço", "a quantidade" do cardio).
    expect(treinador).not.toMatch(/tempo de esforço|no cardio, a quantidade/);
  });

  it('os guias explicam o registro, o histórico e a imagem do cardio, sem prometer batimento nem calorias (D15)', () => {
    const aluno = textoDoGuia('aluno');
    for (const termo of ['Registrar o que fiz', 'Outro cardio', 'Já fiz', 'Cardio em andamento', 'Hoje teve', 'transparente']) expect(aluno).toContain(termo);
    expect(textoDoGuia('treinador')).toContain('Por conta própria');
    for (const publico of ['treinador', 'aluno'] as const) {
      const doCardio = GUIAS[publico].secoes.flatMap((s) => s.itens).filter((i) => /cardio/i.test(i.titulo)).map((i) => i.texto).join('\n');
      expect(doCardio).not.toMatch(/batimento|caloria/i);
    }
  });
});

/** Todo o texto de um guia, num bloco só, para procurar termos. */
const textoDoGuia = (publico: 'treinador' | 'aluno') => {
  const g = GUIAS[publico];
  return [
    g.introducao,
    ...[...g.primeirosPassos, ...g.tutorial, ...g.passeio].flatMap((p) => [p.titulo, p.texto]),
    // Sem a marcação (`blocos.ts`): o negrito e os passos não mudam o que o guia diz.
    ...g.secoes.flatMap((s) => [s.titulo, ...s.itens.flatMap((i) => [i.titulo, semMarcacao(i.texto)])]),
    ...g.perguntas.flatMap((p) => [p.pergunta, p.resposta]),
  ].join('\n');
};

describe('textos da ajuda', () => {
  it('não citam nomes do contrato anterior de séries', () => {
    for (const publico of ['treinador', 'aluno'] as const) {
      const texto = textoDoGuia(publico);
      expect(texto).not.toMatch(/Só técnica/);
      expect(texto).not.toMatch(/juntoComAnterior/);
      expect(texto).not.toMatch(/intensidade/i);
      expect(texto).not.toMatch(/Fazer junto com o anterior/);
    }
  });

  it('o guia do treinador cobre o contrato novo: tipo, técnica na série, carga e esforço, grupos e cardio', () => {
    const itens = GUIAS.treinador.secoes.flatMap((s) => s.itens.map((i) => i.titulo));
    for (const titulo of ['Metodologia e tipos de série', 'Séries', 'Carga e esforço', 'Back off', 'Técnicas dentro da série', 'Grupos de exercícios', 'Cardio']) {
      expect(itens).toContain(titulo);
    }
    const texto = textoDoGuia('treinador');
    expect(texto).toContain('RIR 0 significa até a falha');
    expect(texto).toContain('nunca os dois');
    expect(texto).not.toMatch(/abaixo da referência|acima da anterior|mesma carga da/i);
  });

  it('os guias usam os rótulos novos e explicam a ordem de renovar a pasta', () => {
    const treinador = textoDoGuia('treinador');
    expect(treinador).toContain('Observação desta série');
    expect(treinador).not.toMatch(/alvo extra/i);
    expect(treinador).toContain('Finalizar não publica nada');
    expect(treinador).toContain('para um novo período, renove a pasta');
    const aluno = textoDoGuia('aluno');
    expect(aluno).toContain('"Último registro"');
    expect(aluno).not.toMatch(/alvo extra/i);
    expect(aluno).toContain('80% da WS registrada nesta sessão');
  });

  it('o guia do aluno explica RIR 0, grupos, descanso depois do grupo e cardio', () => {
    const itens = GUIAS.aluno.secoes.flatMap((s) => s.itens.map((i) => i.titulo));
    for (const titulo of ['Tipos de série', 'Carga, esforço e repetições', 'Técnicas na série', 'Grupos de exercícios', 'Cardio']) {
      expect(itens).toContain(titulo);
    }
    const texto = textoDoGuia('aluno');
    expect(texto).toContain('RIR 0 aparece como "até a falha"');
    expect(texto).toContain('cada série mantém o próprio descanso');
  });

  it('nenhum guia cita a barra superior nem "Todas as telas", que saíram (guia de 11/11)', () => {
    // Tudo o que a Ajuda, o tutorial, o passeio e o PDF mostram, inclusive o que só sai no PDF.
    const tudo = JSON.stringify(GUIAS);
    expect(tudo).not.toMatch(/Todas as telas|barra superior|barra de topo|canto superior direito/i);
    const passeio = GUIAS.treinador.passeio.map((p) => p.alvo);
    expect(passeio).toEqual(expect.arrayContaining(['menu:busca', 'menu:conta']));
  });

  it('cada seção tem um id ASCII, único no guia (índice, rolagem e vídeos)', () => {
    for (const g of Object.values(GUIAS)) {
      const ids = g.secoes.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('os guias do treinador e do aluno explicam Overtraining Pay, homologação, abatimento automático e pagamento no app', () => {
    const treinador = textoDoGuia('treinador');
    expect(treinador).toContain('Overtraining Pay');
    expect(treinador).toContain('Homologação e Conta de Repasse');
    expect(treinador).toContain('R$ 5,00');
    expect(treinador).toContain('abatimento automático pelo Split');
    const aluno = textoDoGuia('aluno');
    expect(aluno).toContain('Overtraining Pay');
    expect(aluno).toContain('Pix na hora, pelo QR Code');
    expect(aluno).not.toContain('QR Code Pix imediato');
    expect(aluno).not.toContain('até 12x');
  });

  it('nenhum item fica sem título ou sem texto', () => {
    for (const g of Object.values(GUIAS)) {
      for (const s of g.secoes) for (const i of s.itens) expect(i.titulo.trim() && i.texto.trim()).toBeTruthy();
    }
  });

  it('todo assunto tem tópico, e o tópico tem âncora única no assunto e ao menos um bloco (artigo da Ajuda)', () => {
    for (const g of Object.values(GUIAS)) {
      for (const s of g.secoes) {
        expect({ secao: s.id, topicos: s.itens.length > 0 }).toEqual({ secao: s.id, topicos: true });
        const ids = s.itens.map((i) => idDoTopico(i.titulo));
        expect({ secao: s.id, repetidos: ids.filter((id, n) => ids.indexOf(id) !== n) }).toEqual({ secao: s.id, repetidos: [] });
        for (const i of s.itens) expect({ topico: `${s.id}#${idDoTopico(i.titulo)}`, vazio: blocosDoTexto(i.texto).length === 0 }).toEqual({ topico: `${s.id}#${idDoTopico(i.titulo)}`, vazio: false });
      }
      const perguntas = g.perguntas.map((p) => idDoTopico(p.pergunta));
      expect(new Set(perguntas).size).toBe(perguntas.length);
    }
  });
});

describe('frase do ciclo no guia', () => {
  const itemDoSexo = GUIAS.treinador.secoes.flatMap((s) => s.itens).find((i) => i.titulo === 'Pergunta de sexo');

  it('o guia do treinador tem a frase, e a tela a tira com o ciclo desligado', () => {
    expect(itemDoSexo?.texto).toContain('desliga o acompanhamento do ciclo');
    expect(textoDoItem(itemDoSexo?.texto ?? '', true)).toBe(itemDoSexo?.texto);
    const sem = textoDoItem(itemDoSexo?.texto ?? '', false);
    expect(sem).not.toMatch(/ciclo/i);
    expect(sem.endsWith('Aplicar pede a permissão de alterar o aluno.')).toBe(true);
  });

  it('o guia do aluno fala do lembrete diário, e a tela tira a frase com o ciclo desligado', () => {
    const avisos = GUIAS.aluno.secoes.flatMap((s) => s.itens).find((i) => i.titulo === 'Avisos no celular');
    expect(avisos?.texto).toContain('Lembrete diário de registro');
    expect(textoDoItem(avisos?.texto ?? '', false)).not.toMatch(/ciclo|registr/i);
  });

  it('o assunto do ciclo só aparece para quem pode usar', () => {
    const titulos = (ciclo: boolean) => secoesDoGuia(GUIAS.aluno, true, true, true, true, true, true, { ciclo }).flatMap((s) => s.itens.map((i) => i.titulo));
    expect(titulos(true)).toContain('Ciclo menstrual');
    expect(titulos(false)).not.toContain('Ciclo menstrual');
  });

  it('texto sem a frase não muda', () => {
    expect(textoDoItem('Outro texto.', false)).toBe('Outro texto.');
  });
});

/** Os recursos opcionais que têm seção própria (não só tópicos dentro de outra). */
const TODOS = { whatsappConversas: true };

describe('seção das Mensagens (WhatsApp)', () => {
  it('some inteira com a chave desligada, e só existe no guia do treinador', () => {
    const titulos = (ligada?: boolean) => secoesDoGuia(GUIAS.treinador, true, true, true, true, true, true, { whatsappConversas: ligada }).map((s) => s.titulo);
    expect(titulos(true)).toContain('Mensagens (WhatsApp)');
    expect(titulos()).not.toContain('Mensagens (WhatsApp)');
    expect(GUIAS.aluno.secoes.some((s) => s.id === 'mensagens')).toBe(false);
  });
});

describe('seções do retorno imediato', () => {
  it('só aparecem com a chave ligada, nos dois guias', () => {
    for (const guia of [GUIAS.treinador, GUIAS.aluno]) {
      const ligada = secoesDoGuia(guia, true, true, true, true, true, true, TODOS).map((s) => s.titulo);
      const desligada = secoesDoGuia(guia, false, true, true, true, true, true, TODOS).map((s) => s.titulo);
      const doRetorno = guia.secoes.filter((s) => s.soComRetorno).map((s) => s.titulo);
      expect(doRetorno).toHaveLength(1);
      expect(ligada).toEqual(guia.secoes.map((s) => s.titulo));
      expect(desligada).not.toContain(doRetorno[0]);
      expect(desligada).toHaveLength(guia.secoes.length - 1);
    }
  });
});

describe('seção da página pública da vitrine', () => {
  it('só aparece com a chave da loja ligada, e só no guia do treinador', () => {
    const daLoja = GUIAS.treinador.secoes.filter((s) => s.soComLoja).map((s) => s.titulo);
    expect(daLoja).toHaveLength(1);
    expect(GUIAS.aluno.secoes.filter((s) => s.soComLoja)).toHaveLength(0);
    expect(secoesDoGuia(GUIAS.treinador, true, true, true, true).map((s) => s.titulo)).toContain(daLoja[0]);
    expect(secoesDoGuia(GUIAS.treinador, true, true).map((s) => s.titulo)).not.toContain(daLoja[0]);
  });
});

describe('seção da vitrine de consultorias', () => {
  it('só aparece com a chave ligada, e só no guia do treinador', () => {
    const titulos = (ligada?: boolean) => secoesDoGuia(GUIAS.treinador, true, true, true, true, true, ligada).map((s) => s.titulo);
    expect(titulos(true)).toContain('Vitrine de consultorias');
    expect(titulos()).not.toContain('Vitrine de consultorias');
    expect(GUIAS.aluno.secoes.some((s) => s.soComMarketplace)).toBe(false);
  });
});

describe('seções da vitrine', () => {
  it('só aparecem com a chave ligada, nos dois guias', () => {
    for (const guia of [GUIAS.treinador, GUIAS.aluno]) {
      const ligada = secoesDoGuia(guia, true, true, true, true, true, true, TODOS).map((s) => s.titulo);
      const desligada = secoesDoGuia(guia, true, false, true, true, true, true, TODOS).map((s) => s.titulo);
      const daVitrine = guia.secoes.filter((s) => s.soComVitrine).map((s) => s.titulo);
      expect(daVitrine).toHaveLength(1);
      expect(ligada).toEqual(guia.secoes.map((s) => s.titulo));
      expect(desligada).not.toContain(daVitrine[0]);
      expect(desligada).toHaveLength(guia.secoes.length - 1);
    }
  });
});

describe('seção do assistente de IA', () => {
  it('só aparece com a chave ligada, e só no guia do treinador', () => {
    const titulos = (ligado?: boolean) => secoesDoGuia(GUIAS.treinador, true, true, true, true, ligado).map((s) => s.titulo);
    expect(titulos(true)).toContain('Assistente de IA');
    expect(titulos()).not.toContain('Assistente de IA');
    expect(GUIAS.aluno.secoes.some((s) => s.soComAgente)).toBe(false);
  });
});

describe('seções dos contratos', () => {
  it('só aparecem com a chave ligada, uma em cada guia', () => {
    for (const guia of [GUIAS.treinador, GUIAS.aluno]) {
      const ligada = secoesDoGuia(guia, true, true, true, true, true, true, TODOS).map((s) => s.titulo);
      const desligada = secoesDoGuia(guia, true, true, true, false, true, true, TODOS).map((s) => s.titulo);
      const dosContratos = guia.secoes.filter((s) => s.soComContratos).map((s) => s.titulo);
      expect(dosContratos).toHaveLength(1);
      expect(ligada).toEqual(guia.secoes.map((s) => s.titulo));
      expect(desligada).not.toContain(dosContratos[0]);
      expect(desligada).toHaveLength(guia.secoes.length - 1);
    }
  });
});
