-- Minha Vida Financeira: banco da família. Cole tudo no SQL Editor do Supabase e clique em RUN.
create sequence if not exists public.family_rev_seq;

create table if not exists public.family_records (
  key text primary key,
  value jsonb,
  deleted boolean not null default false,
  rev bigint not null default nextval('public.family_rev_seq'),
  updated_at timestamptz not null default now()
);
create index if not exists family_records_rev_idx on public.family_records (rev);

-- Só quem entrou com a conta da família consegue ler e gravar.
alter table public.family_records enable row level security;
drop policy if exists familia on public.family_records;
create policy familia on public.family_records for all to authenticated using (true) with check (true);
revoke all on public.family_records from anon;

-- Grava registros com checagem de revisão: quem grava primeiro vence.
create or replace function public.push_records(rows jsonb)
returns table (rkey text, rrev bigint, rok boolean)
language plpgsql security invoker as $$
declare r jsonb; cur public.family_records; newrev bigint;
begin
  for r in select * from jsonb_array_elements(rows) loop
    select * into cur from public.family_records f where f.key = r->>'key' for update;
    if not found then
      insert into public.family_records (key, value, deleted)
        values (r->>'key', r->'value', coalesce((r->>'deleted')::boolean, false))
        returning family_records.rev into newrev;
      rkey := r->>'key'; rrev := newrev; rok := true; return next;
    elsif (r->>'base_rev') is not null and cur.rev = (r->>'base_rev')::bigint then
      update public.family_records f
         set value = r->'value', deleted = coalesce((r->>'deleted')::boolean, false),
             rev = nextval('public.family_rev_seq'), updated_at = now()
       where f.key = cur.key returning f.rev into newrev;
      rkey := cur.key; rrev := newrev; rok := true; return next;
    else
      rkey := cur.key; rrev := cur.rev; rok := false; return next;
    end if;
  end loop;
end $$;
revoke all on function public.push_records(jsonb) from public, anon;
grant execute on function public.push_records(jsonb) to authenticated;
