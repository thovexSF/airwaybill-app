-- Free: one document of each type without watermark, lifetime (an AWB, a HAWB, a
-- DGD, a label...), replacing the 10-documents-of-any-type allowance. The type is
-- the docType inside awb_documents.data; AWBs saved before it existed carry none.
-- Starter keeps its monthly allowance (migration_starter_monthly_limit.sql).

create or replace function doc_kind(p_data jsonb)
returns text language sql immutable as $$ select coalesce(p_data->>'docType', 'awb') $$;

drop function if exists plan_limit_reached(uuid, text);

-- p_kind is null when the download has no saved document behind it: on Free there
-- is then no way to tell which type it spends, so it is treated as spent.
create or replace function plan_limit_reached(p_org_id uuid, p_plan text, p_kind text)
returns boolean language sql stable security definer set search_path = public as $$
  select case p_plan
    when 'free' then p_kind is null or exists (
      select 1 from awb_documents
      where organization_id = p_org_id
        and download_counted_at is not null
        and doc_kind(data) = p_kind
    )
    when 'starter' then org_docs_used_month(p_org_id) >= starter_doc_limit()
    else false
  end
$$;

create or replace function record_awb_pdf_download(p_org_id uuid, p_awb_document_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_plan       text;
  v_month      text := to_char(now(), 'YYYY-MM');
  v_counted_at timestamptz;
  v_kind       text;
  v_result     text;
begin
  if not is_org_member(p_org_id) then
    raise exception 'not_authorized';
  end if;

  select plan into v_plan from organizations where id = p_org_id;

  select download_counted_at, doc_kind(data) into v_counted_at, v_kind
  from awb_documents
  where id = p_awb_document_id
    and (organization_id = p_org_id or (organization_id is null and user_id = auth.uid()))
  for update;

  if not found then
    raise exception 'document_not_found';
  end if;

  if v_counted_at is not null then
    v_result := 'already_counted';
  elsif plan_limit_reached(p_org_id, v_plan, v_kind) then
    v_result := 'limit_reached';
  else
    insert into awb_usage (organization_id, month, count)
    values (p_org_id, v_month, 1)
    on conflict (organization_id, month) do update set count = awb_usage.count + 1;

    update awb_documents
    set
      organization_id = coalesce(organization_id, p_org_id),
      download_counted_at = now(),
      status = 'final'
    where id = p_awb_document_id;

    v_result := 'ok';
  end if;

  insert into pdf_events (organization_id, user_id, awb_document_id, result)
  values (p_org_id, auth.uid(), p_awb_document_id, v_result);

  return v_result;
end;
$$;

create or replace function increment_awb_usage(p_org_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_plan  text;
  v_month text := to_char(now(), 'YYYY-MM');
begin
  if not exists (
    select 1 from organization_members
    where organization_id = p_org_id and user_id = auth.uid()
  ) then
    raise exception 'not_authorized';
  end if;

  select plan into v_plan from organizations where id = p_org_id;

  if plan_limit_reached(p_org_id, v_plan, null) then
    return 'limit_reached';
  end if;

  insert into awb_usage (organization_id, month, count)
  values (p_org_id, v_month, 1)
  on conflict (organization_id, month) do update set count = awb_usage.count + 1;

  return 'ok';
end;
$$;
