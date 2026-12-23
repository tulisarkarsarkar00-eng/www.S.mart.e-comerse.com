-- Replace the placeholder with the UID shown in Supabase Authentication > Users.
select exists (
  select 1 from public.admin_users
  where user_id = 'PASTE_THE_AUTH_USER_UID_HERE'
) as is_admin;
