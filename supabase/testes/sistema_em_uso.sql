-- Deixa o banco como o de uma loja em uso, com coisas mudadas depois das migrações:
-- é o que um arquivo antigo, rodado de novo, poderia desfazer sem ninguém perceber.
insert into public.usuarios_autorizados (email, nome, papel) values
  ('uso-noite@teste.com', 'Noite', 'noite'), ('uso-saiu@teste.com', 'Saiu', 'dono');
update public.usuarios_autorizados set ativo = false where email = 'uso-saiu@teste.com';

-- Dois relatórios no mesmo dia (manhã e noite).
insert into public.relatorios (data, turno) values ('2027-03-01', 'manha'), ('2027-03-01', 'noite');

-- Quem tem vale e quem veio na lista inicial são renomeados; outros são desativados.
insert into public.vales (funcionario, data, valor) values ('Luciano', '2027-03-02', 50);
update public.funcionarios set nome = 'Luciano Souza' where nome = 'Luciano';
update public.funcionarios set ativo = false where nome = 'Diogo';
update public.pratos set nome = 'Frango na chapa' where nome = 'Frango Grelhado';
update public.pratos set ativo = false where nome = 'Bife Acebolado';
update public.produtos_estoque set nome = 'Coca lata', ativo = false where nome = 'Coca Normal 350ml';
