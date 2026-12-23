/* One shared Supabase client initializer used by the storefront and admin page. */
(() => {
  const url = String(window.S_MART_SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = String(window.S_MART_SUPABASE_ANON_KEY || '').trim();
  const validUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url);
  const validKey = key.startsWith('sb_publishable_') || key.startsWith('eyJ');

  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    window.S_MART_CONFIG_ERROR = 'Supabase JavaScript library could not load. Check your internet connection and reload.';
    window.sMartSupabase = null;
    return;
  }
  if (!validUrl || !validKey) {
    window.S_MART_CONFIG_ERROR = 'Supabase configuration is incomplete. Check Project URL and Publishable key in supabase-config.js.';
    window.sMartSupabase = null;
    return;
  }

  try {
    window.sMartSupabase = window.supabase.createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce'
      }
    });
    window.S_MART_CONFIG_ERROR = '';
  } catch (error) {
    window.S_MART_CONFIG_ERROR = error?.message || 'Could not initialize Supabase.';
    window.sMartSupabase = null;
  }
})();
