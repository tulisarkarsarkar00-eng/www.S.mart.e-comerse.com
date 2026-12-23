-- Replace the placeholder with the UID shown in Supabase Authentication > Users.
-- Run this in the SAME Supabase project connected in supabase-config.js.
insert into public.admin_users (user_id)
values ('PASTE_THE_AUTH_USER_UID_HERE')
on conflict (user_id) do nothing;
