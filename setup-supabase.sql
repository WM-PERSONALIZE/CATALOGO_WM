-- WM Personalize | rode este arquivo UMA vez em Supabase > SQL Editor > New query

create extension if not exists pgcrypto;

create table if not exists public.categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  slug text unique,
  created_at timestamptz default now()
);

create table if not exists public.produtos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  descricao text,
  categoria_id uuid references public.categorias(id) on delete restrict,
  imagem text,
  imagem_url text,
  destaque boolean default false,
  ativo boolean default true,
  created_at timestamptz default now()
);

insert into public.categorias (nome, slug) values
  ('Impressão 3D','impressao-3d'), ('Gravação a laser','gravacao-a-laser'),
  ('MDF','mdf'), ('Peças acrílicas','pecas-acrilicas'),
  ('Personalizados','personalizados'), ('Outros','outros')
on conflict (slug) do nothing;

alter table public.categorias enable row level security;
alter table public.produtos   enable row level security;

-- todo mundo lê; só o admin altera (troque o e-mail se mudar o emailAdmin no config.js)
create policy "ler categorias" on public.categorias for select using (true);
create policy "ler produtos"   on public.produtos   for select using (true);
create policy "admin categorias" on public.categorias for all
  using ((auth.jwt() ->> 'email') = 'wm@gmail.com') with check ((auth.jwt() ->> 'email') = 'wm@gmail.com');
create policy "admin produtos" on public.produtos for all
  using ((auth.jwt() ->> 'email') = 'wm@gmail.com') with check ((auth.jwt() ->> 'email') = 'wm@gmail.com');

-- bucket público de imagens
insert into storage.buckets (id, name, public) values ('wm-produtos','wm-produtos', true)
on conflict (id) do nothing;

create policy "ver imagens" on storage.objects for select using (bucket_id = 'wm-produtos');
create policy "admin envia imagens" on storage.objects for insert to authenticated
  with check (bucket_id = 'wm-produtos' and (auth.jwt() ->> 'email') = 'wm@gmail.com');
create policy "admin apaga imagens" on storage.objects for delete to authenticated
  using (bucket_id = 'wm-produtos' and (auth.jwt() ->> 'email') = 'wm@gmail.com');
