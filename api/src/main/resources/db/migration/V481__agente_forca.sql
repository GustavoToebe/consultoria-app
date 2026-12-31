-- Força do Over (Rápido, Equilibrado ou Forte): o padrão da consultoria e a escolha de uma conversa (nula = o padrão).
-- Aditiva; os valores são conferidos na API (ForcaDoOver).
ALTER TABLE agente_configuracao ADD COLUMN forca varchar(12) NOT NULL DEFAULT 'EQUILIBRADO';
ALTER TABLE agente_conversa ADD COLUMN forca varchar(12);
