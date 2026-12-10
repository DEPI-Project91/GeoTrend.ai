import { createClient } from "@supabase/supabase-js";

// The publishable key is meant to be public; row level security protects the data.
export const supabase = createClient(
  "https://wtdzcssksbebjdgezdja.supabase.co",
  "sb_publishable_YAqHpz_jM0vOn7SxeNcClQ_ECD6l7zW",
  { auth: { storage: window.sessionStorage } },
);
