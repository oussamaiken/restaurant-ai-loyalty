import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import type { Database } from '@/types/database';

let adminClient: SupabaseClient<Database> | null = null;

/**
 * Service-role Supabase client for trusted server-side API routes and cron jobs.
 * Never import this module into client components.
 */
export function createAdminClient(): SupabaseClient<Database> {
  if (!adminClient) {
    adminClient = createClient<Database>(env.supabaseUrl(), env.supabaseServiceRoleKey(), {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClient;
}
