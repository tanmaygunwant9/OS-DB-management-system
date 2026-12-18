import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, "");
export const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const base = url + "/functions/v1/api";
export const supabase =
  url?.startsWith("https://") && key?.startsWith("sb_publishable_")
    ? createClient(url, key)
    : null;
