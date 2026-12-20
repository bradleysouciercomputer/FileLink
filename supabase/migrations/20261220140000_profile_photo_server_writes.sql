-- Route profile writes through the authenticated manage-profile Edge Function.
-- Browser clients may read public profiles but cannot bypass server-side avatar cleanup.
revoke insert on table public.profiles from authenticated;
revoke update (display_name, bio, avatar_path, updated_at) on table public.profiles from authenticated;

grant select, insert, update on table public.profiles to service_role;
