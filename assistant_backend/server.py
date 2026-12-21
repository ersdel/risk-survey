"""WSGI application for the website's assistant API and a local dev server."""
import json
import logging
from collections import Counter
from threading import BoundedSemaphore, Lock
from time import monotonic
from wsgiref.simple_server import WSGIServer, make_server
from socketserver import ThreadingMixIn

from .assistant import AssistantError, ask
from .config import ROOT, settings
from .data import DataError, methodology


MAX_BODY = 256_000
MAX_MESSAGES = 13
PUBLIC_FILES = {
    '/': ('assistant_backend/chat.html', 'text/html'),
    '/src/assistant.js': ('src/assistant.js', 'text/javascript'),
    '/src/style.css': ('src/style.css', 'text/css'),
}


def validate_messages(payload):
    if not isinstance(payload, dict):
        raise ValueError
    messages = payload.get('messages')
    if not isinstance(messages, list) or not 1 <= len(messages) <= MAX_MESSAGES or len(messages) % 2 != 1:
        raise ValueError
    validated = []
    for index, message in enumerate(messages):
        role = 'user' if index % 2 == 0 else 'assistant'
        if not isinstance(message, dict) or message.get('role') != role:
            raise ValueError
        content = message.get('content')
        limit = 2000 if role == 'user' else 8000
        if not isinstance(content, str) or not 1 <= len(content.strip()) <= limit:
            raise ValueError
        validated.append({'role': role, 'content': content.strip()})
    return validated


class RateLimit:
    def __init__(self, total_limit):
        if total_limit < 1:
            raise ValueError('ASSISTANT_REQUESTS_PER_MINUTE must be positive')
        self.total_limit = total_limit
        self.counts = Counter()
        self.total = 0
        self.started = monotonic()
        self.lock = Lock()

    def allow(self, address):
        with self.lock:
            now = monotonic()
            if now - self.started >= 60:
                self.counts.clear()
                self.total = 0
                self.started = now
            if self.total >= self.total_limit or self.counts[address] >= 5:
                return False
            self.total += 1
            self.counts[address] += 1
            return True


def create_app(config=None, answer=ask):
    if config is None:
        config = settings()
        methodology()
    limiter = RateLimit(config['requests_per_minute'])
    active = BoundedSemaphore(3)

    def application(environ, start_response):
        origin = environ.get('HTTP_ORIGIN')
        headers = [('Content-Type', 'application/json; charset=utf-8'), ('Cache-Control', 'no-store'), ('Vary', 'Origin')]
        if origin in config['origins']:
            headers.extend([('Access-Control-Allow-Origin', origin),
                            ('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'),
                            ('Access-Control-Allow-Headers', 'Content-Type')])

        def reply(status, result):
            body = json.dumps(result, ensure_ascii=False).encode('utf-8') if result is not None else b''
            start_response(status, [*headers, ('Content-Length', str(len(body)))])
            return [body]

        method = environ['REQUEST_METHOD']
        path = environ.get('PATH_INFO', '')
        if path in PUBLIC_FILES and method in ('GET', 'HEAD'):
            filename, mime = PUBLIC_FILES[path]
            data = (ROOT / filename).read_bytes()
            start_response('200 OK', [('Content-Type', mime + '; charset=utf-8'),
                                      ('Content-Length', str(len(data))),
                                      ('Cache-Control', 'no-cache')])
            return [data if method == 'GET' else b'']
        if path == '/health' and method == 'GET':
            return reply('200 OK', {'ready': bool(config['openai_key'])})
        if path != '/chat':
            return reply('404 Not Found', {'error': 'Хуудас олдсонгүй.'})
        if origin and origin not in config['origins']:
            return reply('403 Forbidden', {'error': 'Энэ хаягаас хандах боломжгүй.'})
        if method == 'OPTIONS':
            return reply('204 No Content', None)
        if method != 'POST':
            return reply('405 Method Not Allowed', {'error': 'Хүсэлтийн төрөл буруу байна.'})
        try:
            length = int(environ.get('CONTENT_LENGTH') or 0)
            if not 0 < length <= MAX_BODY or environ.get('CONTENT_TYPE', '').split(';')[0] != 'application/json':
                raise ValueError
            messages = validate_messages(json.loads(environ['wsgi.input'].read(length)))
        except (ValueError, UnicodeError):
            return reply('400 Bad Request', {'error': 'Асуултаа шалгана уу. Нэг асуулт 2000 тэмдэгт хүртэл байна.'})
        if not active.acquire(blocking=False):
            return reply('429 Too Many Requests', {'error': 'AI туслах ачаалалтай байна. Түр хүлээгээд оролдоно уу.'})
        try:
            if not limiter.allow(environ.get('REMOTE_ADDR', 'unknown')):
                return reply('429 Too Many Requests', {'error': 'Хүсэлтийн хязгаарт хүрлээ. Нэг минутын дараа оролдоно уу.'})
            return reply('200 OK', answer(messages, config))
        except (AssistantError, DataError) as exc:
            return reply('503 Service Unavailable', {'error': str(exc)})
        except Exception as exc:
            # Never log request bodies, credentials or HTTP exception URLs.
            logging.error('Assistant request failed (%s)', type(exc).__name__)
            return reply('500 Internal Server Error', {'error': 'Хариулт боловсруулахад алдаа гарлаа. Дахин оролдоно уу.'})
        finally:
            active.release()

    return application


class LocalServer(ThreadingMixIn, WSGIServer):
    daemon_threads = True


if __name__ == '__main__':
    config = settings()
    methodology()  # Check the Node.js calculation engine before accepting traffic.
    if not config['openai_key']:
        print('OPENAI_API_KEY is missing. Set it in the project .env file.')
    with make_server('127.0.0.1', 8001, create_app(config), server_class=LocalServer) as server:
        print('AI assistant API: http://127.0.0.1:8001', flush=True)
        server.serve_forever()
