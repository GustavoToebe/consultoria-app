-- Google Agenda, "Mostrar minhas outras agendas" (docs/planos/google-outras-agendas.md), só leitura e opcional. Token à parte, com
-- os dois escopos de leitura: desligar a opção o apaga sem mexer na ida e volta. Das agendas escolhidas fica só o hash do id (o
-- id da principal é o e-mail da conta); nome, cor e eventos nunca são gravados. Só aditiva. Número provisório: renumerar no merge.
ALTER TABLE google_agenda_conexao ADD COLUMN outras_token_cifrado text;   -- nulo = opção desligada
ALTER TABLE google_agenda_conexao ADD COLUMN outras_agendas text;         -- hashes das escolhidas, separados por vírgula
ALTER TABLE google_agenda_conexao ADD COLUMN estado_outras boolean NOT NULL DEFAULT false;  -- o "state" em andamento é desta opção
