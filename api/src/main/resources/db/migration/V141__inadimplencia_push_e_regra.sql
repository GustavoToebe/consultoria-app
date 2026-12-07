-- Inadimplência, onda final (docs/planos/inadimplencia.md, F3 a F5; decisões do Gustavo de 07/12/2026).
-- Push ao treinador do pagamento atrasado (COBRANCA_ATRASADA) e da pausa automática (ACESSO_PAUSADO), pela fila push_envio, e a
-- regra de atenção "Pagamento atrasado" (PAGAMENTO_ATRASADO, número = dias de atraso, nasce desligada). Sem dado novo: só CHECKs
-- e a largura do tipo da regra. O marco do aviso fica em aviso_de_atraso (V124), cujo CHECK de formato já aceita os novos.

-- 1. Fila do push: COBRANCA_ATRASADA (17) e ACESSO_PAUSADO (14) cabem no varchar(20).
ALTER TABLE push_envio DROP CONSTRAINT ck_push_envio_tipo;
ALTER TABLE push_envio ADD CONSTRAINT ck_push_envio_tipo CHECK (tipo IN ('COMPROMISSO', 'PLANO_LIBERADO',
    'ATUALIZACAO_ATENCAO', 'NOTA_NO_TREINO', 'COBRANCA_ATRASADA', 'ACESSO_PAUSADO')) NOT VALID;
ALTER TABLE push_envio VALIDATE CONSTRAINT ck_push_envio_tipo;

-- 2. Regra "Pagamento atrasado" (18 caracteres): o tipo passa a varchar(24) (aumentar o varchar não reescreve a tabela); os CHECKs
--    que leem a coluna saem antes e voltam depois, com o tipo novo (que tem número: os dias).
ALTER TABLE regra_de_atencao DROP CONSTRAINT ck_regra_atencao_tipo;
ALTER TABLE regra_de_atencao DROP CONSTRAINT ck_regra_atencao_limite;
ALTER TABLE regra_de_atencao ALTER COLUMN tipo TYPE varchar(24);
ALTER TABLE regra_de_atencao ADD CONSTRAINT ck_regra_atencao_tipo CHECK (tipo IN ('NOTA_ABAIXO', 'NOTA_CAIU', 'SIM',
    'PESO_MUDOU', 'POUCOS_TREINOS', 'ITEM_MARCADO', 'NOTA_NO_TREINO', 'PAGAMENTO_ATRASADO')) NOT VALID;
ALTER TABLE regra_de_atencao VALIDATE CONSTRAINT ck_regra_atencao_tipo;
ALTER TABLE regra_de_atencao ADD CONSTRAINT ck_regra_atencao_limite CHECK ((limite IS NOT NULL) = (tipo IN ('NOTA_ABAIXO',
    'NOTA_CAIU', 'PESO_MUDOU', 'POUCOS_TREINOS', 'PAGAMENTO_ATRASADO'))) NOT VALID;
ALTER TABLE regra_de_atencao VALIDATE CONSTRAINT ck_regra_atencao_limite;

-- 3. Faixa do número até 60 (os dias do atraso, como o cartão Atraso de Lembretes); a faixa de cada modelo continua no serviço.
ALTER TABLE regra_de_atencao DROP CONSTRAINT ck_regra_atencao_limite_faixa;
ALTER TABLE regra_de_atencao ADD CONSTRAINT ck_regra_atencao_limite_faixa CHECK (limite BETWEEN 0 AND 60);
ALTER TABLE regra_de_atencao_aluno DROP CONSTRAINT ck_regra_atencao_aluno_limite_faixa;
ALTER TABLE regra_de_atencao_aluno ADD CONSTRAINT ck_regra_atencao_aluno_limite_faixa CHECK (limite BETWEEN 0 AND 60);
