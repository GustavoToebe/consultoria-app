import type { CardioDoTreinador, ItemDeAtividade } from '../api/tipos';
import {
  ABAS_DA_FICHA, abaDaUrl, abaParaEditar, abaParaPasta, abasVisiveis, avisoDeLesoes, blocosDaAba, blocoVisivel, destinoDoEvento,
  gruposDoCardio, linhaDoCardio, mostraMobilidade, textoDoEvento, ultimoPeso, type ContextoDaFicha,
} from './fichaDoAluno';

const contexto = (permissoes: string[], extra: Partial<Omit<ContextoDaFicha, 'pode'>> = {}): ContextoDaFicha => ({
  pode: (c) => permissoes.includes(c), pagamentosHabilitados: false, retornoHabilitado: false, ...extra,
});
const TUDO = ['ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'ATUALIZACAO_LER', 'REGISTRO_LER', 'TREINO_LER', 'ANAMNESE_LER', 'FINANCEIRO_LER'];

describe('abas da ficha', () => {
  it('as sete abas, na ordem, com rótulo', () => {
    expect(ABAS_DA_FICHA.map((a) => a.valor)).toEqual(['resumo', 'planos', 'acompanhamento', 'evolucao', 'exames', 'contratos', 'ficha']);
    expect(ABAS_DA_FICHA.map((a) => a.rotulo)).toEqual(['Resumo', 'Planos', 'Acompanhamento', 'Evolução', 'Exames', 'Contratos', 'Ficha do aluno']);
  });

  it('só com ALUNO_LER: Resumo, Planos e Ficha (Acompanhamento e Evolução somem sem bloco permitido)', () => {
    expect(abasVisiveis(contexto(['ALUNO_LER']))).toEqual(['resumo', 'planos', 'ficha']);
  });

  it('REGISTRO_LER abre Acompanhamento e Evolução (frequência e progresso)', () => {
    const c = contexto(['ALUNO_LER', 'REGISTRO_LER']);
    expect(abasVisiveis(c)).toEqual(['resumo', 'planos', 'acompanhamento', 'evolucao', 'ficha']);
    expect(blocosDaAba('acompanhamento', c)).toEqual(['frequencia', 'cardio', 'trocasDeExercicio']);
    expect(blocosDaAba('evolucao', c)).toEqual(['progresso']);
  });

  it('ALUNO_SENSIVEL_LER sozinho abre Evolução (peso e avaliação física), mas não Acompanhamento', () => {
    const c = contexto(['ALUNO_LER', 'ALUNO_SENSIVEL_LER']);
    expect(abasVisiveis(c)).toEqual(['resumo', 'planos', 'evolucao', 'ficha']);
    expect(blocosDaAba('evolucao', c)).toEqual(['peso', 'avaliacaoFisica']);
  });

  it('evolução das respostas (Acompanhamento) pede ATUALIZACAO_LER e ALUNO_SENSIVEL_LER; as fotos (Evolução), as mesmas', () => {
    const c = contexto(['ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'ATUALIZACAO_LER']);
    expect(abasVisiveis(c)).toContain('acompanhamento');
    expect(blocosDaAba('acompanhamento', c)).toEqual(['evolucaoDasRespostas']);
    expect(blocoVisivel('fotos', c)).toBe(true);
    expect(blocoVisivel('fotos', contexto(['ALUNO_LER', 'ATUALIZACAO_LER']))).toBe(false);
  });

  it('a linha da mobilidade (dentro do resumo de frequência) e a água pedem TREINO_LER e ALUNO_SENSIVEL_LER além de REGISTRO_LER', () => {
    expect(mostraMobilidade(contexto(['REGISTRO_LER']))).toBe(false);
    expect(mostraMobilidade(contexto(['REGISTRO_LER', 'TREINO_LER']))).toBe(true);
    expect(mostraMobilidade(contexto(['TREINO_LER']))).toBe(false);
    expect(blocoVisivel('agua', contexto(['REGISTRO_LER']))).toBe(false);
    expect(blocoVisivel('agua', contexto(['REGISTRO_LER', 'ALUNO_SENSIVEL_LER']))).toBe(true);
  });

  it('treinos concluídos e recordes da semana só com o retorno habilitado e REGISTRO_LER', () => {
    expect(blocoVisivel('treinosConcluidos', contexto(['REGISTRO_LER']))).toBe(false);
    expect(blocoVisivel('treinosConcluidos', contexto(['REGISTRO_LER'], { retornoHabilitado: true }))).toBe(true);
    expect(blocoVisivel('recordesDaSemana', contexto([], { retornoHabilitado: true }))).toBe(false);
    expect(blocoVisivel('recordesDaSemana', contexto(['REGISTRO_LER'], { retornoHabilitado: true }))).toBe(true);
    // A troca de exercício não depende do retorno.
    expect(blocoVisivel('trocasDeExercicio', contexto(['REGISTRO_LER']))).toBe(true);
    expect(blocoVisivel('trocasDeExercicio', contexto([]))).toBe(false);
  });

  it('plano contratado pede o financeiro ligado e FINANCEIRO_LER; anamnese e lesões, as sensíveis; a Ficha nunca some', () => {
    expect(blocoVisivel('planoContratado', contexto(['FINANCEIRO_LER']))).toBe(false);
    expect(blocoVisivel('planoContratado', contexto([], { pagamentosHabilitados: true }))).toBe(false);
    expect(blocoVisivel('planoContratado', contexto(['FINANCEIRO_LER'], { pagamentosHabilitados: true }))).toBe(true);
    expect(blocoVisivel('anamnese', contexto(['ANAMNESE_LER']))).toBe(false);
    expect(blocoVisivel('anamnese', contexto(['ANAMNESE_LER', 'ALUNO_SENSIVEL_LER']))).toBe(true);
    expect(blocoVisivel('lesoes', contexto([]))).toBe(false);
    expect(blocoVisivel('lesoes', contexto(['ALUNO_SENSIVEL_LER']))).toBe(true);
    expect(blocosDaAba('ficha', contexto([]))).toEqual(['dadosDoAluno', 'acessoAoApp', 'prazoDeAcesso']);
    expect(abasVisiveis(contexto([]))).toEqual(['resumo', 'planos', 'ficha']);
  });

  it('contratos pedem a chave ligada e CONTRATO_LER, na aba própria Contratos (fora da aba Ficha)', () => {
    expect(blocoVisivel('contratos', contexto(['CONTRATO_LER']))).toBe(false);
    expect(blocoVisivel('contratos', contexto([], { contratosHabilitados: true }))).toBe(false);
    expect(blocoVisivel('contratos', contexto(['CONTRATO_LER'], { contratosHabilitados: true }))).toBe(true);
    expect(blocoVisivel('contratos', contexto(['CONTRATO_LER'], { contratosHabilitados: false }))).toBe(false);
    const c = contexto([...TUDO, 'CONTRATO_LER'], { pagamentosHabilitados: true, contratosHabilitados: true });
    expect(blocosDaAba('contratos', c)).toEqual(['contratos']);
    expect(blocosDaAba('ficha', c)).toEqual(['dadosDoAluno', 'acessoAoApp', 'prazoDeAcesso', 'planoContratado', 'anamnese', 'lesoes']);
    expect(abasVisiveis(c)).toContain('contratos');
    // Não depende do financeiro: o contrato do aluno existe sem plano contratado.
    expect(blocosDaAba('contratos', contexto(['CONTRATO_LER'], { contratosHabilitados: true }))).toEqual(['contratos']);
  });

  it('com tudo liberado as cinco abas aparecem e cada bloco cai na aba da decisão 1', () => {
    const c = contexto(TUDO, { pagamentosHabilitados: true, retornoHabilitado: true });
    expect(abasVisiveis(c)).toEqual(['resumo', 'planos', 'acompanhamento', 'evolucao', 'ficha']);
    expect(blocosDaAba('planos', c)).toEqual(['pastas']);
    expect(blocosDaAba('acompanhamento', c)).toEqual(['frequencia', 'agua', 'treinosConcluidos', 'cardio', 'recordesDaSemana', 'trocasDeExercicio', 'evolucaoDasRespostas']);
    expect(blocosDaAba('evolucao', c)).toEqual(['peso', 'avaliacaoFisica', 'progresso', 'fotos']);
    expect(blocosDaAba('ficha', c)).toEqual(['dadosDoAluno', 'acessoAoApp', 'prazoDeAcesso', 'planoContratado', 'anamnese', 'lesoes']);
  });
});

describe('aba Exames (V169)', () => {
  it('só com EXAME_LER e o dado sensível: o auxiliar sem a permissão não vê a aba', () => {
    expect(abasVisiveis(contexto(TUDO))).not.toContain('exames');
    expect(abasVisiveis(contexto([...TUDO, 'EXAME_LER']))).toContain('exames');
    expect(abasVisiveis(contexto(['ALUNO_LER', 'EXAME_LER']))).not.toContain('exames');
    expect(blocosDaAba('exames', contexto([...TUDO, 'EXAME_LER']))).toEqual(['exames']);
    expect(blocoVisivel('exames', contexto(['ALUNO_LER', 'ALUNO_SENSIVEL_LER']))).toBe(false);
  });

  it('?aba=exames abre a aba para quem a vê e o Resumo para quem não vê', () => {
    const vendo = abasVisiveis(contexto([...TUDO, 'EXAME_LER']));
    expect(abaDaUrl('exames', vendo)).toBe('exames');
    expect(abaDaUrl('exames', abasVisiveis(contexto(TUDO)))).toBe('resumo');
  });
});

describe('endereço da ficha', () => {
  it('?aba= valor válido abre a aba; inválido, de lista ou ausente abre o Resumo', () => {
    expect(abaDaUrl('evolucao')).toBe('evolucao');
    expect(abaDaUrl('ficha')).toBe('ficha');
    expect(abaDaUrl('qualquer')).toBe('resumo');
    expect(abaDaUrl('')).toBe('resumo');
    expect(abaDaUrl(undefined)).toBe('resumo');
    expect(abaDaUrl(['planos', 'ficha'])).toBe('planos');
    expect(abaDaUrl([])).toBe('resumo');
  });

  it('com as abas permitidas, aba que o perfil não vê abre o Resumo', () => {
    const permitidas = abasVisiveis(contexto(['ALUNO_LER']));
    expect(abaDaUrl('evolucao', permitidas)).toBe('resumo');
    expect(abaDaUrl('planos', permitidas)).toBe('planos');
  });

  it('?pastaId= leva aos Planos e ?editar=1 à Ficha; o resto não diz nada', () => {
    expect(abaParaPasta('p1')).toBe('planos');
    expect(abaParaPasta(['p1'])).toBe('planos');
    expect(abaParaPasta('')).toBeNull();
    expect(abaParaPasta(undefined)).toBeNull();
    expect(abaParaEditar('1')).toBe('ficha');
    expect(abaParaEditar(['1'])).toBe('ficha');
    expect(abaParaEditar('0')).toBeNull();
    expect(abaParaEditar('true')).toBeNull();
    expect(abaParaEditar(undefined)).toBeNull();
  });
});

describe('atividade recente', () => {
  const item = (parcial: Partial<ItemDeAtividade>): ItemDeAtividade =>
    ({ tipo: 'TREINO_CONCLUIDO', titulo: 'Treino concluído', quando: '2026-11-10T12:00:00Z', destino: null, ...parcial });

  it('o texto é o título fixo da API; sem título, o do tipo; tipo novo ganha um genérico', () => {
    expect(textoDoEvento(item({ tipo: 'PLANO_PUBLICADO', titulo: 'Dieta publicada' }))).toBe('Dieta publicada');
    expect(textoDoEvento(item({ tipo: 'PESO_REGISTRADO', titulo: '  ' }))).toBe('Peso registrado');
    expect(textoDoEvento(item({ tipo: 'OUTRO' as ItemDeAtividade['tipo'], titulo: '' }))).toBe('Atividade registrada');
  });

  it('o destino da atualização é a rota dela (id codificado) e o da pasta abre a Folha da própria ficha', () => {
    expect(destinoDoEvento(item({ destino: { tipo: 'ATUALIZACAO', id: 'a1' } }))).toEqual({ tipo: 'rota', href: '/treinador/atualizacoes/a1' });
    expect(destinoDoEvento(item({ destino: { tipo: 'ATUALIZACAO', id: '../x' } }))).toEqual({ tipo: 'rota', href: '/treinador/atualizacoes/..%2Fx' });
    expect(destinoDoEvento(item({ destino: { tipo: 'PASTA', id: 'p1' } }))).toEqual({ tipo: 'pasta', pastaId: 'p1' });
  });

  it('sem destino, ou destino desconhecido ou sem id, não há tela: nulo', () => {
    expect(destinoDoEvento(item({}))).toBeNull();
    expect(destinoDoEvento(item({ destino: { tipo: 'ATUALIZACAO', id: '' } }))).toBeNull();
    expect(destinoDoEvento(item({ destino: { tipo: 'FUTURO' as 'PASTA', id: 'x' } }))).toBeNull();
  });
});

describe('aviso de lesões', () => {
  const lesao = (situacao: 'ATIVA' | 'EM_RECUPERACAO' | 'RECUPERADA' | null) => ({ situacao });

  it('sem ALUNO_SENSIVEL_LER ou sem lesões: nada', () => {
    expect(avisoDeLesoes([lesao('ATIVA')], false)).toBeNull();
    expect(avisoDeLesoes([], true)).toBeNull();
  });

  it('com situação em todas, conta só as que não estão recuperadas e diz "ativas"', () => {
    expect(avisoDeLesoes([lesao('ATIVA'), lesao('EM_RECUPERACAO'), lesao('RECUPERADA')], true)).toBe('2 lesões ativas');
    expect(avisoDeLesoes([lesao('ATIVA'), lesao('RECUPERADA')], true)).toBe('1 lesão ativa');
  });

  it('todas recuperadas: nenhum aviso', () => {
    expect(avisoDeLesoes([lesao('RECUPERADA'), lesao('RECUPERADA')], true)).toBeNull();
  });

  it('sem situação (ou só em parte): "registradas", sem presumir que continuam ativas', () => {
    expect(avisoDeLesoes([lesao(null), lesao(null)], true)).toBe('2 lesões registradas');
    expect(avisoDeLesoes([lesao('RECUPERADA'), lesao(null)], true)).toBe('2 lesões registradas');
    expect(avisoDeLesoes([lesao(null)], true)).toBe('1 lesão registrada');
  });

  it('nunca vaza o texto da lesão', () => {
    const comTexto = [{ situacao: 'ATIVA' as const, regiao: 'Ombro direito', descricao: 'Dor fictícia', observacao: 'Obs fictícia' }];
    expect(avisoDeLesoes(comTexto, true)).toBe('1 lesão ativa');
  });
});

describe('último peso', () => {
  it('pega a data mais recente, em qualquer ordem, e null sem registros', () => {
    expect(ultimoPeso([])).toBeNull();
    expect(ultimoPeso([{ data: '2026-10-01', pesoKg: 80 }, { data: '2026-11-02', pesoKg: 79 }, { data: '2026-10-20', pesoKg: 79.5 }]))
      .toEqual({ data: '2026-11-02', pesoKg: 79 });
  });
});

describe('cartão Cardio', () => {
  const HOJE = '2026-10-19';
  const cardio = (c: Partial<CardioDoTreinador>): CardioDoTreinador => ({
    id: 'c1', data: HOJE, tipo: 'ESTEIRA', duracaoSeg: 1800, removido: false, alteradoNoAparelhoEm: '2026-10-19T10:00:00Z',
    doPlano: false, exercicioNome: null, restrito: false, ...c,
  });

  it('separa do plano e por conta própria, na ordem que veio; grupo vazio some', () => {
    const lista = [cardio({ id: 'a' }), cardio({ id: 'b', doPlano: true }), cardio({ id: 'c' })];
    expect(gruposDoCardio(lista).map((g) => [g.titulo, g.cardios.map((c) => c.id)])).toEqual([['Do plano', ['b']], ['Por conta própria', ['a', 'c']]]);
    expect(gruposDoCardio([lista[0]]).map((g) => g.titulo)).toEqual(['Por conta própria']);
    expect(gruposDoCardio([])).toEqual([]);
  });

  it.each<[string, Partial<CardioDoTreinador>, string, string]>([
    ['com distância e ritmo', { doPlano: true, exercicioNome: 'Esteira inclinada', distanciaM: 5230, inclinacao: 2.5 }, 'Esteira inclinada · hoje', '5,23 km em 30:00 · 5:44 min/km · inclinação\u00a02,5%'],
    ['só o tempo, sem "—"', { data: '2026-10-18', tipo: 'CAMINHADA', duracaoSeg: 3900 }, 'Caminhada · ontem', 'Tempo 1:05:00'],
    ['tipo diferente do exercício do plano', { doPlano: true, exercicioNome: 'Esteira', tipo: 'BIKE', distanciaM: 12000, nivel: 8 }, 'Esteira · hoje', 'Bike · 12 km em 30:00 · 24 km/h · nível\u00a08'],
    ['escada não tem distância nem ritmo', { tipo: 'ESCADA', andares: 1 }, 'Escada · hoje', 'Tempo 30:00 · 1 andar'],
    ['inclinação e nível zero são dado', { tipo: 'OUTRO', inclinacao: 0, nivel: 0 }, 'Cardio · hoje', 'Tempo 30:00 · inclinação\u00a00% · nível\u00a00'],
  ])('%s', (_caso, c, titulo, metadados) => {
    expect(linhaDoCardio(cardio(c), HOJE)).toEqual({ titulo, metadados, esforco: null });
  });

  it('o esforço é opcional (zero é valor) e batimento e calorias nunca saem na linha', () => {
    expect(linhaDoCardio(cardio({ esforco: 0 }), HOJE).esforco).toBe('Esforço 0/10');
    expect(JSON.stringify(linhaDoCardio(cardio({ batimentoMedio: 151, calorias: 432 }), HOJE))).not.toMatch(/151|432/);
  });
});
