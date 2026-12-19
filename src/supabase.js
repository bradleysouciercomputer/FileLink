import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://xaidimyskusysefkljvx.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_C_I8UhtG1xDCt5yPMGwqmA_DlBoJE7Z";

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  },
);
