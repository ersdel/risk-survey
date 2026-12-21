import json
import os
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def load_env():
    """Load simple KEY=value (or quoted value) entries from the project .env."""
    path = ROOT / '.env'
    if not path.is_file():
        return
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        line = line.strip().removeprefix('export ')
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = (part.strip() for part in line.split('=', 1))
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ('"', "'"):
            value = value[1:-1]
        else:
            value = value.split(' #', 1)[0].strip()
        os.environ.setdefault(key, value)


def settings():
    load_env()
    # The existing browser config contains only the public Supabase credentials.
    public_config = (ROOT / 'src/supabase-config.js').read_text(encoding='utf-8')
    public = json.loads(public_config.split('=', 1)[1].strip().rstrip(';'))
    url = os.environ.get('SUPABASE_URL') or public['url']
    key = os.environ.get('SUPABASE_PUBLISHABLE_KEY') or public['publishableKey']
    if not key.startswith('sb_publishable_'):
        raise ValueError('SUPABASE_PUBLISHABLE_KEY must be a publishable key')
    origins = {origin.strip() for origin in os.environ.get(
        'ASSISTANT_ALLOWED_ORIGINS',
        'http://127.0.0.1:8000,http://localhost:8000,https://ersdel.github.io',
    ).split(',') if origin.strip()}
    if os.environ.get('RENDER_EXTERNAL_HOSTNAME'):
        origins.add('https://' + os.environ['RENDER_EXTERNAL_HOSTNAME'])
    return {
        'openai_key': os.environ.get('OPENAI_API_KEY', '').strip(),
        'model': os.environ.get('OPENAI_MODEL') or 'gpt-6.1-terra',
        'supabase_url': url.rstrip('/'),
        'supabase_key': key,
        'origins': origins,
        'requests_per_minute': int(os.environ.get('ASSISTANT_REQUESTS_PER_MINUTE', '20')),
    }
