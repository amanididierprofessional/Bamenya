-- Keep Bamenya anonymous invitees out of Astala's customer profile and role tables.
-- Regular registered sign-ups retain the existing Astala behavior unchanged.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  is_initial_test_seller boolean;
  generated_slug text;
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;

  insert into public.profiles(id, username, full_name, avatar_url)
  values (
    new.id,
    nullif(
      regexp_replace(
        coalesce(new.raw_user_meta_data->>'username', ''),
        '[^a-zA-Z0-9_]', '', 'g'
      ),
      ''
    ),
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name'
    ),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.user_roles(user_id, role)
  values (new.id, 'customer')
  on conflict (user_id, role) do nothing;

  is_initial_test_seller :=
    lower(coalesce(new.email, '')) = 'ishimweamanig@gmail.com';

  if is_initial_test_seller then
    insert into public.user_roles(user_id, role)
    values (new.id, 'seller')
    on conflict (user_id, role) do nothing;

    generated_slug :=
      'astala-test-' || left(replace(new.id::text, '-', ''), 12);

    insert into public.businesses(
      owner_id, name, slug, description, district
    )
    values (
      new.id,
      'Astala Test Store',
      generated_slug,
      'Your first Astala seller storefront. You can edit these details in your seller dashboard.',
      'Kigali'
    )
    on conflict (owner_id) do nothing;
  end if;

  return new;
end
$function$;
