import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const response = (status: number, body: object) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json' },
});
const authOptions = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const validPassword = (value: unknown): value is string => typeof value === 'string'
  && value.length >= 12 && new TextEncoder().encode(value).length <= 72;

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return response(405, { error: 'method_not_allowed' });

  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return response(401, { error: 'sign_in_required' });
  const token = authorization.slice(7);

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const caller = createClient(url, anonKey, {
      auth: authOptions, global: { headers: { Authorization: authorization } },
    });
    const { data: identity, error: identityError } = await caller.auth.getUser(token);
    if (identityError || !identity.user) return response(401, { error: 'sign_in_required' });
    const user = identity.user;
    const { data: access, error: accessError } = await caller.rpc('get_assessment_access');
    if (accessError || !access?.password_session) return response(403, { error: 'access_denied' });

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return response(400, { error: 'invalid_request' });
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: authOptions });

    if (!access.is_admin) return response(403, { error: 'access_denied' });

    if (body.action === 'create') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !validPassword(body.password)) {
        return response(400, { error: 'invalid_credentials' });
      }
      const { error } = await admin.auth.admin.createUser({
        email, password: body.password, email_confirm: true,
      });
      if (error) return response(400, { error: 'create_failed' });
      return response(200, { success: true });
    }

    if (body.action === 'delete-user') {
      if (typeof body.id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id)) {
        return response(400, { error: 'invalid_request' });
      }
      const { data: allowed, error: checkError } = await admin.rpc('can_remove_survey_account', { actor_id: user.id, target_id: body.id });
      if (checkError) return response(checkError.code === '42501' ? 403 : 500, { error: 'access_denied' });
      if (!allowed) return response(409, { error: 'account_has_assessments' });
      const { error } = await admin.auth.admin.deleteUser(body.id);
      if (error) return response(409, { error: 'delete_user_failed' });
      return response(200, { success: true });
    }

    if (body.action === 'list' || body.action === 'set-active') {
      const args: { actor_id: string; target_id?: string; enabled?: boolean } = { actor_id: user.id };
      if (body.action === 'set-active') {
        if (typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id) || typeof body.active !== 'boolean') {
          return response(400, { error: 'invalid_request' });
        }
        args.target_id = body.id;
        args.enabled = body.active;
      }
      const { data, error } = await admin.rpc('manage_survey_accounts', args);
      if (error) return response(error.code === '42501' ? 403 : 500, { error: 'account_operation_failed' });
      return response(200, { users: data });
    }

    return response(400, { error: 'invalid_request' });
  } catch {
    return response(500, { error: 'account_operation_failed' });
  }
});
