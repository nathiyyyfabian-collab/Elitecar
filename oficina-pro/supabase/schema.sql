-- ============================================================================
-- Elite Car — Estrutura de Banco de Dados e Storage para Supabase (PostgreSQL)
-- Execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- 1. CONFIGURAÇÕES DA OFICINA
create table if not exists public.oficina_config (
  id text primary key default 'default',
  nome text not null default 'Elite Car',
  cnpj text default '',
  telefone text default '',
  endereco text default '',
  operador text default 'Equipe Elite Car',
  meta jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. EQUIPE / MECÂNICOS
create table if not exists public.equipe (
  id text primary key,
  nome text not null,
  cargo text default '',
  telefone text default '',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. CLIENTES
create table if not exists public.clientes (
  id text primary key,
  mecanico_id text references public.equipe(id) on delete set null,
  nome text not null,
  telefone text default '',
  email text default '',
  documento text default '',
  endereco text default '',
  criado_em text default '',
  observacoes text default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_clientes_mecanico on public.clientes(mecanico_id);

-- 4. VEÍCULOS
create table if not exists public.veiculos (
  id text primary key,
  cliente_id text not null references public.clientes(id) on delete cascade,
  mecanico_id text references public.equipe(id) on delete set null,
  placa text not null,
  marca text default '',
  modelo text default '',
  ano text default '',
  cor text default '',
  combustivel text default '',
  km text default '',
  obs text default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_veiculos_cliente on public.veiculos(cliente_id);

-- 5. AGENDAMENTOS
create table if not exists public.agendamentos (
  id text primary key,
  cliente_id text references public.clientes(id) on delete cascade,
  veiculo_id text references public.veiculos(id) on delete set null,
  mecanico_id text references public.equipe(id) on delete set null,
  data text not null,
  hora text not null,
  servico text default '',
  previsao_horas numeric not null default 2,
  status text not null default 'Agendado',
  obs text default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_agendamentos_cliente on public.agendamentos(cliente_id);
create index if not exists idx_agendamentos_data on public.agendamentos(data);

-- 6. MODELOS PRÉ-DEFINIDOS DE ORÇAMENTO
create table if not exists public.modelos_orcamento (
  id text primary key,
  nome text not null,
  mecanico_id text references public.equipe(id) on delete set null,
  problema text default '',
  diagnostico text default '',
  solucao text default '',
  forma_pagamento text default '',
  prazo_execucao text default '',
  garantia text default '',
  validade text default '',
  desconto numeric not null default 0,
  valor_pecas numeric not null default 0,
  outros_custos numeric not null default 0,
  valor_total numeric not null default 0,
  valor_lucro numeric not null default 0,
  itens jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 7. ORÇAMENTOS
create table if not exists public.orcamentos (
  id text primary key,
  codigo text not null,
  cliente_id text references public.clientes(id) on delete cascade,
  veiculo_id text references public.veiculos(id) on delete set null,
  mecanico_id text references public.equipe(id) on delete set null,
  data text default '',
  validade text default '',
  forma_pagamento text default '',
  prazo_execucao text default '',
  garantia text default '',
  desconto numeric not null default 0,
  status text not null default 'Rascunho',
  problema text default '',
  diagnostico text default '',
  solucao text default '',
  itens jsonb not null default '[]'::jsonb,
  valor_total numeric not null default 0,
  valor_pecas numeric not null default 0,
  outros_custos numeric not null default 0,
  valor_lucro numeric not null default 0,
  obs_internas text default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_orcamentos_cliente on public.orcamentos(cliente_id);

-- 8. ORDENS DE SERVIÇO
create table if not exists public.ordens (
  id text primary key,
  codigo text not null,
  orcamento_id text references public.orcamentos(id) on delete set null,
  cliente_id text references public.clientes(id) on delete cascade,
  veiculo_id text references public.veiculos(id) on delete set null,
  mecanico_id text references public.equipe(id) on delete set null,
  auxiliares text default '',
  status text not null default 'Aberta',
  horario_chegada text default '',
  previsao_entrega text default '',
  horario_saida text default '',
  problema text default '',
  diagnostico text default '',
  solucao text default '',
  forma_pagamento text default '',
  prazo_execucao text default '',
  garantia text default '',
  desconto numeric not null default 0,
  itens jsonb not null default '[]'::jsonb,
  valor_total numeric not null default 0,
  valor_pecas numeric not null default 0,
  outros_custos numeric not null default 0,
  valor_lucro numeric not null default 0,
  obs_internas text default '',
  criado_em text default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_ordens_cliente on public.ordens(cliente_id);

-- 9. PÁTIO & PERMANÊNCIA
create table if not exists public.patio (
  id text primary key,
  cliente_id text references public.clientes(id) on delete cascade,
  veiculo_id text references public.veiculos(id) on delete set null,
  os_id text references public.ordens(id) on delete set null,
  mecanico_id text references public.equipe(id) on delete set null,
  horario_chegada text default '',
  previsao_entrega text default '',
  horario_saida text default '',
  etapa text not null default 'Aguardando diagnóstico',
  observacoes text default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_patio_cliente on public.patio(cliente_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — Apenas usuários autenticados (Supabase Auth)
-- ============================================================================
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'oficina_config', 'equipe', 'clientes', 'veiculos',
    'agendamentos', 'modelos_orcamento', 'orcamentos', 'ordens', 'patio'
  ] loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists "elite_car_all_%s" on public.%I;', t, t);
    execute format('drop policy if exists "elite_car_auth_%s" on public.%I;', t, t);
    execute format('create policy "elite_car_auth_%s" on public.%I for all to authenticated using (true) with check (true);', t, t);
  end loop;
end $$;

-- ============================================================================
-- STORAGE BUCKET (PDFs, Backups .json e Anexos)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('oficina-arquivos', 'oficina-arquivos', false)
on conflict (id) do nothing;

drop policy if exists "elite_car_storage_select" on storage.objects;
create policy "elite_car_storage_select"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'oficina-arquivos');

drop policy if exists "elite_car_storage_insert" on storage.objects;
create policy "elite_car_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'oficina-arquivos');

drop policy if exists "elite_car_storage_update" on storage.objects;
create policy "elite_car_storage_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'oficina-arquivos');

drop policy if exists "elite_car_storage_delete" on storage.objects;
create policy "elite_car_storage_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'oficina-arquivos');
