const { createClient } = require('@supabase/supabase-js');
const env = require('./env');

let supabaseClient = null;

function isStorageConfigured() {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}

function getSupabase() {
  if (!supabaseClient) {
    if (!isStorageConfigured()) {
      throw new Error('Supabase storage credentials (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are not configured.');
    }
    supabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return supabaseClient;
}

module.exports = {
  getSupabase,
  isStorageConfigured,
  STORAGE_BUCKET: env.STORAGE_BUCKET,
};
