-- O que cada membro da equipe quer ver no sino (cada um nasce ligado). NÚMERO PROVISÓRIO. Só aditiva (blue-green).
ALTER TABLE usuario ADD COLUMN sino_atraso boolean NOT NULL DEFAULT true;
ALTER TABLE usuario ADD COLUMN sino_mensagem boolean NOT NULL DEFAULT true;
ALTER TABLE usuario ADD COLUMN sino_contrato boolean NOT NULL DEFAULT true;
ALTER TABLE usuario ADD COLUMN sino_cobranca_paga boolean NOT NULL DEFAULT true;
ALTER TABLE usuario ADD COLUMN sino_interessado boolean NOT NULL DEFAULT true;
