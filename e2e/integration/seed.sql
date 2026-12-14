-- Fixtures for the disposable Playwright database only.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change_token_current,
  email_change, phone_change, phone_change_token, reauthentication_token
)
select gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  device || '-' || scenario || '@example.test',
  extensions.crypt('regalitos-integration-fixture', extensions.gen_salt('bf')),
  now(), '{"provider":"google","providers":["google"]}', '{}', now(), now(),
  '', '', '', '', '', '', '', ''
from unnest(array['desktop', 'mobile']) as device
cross join unnest(array['es-self', 'es-other', 'en-self', 'en-other', 'owner', 'other']) as scenario;
