import type { JanelaDeAtendimento, LinkDeReserva } from '../api/reserva';
import {
  adicionarTrecho, alternarDia, comErro, copiarDia, credencialDoFragmento, detalhesDoLink, diasComHorarios, diasDaExcecao, diasDasJanelas, ehOpcaoPronta,
  errosDosTrechos, errosDoPedido, excecoesAFrente, exemploDeInicios, HORA_INVALIDA, hojeNoFuso, iniciosDoDia, janelasDosDias, linkDeReserva, linkDigitado,
  LINK_NOVO, mesDaReserva, mesmasJanelas, minutosDoDia, mudarTrecho, OPCOES_DO_LINK, removerTrecho, textoDoDia, textoDosMinutos, tocarNoIntervalo, TRECHOS_SUGERIDOS,
} from './reservaOnline';

describe('reserva online', () => {
  it('agrupa os inícios por dia no fuso do profissional', () => {
    // 01:00 UTC de 2 de março ainda é dia 1º, às 22:00, em Brasília.
    const dias = diasComHorarios(['2027-03-01T12:00:00Z', '2027-03-02T01:00:00Z', '2027-03-02T12:00:00Z'], 'America/Sao_Paulo');
    expect(dias.map((d) => d.horas.map((h) => h.rotulo))).toEqual([['09:00', '22:00'], ['09:00']]);
    expect(dias[0].porExtenso).toBe('segunda-feira, 1 de março');
  });

  describe('horários da semana', () => {
    const J: JanelaDeAtendimento[] = [{ dia: 1, inicio: '08:00:00', fim: '12:00:00' }, { dia: 1, inicio: '14:00:00', fim: '18:30:00' }, { dia: 6, inicio: '09:00', fim: '12:00' }];
    const dias = diasDasJanelas(J);

    it('vai e volta da API sem mudar, só com os dias ligados e na ordem do relógio', () => {
      expect(dias.map((d) => d.ligado)).toEqual([true, false, false, false, false, true, false]);
      expect(janelasDosDias(dias)).toEqual(J.map((j) => ({ ...j, inicio: j.inicio.slice(0, 5), fim: j.fim.slice(0, 5) })));
      const trocado = mudarTrecho(mudarTrecho(dias, 0, 0, { inicio: '19:00', fim: '20:00' }), 5, 0, { fim: '11:00' });
      expect(janelasDosDias(trocado).map((j) => j.inicio)).toEqual(['14:00', '19:00', '09:00']);
      expect(mesmasJanelas(janelasDosDias(dias), J)).toBe(true);
      expect(mesmasJanelas(janelasDosDias(trocado), J)).toBe(false);
    });

    it('ligar um dia vazio traz os horários do último mexido; sem nenhum, os sugeridos; o modelo com erro não vale', () => {
      expect(alternarDia(dias, 1, null)[1]).toEqual({ ligado: true, trechos: TRECHOS_SUGERIDOS });
      expect(alternarDia(dias, 1, 5)[1].trechos).toEqual([{ inicio: '09:00', fim: '12:00' }]);
      expect(alternarDia(mudarTrecho(dias, 5, 0, { fim: '08:00' }), 1, 5)[1].trechos).toEqual(TRECHOS_SUGERIDOS);
    });

    it('desligar e religar devolve o que estava lá, e o desligado não vai para a API', () => {
      const sem = alternarDia(dias, 0, null);
      expect(janelasDosDias(sem).map((j) => j.dia)).toEqual([6]);
      expect(alternarDia(sem, 0, 5)).toEqual(dias);
    });

    it('copiar não liga os dois dias ao mesmo objeto; o dia de origem fica como está', () => {
      const copiado = copiarDia(dias, 0, [0, 1, 5]);
      expect(copiado.map(textoDoDia).slice(0, 3)).toEqual(['08:00 às 12:00 · 14:00 às 18:30', '08:00 às 12:00 · 14:00 às 18:30', 'Não atende']);
      expect(copiado[5]).toEqual(copiado[0]);
      expect(mudarTrecho(copiado, 1, 0, { inicio: '07:00' })[0]).toEqual(dias[0]);
    });

    it('acrescentar vem depois do último; tirar o único desliga o dia', () => {
      expect(adicionarTrecho(dias, 5)[5].trechos[1]).toEqual({ inicio: '13:00', fim: '14:00' });
      expect(adicionarTrecho(mudarTrecho(dias, 5, 0, { fim: '23:00' }), 5)[5].trechos[1]).toEqual({ inicio: '', fim: '' });
      expect(removerTrecho(dias, 5, 0)[5]).toEqual({ ligado: false, trechos: [] });
      expect(removerTrecho(dias, 0, 0)[0].trechos).toEqual([{ inicio: '14:00', fim: '18:30' }]);
    });

    it('cada erro no campo certo; encostar um no outro pode', () => {
      expect(errosDosTrechos([{ inicio: '08:00', fim: '10:00' }, { inicio: '10:00', fim: '12:00' }])).toEqual([null, null]);
      expect(errosDosTrechos([{ inicio: '08:00', fim: '10:00' }, { inicio: '09:00', fim: '11:00' }])[1]).toMatchObject({ campo: 'inicio' });
      expect(errosDosTrechos([{ inicio: '12:00', fim: '08:00' }])[0]).toMatchObject({ campo: 'fim' });
      expect(errosDosTrechos([{ inicio: '25:00', fim: '08:00' }, { inicio: '08:00', fim: '' }]).map((e) => e?.texto)).toEqual([HORA_INVALIDA, HORA_INVALIDA]);
      expect(comErro(dias)).toBe(false);
      const ruim = mudarTrecho(dias, 0, 0, { fim: '' });
      expect([comErro(ruim), comErro(alternarDia(ruim, 0, null))]).toEqual([true, false]);
    });

    it('soma só o que já vale', () => {
      expect(dias.map(minutosDoDia)).toEqual([510, 0, 0, 0, 0, 180, 0]);
      expect(minutosDoDia(mudarTrecho(dias, 0, 0, { fim: '' })[0])).toBe(270);
      expect([510, 180, 45, 0].map(textoDosMinutos)).toEqual(['8 h 30', '3 h', '45 min', '0 min']);
    });

    it('os inícios saem com a mesma conta da API: a duração cabe até o fim, com a pausa entre um e outro', () => {
      expect(iniciosDoDia(J, 1, 60, 0)).toEqual(['08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00', '17:00']);
      expect(iniciosDoDia(J, 6, 60, 15)).toEqual(['09:00', '10:15']);
      expect(iniciosDoDia(J, 6, 0, 0)).toEqual([]);
      expect(exemploDeInicios(J, 30, 0)).toEqual({ titulo: 'Exemplo na segunda', texto: '08:00 · 08:30 · 09:00 · 09:30 · 10:00 · 10:30 · 11:00 · 11:30 e mais 9' });
      expect(exemploDeInicios([J[2]], 240, 0)).toEqual({ titulo: 'Exemplo no sábado', texto: 'Nenhum horário: a duração não cabe nos horários deste dia.' });
      expect(exemploDeInicios([], 60, 0)).toBeNull();
      expect(exemploDeInicios(J, NaN, 0)).toBeNull();
    });
  });

  describe('dias sem atendimento', () => {
    it('um toque é um dia, o segundo fecha o intervalo e o terceiro recomeça', () => {
      const um = tocarNoIntervalo(null, '2027-01-18');
      const dois = tocarNoIntervalo(um, '2027-01-22');
      expect([um, dois]).toEqual([{ de: '2027-01-18', ate: '2027-01-18' }, { de: '2027-01-18', ate: '2027-01-22' }]);
      expect(diasDaExcecao(dois)).toBe(5);
      expect(tocarNoIntervalo(dois, '2027-01-25')).toEqual({ de: '2027-01-25', ate: '2027-01-25' });
      expect(tocarNoIntervalo(um, '2027-01-10')).toEqual({ de: '2027-01-10', ate: '2027-01-10' });
    });

    it('o que já passou sai; o que está valendo hoje fica', () => {
      const e = (de: string, ate: string) => ({ de, ate });
      expect(excecoesAFrente([e('2027-12-25', '2027-12-25'), e('2026-12-01', '2026-12-28'), e('2026-12-27', '2026-12-29')], '2026-12-29'))
        .toEqual([e('2026-12-27', '2026-12-29'), e('2027-12-25', '2027-12-25')]);
    });

    it('o mês começa na segunda e diz de cada dia o que a cor diz', () => {
      const semanas = mesDaReserva('2027-01', [{ de: '2027-01-18', ate: '2027-01-22' }], [{ dia: 1, inicio: '08:00', fim: '12:00' }], '2027-01-04');
      expect(semanas[0].map((d) => d?.dia ?? null)).toEqual([null, null, null, null, 1, 2, 3]);
      expect(semanas.every((s) => s.length === 7)).toBe(true);
      const dia = (n: number) => semanas.flat().find((d) => d?.dia === n);
      expect(dia(4)).toMatchObject({ hoje: true, atende: true, sem: false, rotulo: 'Segunda, 04/01/2027, hoje' });
      expect(dia(5)?.rotulo).toBe('Terça, 05/01/2027, não atende');
      expect(dia(18)?.rotulo).toBe('Segunda, 18/01/2027, sem atendimento');
      expect(dia(1)?.passou).toBe(true);
    });

    it('hoje é o do fuso do profissional', () => {
      const agora = new Date('2027-01-05T03:30:00Z');
      expect([hojeNoFuso('America/Sao_Paulo', agora), hojeNoFuso('America/Rio_Branco', agora)]).toEqual(['2027-01-05', '2027-01-04']);
    });
  });

  it('o link só vai com os números dentro da faixa', () => {
    expect(linkDigitado({ ...LINK_NOVO, nome: ' Avaliação ', local: '' }).corpo).toEqual({
      nome: 'Avaliação', duracaoMinutos: 60, intervaloMinutos: 0, antecedenciaHoras: 12, diasAFrente: 14, local: null,
    });
    const { corpo, erros } = linkDigitado({ ...LINK_NOVO, duracao: '5', dias: '61' });
    expect(corpo).toBeUndefined();
    expect(Object.keys(erros).sort()).toEqual(['dias', 'duracao', 'nome']);
  });

  it('toda opção pronta do link passa na conferência, e o que não é pronto abre digitável', () => {
    for (const [campo, opcoes] of Object.entries(OPCOES_DO_LINK)) for (const [valor] of opcoes) expect(linkDigitado({ ...LINK_NOVO, nome: 'x', [campo]: valor }).erros).toEqual({});
    for (const campo of Object.keys(OPCOES_DO_LINK) as (keyof typeof OPCOES_DO_LINK)[]) expect(ehOpcaoPronta(campo, LINK_NOVO[campo])).toBe(true);
    expect(ehOpcaoPronta('duracao', '50')).toBe(false);
  });

  it('o cartão do link diz duração, alcance e regras por extenso', () => {
    const link: LinkDeReserva = { id: '1', codigo: 'a', nome: 'Avaliação', duracaoMinutos: 90, intervaloMinutos: 0, antecedenciaHoras: 0, diasAFrente: 1, local: null, revogado: false, versao: 1 };
    expect(detalhesDoLink(link)).toEqual({ duracao: '1 h 30', local: null, alcance: 'Até 1 dia à frente', regras: 'Sem pausa · sem antecedência' });
    expect(detalhesDoLink({ ...link, intervaloMinutos: 10, antecedenciaHoras: 12 }).regras).toBe('Pausa de 10 min · antecedência de 12 h');
  });

  it('confere o contato e lê a credencial só do fragmento no formato certo', () => {
    expect(Object.keys(errosDoPedido({ nome: 'a', whatsapp: '', email: 'x' })).sort()).toEqual(['email', 'nome', 'whatsapp']);
    expect(errosDoPedido({ nome: 'Maria', whatsapp: '(45) 99999-0000', email: 'maria@example.com' })).toEqual({});
    expect(credencialDoFragmento('#token=abcdefghij1234567890_-')).toBe('abcdefghij1234567890_-');
    expect(credencialDoFragmento('#token=<script>')).toBeNull();
    expect(linkDeReserva('abc', 'https://exemplo.test/')).toBe('https://exemplo.test/reservar/abc');
  });
});
