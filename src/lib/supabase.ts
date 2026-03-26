import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Public client (for reading messages on the display)
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Admin client (server-side only, for write operations)
export function createAdminClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey);
}

export type Message = {
  id: string;
  lines: string[];
  sort_order: number;
  active: boolean;
  created_at: string;
  updated_at: string;
};
