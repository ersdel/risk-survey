(function () {
  'use strict';
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js';
  const SDK_HASH = 'sha384-A97u3Qnt9GZHURO9YJZRe7VQgGUeFzcv6I1oIGnUTxQrCxnpQMwR0/G8F2zt9abZ';
  let connection;

  function loadSdk() {
    if (window.supabase?.createClient) return Promise.resolve(window.supabase);
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = setTimeout(failed, 15000);
      function failed() {
        clearTimeout(timeout);
        script.remove();
        reject(new Error('Supabase SDK unavailable'));
      }
      script.src = SDK_URL;
      script.integrity = SDK_HASH;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        clearTimeout(timeout);
        if (window.supabase?.createClient) resolve(window.supabase);
        else failed();
      };
      script.onerror = failed;
      document.head.append(script);
    });
  }

  // Retire old sign-in callbacks without exchanging a link or exposing its token.
  const here = new URL(location.href);
  const hash = new URLSearchParams(here.hash.slice(1));
  const authParams = ['code', 'token_hash', 'access_token', 'refresh_token', 'error', 'error_code', 'error_description'];
  if (authParams.some((name) => hash.has(name) || here.searchParams.has(name))) {
    for (const name of authParams) here.searchParams.delete(name);
    if (authParams.some((name) => hash.has(name))) here.hash = '';
    history.replaceState(history.state, '', here);
  }

  async function connect() {
    const config = window.RISK_SURVEY_SUPABASE;
    if (!config?.url || !config.publishableKey?.startsWith('sb_publishable_')) {
      throw new Error('Нийтийн сангийн холболт тохируулаагүй байна.');
    }
    if (!window.isSecureContext || !['http:', 'https:'].includes(location.protocol)) {
      throw new Error('Судалгааг HTTPS эсвэл http://localhost:8000 хаягаар нээнэ үү.');
    }
    const endpoint = new URL(config.url);
    const local = endpoint.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname);
    if (endpoint.protocol !== 'https:' && !local) throw new Error('Invalid Supabase URL');
    const sdk = await loadSdk();
    return sdk.createClient(endpoint.href, config.publishableKey, {
      auth: { flowType: 'pkce', detectSessionInUrl: false },
      db: { timeout: 12000, retry: false },
      global: { fetch: (url, options) => fetch(url, { ...options, signal: options?.signal || AbortSignal.timeout(12000) }) },
    });
  }

  function getClient() {
    if (!connection) connection = connect().catch((error) => { connection = undefined; throw error; });
    return connection;
  }

  async function readAccess(client) {
    const { data, error } = await client.rpc('get_assessment_access');
    if (error) throw error;
    if (data?.password_session !== true) return { password_session: false, can_publish: false, is_admin: false };
    return data;
  }

  async function signIn(client, email, password) {
    const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    if (!data.session) throw new Error('Session unavailable');
    return data.session;
  }

  async function accountAction(client, body) {
    const { data, error } = await client.functions.invoke('survey-accounts', { body });
    if (error) {
      let code;
      try { code = (await error.context?.json())?.error; } catch { /* unavailable */ }
      throw Object.assign(new Error('Account operation failed'), { code });
    }
    return data;
  }

  function loginError(error) {
    if (error.code === 'over_request_rate_limit' || error.status === 429) return 'Хэт олон оролдлого хийсэн байна. Түр хүлээгээд дахин оролдоно уу.';
    if (error.code === 'invalid_credentials' || error.code === 'email_not_confirmed' || error.code === 'user_banned') {
      return 'Имэйл хаяг эсвэл нууц үг буруу байна.';
    }
    return 'Нэвтэрч чадсангүй. Холболтоо шалгаад дахин оролдоно уу.';
  }

  function actionError(error) {
    const messages = {
      invalid_credentials: 'Имэйл эсвэл нууц үгийг шалгана уу.',
      create_failed: 'Бүртгэл үүсгэж чадсангүй. Имэйл давхардсан эсэх болон нууц үгийг шалгана уу.',
      account_has_assessments: 'Бүртгэлийг устгахын өмнө хэрэглэгчийн үнэлгээг устгана уу.',
      delete_user_failed: 'Хэрэглэгчийн бүртгэлийг устгаж чадсангүй.',
      access_denied: 'Үйлдэл хийх эрхгүй байна.',
    };
    return messages[error.code] || 'Үйлдэл амжилтгүй боллоо. Дахин оролдоно уу.';
  }

  window.SurveyAuth = { getClient, readAccess, signIn, accountAction, loginError, actionError };
})();
