import io
import json
import unittest
from time import monotonic
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlparse

from assistant_backend.assistant import AssistantError, ask
from assistant_backend.data import PublicDatabase, SurveyTools, summarize
from assistant_backend.server import create_app
from assistant_backend.site_help import get_site_help


RECORD = {
    'id': '00000000-0000-0000-0000-000000000001', 'created_at': '2026-12-01T00:00:00+00:00',
    'year': 2026, 'aimag': 'Сүхбаатар', 'soum_id': '42222', 'soum_name': 'Сүхбаатар',
    'inputs': {'hazard': {}, 'exposure': {}, 'vulnerability': {},
               'capacity': {'c1': {'wildfire': 1, 'flood': 3}, 'c2': {'wildfire': 2}}},
    'methodology_id': 'excel-v1', 'thresholds': None,
}
CONFIG = {'openai_key': 'test-key', 'model': 'gpt-6.1-terra', 'supabase_url': 'https://test.invalid',
          'supabase_key': 'sb_publishable_test', 'origins': {'https://example.test'}, 'requests_per_minute': 20}
QUESTION = 'Сүхбаатар, Сүхбаатрын чадавхын үнэлгээ ямар үзүүлэлтүүдээрээ илүү дутмаг байна?'
SCOPE = {'aimag': 'Сүхбаатар', 'soum_id': '42222', 'year': None, 'latest': False,
         'component': 'capacity', 'hazard_id': None, 'indicator_id': None, 'assessment_id': None}


def fake_database(url, headers, deadline, payload=None):
    parsed = urlparse(url)
    params = parse_qs(parsed.query)
    table = parsed.path.split('/')[-1]
    if table == 'soums':
        if 'id' in params:
            return []
        return [{'id': '34301', 'aimag': 'Сэлэнгэ', 'name': 'Сүхбаатар'},
                {'id': '42222', 'aimag': 'Сүхбаатар', 'name': 'Сүхбаатар'},
                {'id': '51119', 'aimag': 'Улаанбаатар', 'name': 'Сүхбаатар'}]
    if table == 'published_assessments':
        if 'id' in params:
            return []
        if params.get('soum_id') != ['eq.42222']:
            raise AssertionError('Wrong location')
        return [{key: value for key, value in RECORD.items() if key != 'methodology_id'}]
    if table == 'assessments':
        return [{'id': RECORD['id'], 'methodology_id': 'excel-v1'}]
    raise AssertionError('Unexpected read')


class MemoryDatabase:
    def __init__(self):
        self.locations = [
            {'id': '42222', 'aimag': 'Сүхбаатар', 'name': 'Сүхбаатар'},
            {'id': '42201', 'aimag': 'Сүхбаатар', 'name': 'Баруун-Урт'},
            {'id': '34301', 'aimag': 'Сэлэнгэ', 'name': 'Сүхбаатар'},
            {'id': '51119', 'aimag': 'Улаанбаатар', 'name': 'Сүхбаатар'},
        ]
        self.rows = [RECORD,
                     {**RECORD, 'id': '00000000-0000-0000-0000-000000000002', 'year': 2025,
                      'created_at': '2025-11-01T00:00:00+00:00', 'inputs': {'capacity': {'c1': {'wildfire': 3}}}},
                     {**RECORD, 'id': '00000000-0000-0000-0000-000000000003', 'aimag': 'Сэлэнгэ',
                      'soum_id': '34301', 'inputs': {'capacity': {'c1': {'wildfire': 2}}}},
                     {**RECORD, 'id': '00000000-0000-0000-0000-000000000004', 'aimag': 'Улаанбаатар',
                      'soum_id': '51119', 'methodology_id': 'other'},
                     {**RECORD, 'id': '00000000-0000-0000-0000-000000000005', 'soum_id': None,
                      'soum_name': None, 'year': None, 'inputs': {'capacity': {'c1': {'wildfire': 1}}}}]

    def assessments(self, filters, latest=False, include_inputs=True):
        rows = [row for row in self.rows if all(str(row[key]) == value.removeprefix('eq.') for key, value in filters.items())]
        if latest:
            rows = sorted(rows, key=lambda row: (row['created_at'], row['id']), reverse=True)[:1]
        for row in rows:
            yield row if include_inputs else {key: value for key, value in row.items() if key not in ('inputs', 'thresholds')}


class AssistantTests(unittest.TestCase):
    def test_partial_capacity_is_not_a_low_rating(self):
        second = {**RECORD, 'id': '00000000-0000-0000-0000-000000000002',
                  'inputs': {'capacity': {'c1': {'wildfire': 1}}}}
        unsupported = {**RECORD, 'id': '00000000-0000-0000-0000-000000000003', 'methodology_id': 'future'}
        result = summarize([RECORD, second, unsupported], 'capacity', None, None)
        indicators = {indicator['id']: indicator for indicator in result['indicators']}
        self.assertEqual(result['assessment_count'], 3)
        self.assertEqual(result['excel_v1_count'], 2)
        self.assertEqual(result['unsupported_methodology_count'], 1)
        self.assertEqual(indicators['c1']['answered'], 3)
        self.assertEqual(indicators['c1']['missing'], 15)
        self.assertEqual(indicators['c1']['rating_1'], 2)
        self.assertAlmostEqual(indicators['c1']['mean_answered'], 5 / 3, places=3)
        self.assertIsNone(indicators['c3']['mean_answered'])
        self.assertEqual(indicators['c3']['rating_1'], 0)
        self.assertEqual(result['total_answered'], 4)
        self.assertEqual(result['total_slots'], 990)
        self.assertAlmostEqual(result['official_indices']['capacity'], 7 / 18, places=3)
        self.assertEqual(result['indicators'][0]['id'], 'c1')
        empty = summarize([], 'capacity', None, None)
        self.assertEqual(empty['assessment_count'], 0)
        self.assertNotIn('official_indices', empty)

    @patch('assistant_backend.data.request_json', side_effect=fake_database)
    def test_geographic_filter_and_methodology(self, request):
        database = PublicDatabase(CONFIG['supabase_url'], CONFIG['supabase_key'], monotonic() + 20)
        tools = SurveyTools(database)
        locations = tools.find_locations('сүхбаатар', None)
        self.assertEqual(locations['location_match_count'], 3)
        self.assertEqual(tools.find_locations('Сүхбаатар', 'СҮХБААТАР')['locations'][0]['id'], '42222')
        result = tools.get_assessment_summary(**SCOPE)
        self.assertEqual(result['scope']['soum_id'], '42222')
        self.assertEqual(result['recent_sources'][0]['id'], RECORD['id'])
        self.assertEqual(result['total_answered'], 3)
        for call in request.call_args_list:
            params = parse_qs(urlparse(call.args[0]).query)
            self.assertNotIn('owner_id', params.get('select', [''])[0])
        with self.assertRaises(ValueError):
            tools.get_assessment_summary(**{**SCOPE, 'aimag': 'Сэлэнгэ'})

    @patch('assistant_backend.data.request_json', side_effect=fake_database)
    def test_model_tool_round_trip(self, _request):
        attempts = []

        def openai_request(url, headers, deadline, payload):
            attempts.append(payload)
            if len(attempts) == 1:
                return {'status': 'completed', 'output': [{'type': 'function_call', 'call_id': 'call1',
                         'name': 'find_locations', 'arguments': json.dumps({'query': 'Сүхбаатар', 'aimag': None})}]}
            if len(attempts) == 2:
                self.assertEqual(payload['input'][-1]['type'], 'function_call_output')
                return {'status': 'completed', 'output': [{'type': 'function_call', 'call_id': 'call2',
                         'name': 'get_assessment_summary', 'arguments': json.dumps(SCOPE)}]}
            summary = json.loads(payload['input'][-1]['output'])
            self.assertEqual(summary['scope']['soum_id'], '42222')
            self.assertEqual(summary['total_answered'], 3)
            self.assertFalse(payload['store'])
            return {'status': 'completed', 'output': [{'type': 'message', 'content': [
                {'type': 'output_text', 'text': 'Сүхбаатар сумын үнэлгээний дүн.'}]}]}

        result = ask([{'role': 'user', 'content': QUESTION}], CONFIG, request=openai_request)
        self.assertEqual(len(attempts), 3)
        self.assertEqual(result['sources'][0]['id'], RECORD['id'])
        self.assertIn('Сүхбаатар', result['answer'])

    def test_direct_chat_files(self):
        app = create_app(CONFIG)
        for path, expected in [('/', b'data-direct="true"'), ('/src/assistant.js', b'assistant-form'),
                               ('/src/style.css', b'assistant-chat'), ('/.env', None),
                               ('/src/../assistant_backend/config.py', None)]:
            status = []
            body = b''.join(app({'REQUEST_METHOD': 'GET', 'PATH_INFO': path},
                                lambda code, headers: status.append(code)))
            self.assertEqual(status, ['200 OK' if expected else '404 Not Found'])
            if expected:
                self.assertIn(expected, body)

    def test_website_api_contract(self):
        app = create_app(CONFIG, lambda messages, config: {'answer': 'Хариулт', 'sources': []})
        body = json.dumps({'messages': [{'role': 'user', 'content': QUESTION}]}).encode()

        def call(origin='https://example.test', method='POST', content=body):
            status = []
            response = app({'REQUEST_METHOD': method, 'PATH_INFO': '/chat', 'HTTP_ORIGIN': origin,
                            'CONTENT_LENGTH': str(len(content)), 'CONTENT_TYPE': 'application/json',
                            'wsgi.input': io.BytesIO(content), 'REMOTE_ADDR': '127.0.0.1'},
                           lambda code, headers: status.extend([code, dict(headers)]))
            return status, b''.join(response)

        status, _ = call(method='OPTIONS')
        self.assertEqual(status[0], '204 No Content')
        self.assertEqual(status[1]['Access-Control-Allow-Origin'], 'https://example.test')
        self.assertEqual(call(origin='https://untrusted.test')[0][0], '403 Forbidden')
        self.assertEqual(call(content=b'{}')[0][0], '400 Bad Request')
        status, response = call()
        self.assertEqual(status[0], '200 OK')
        self.assertEqual(json.loads(response)['answer'], 'Хариулт')
        for _ in range(4):
            self.assertEqual(call()[0][0], '200 OK')
        self.assertEqual(call()[0][0], '429 Too Many Requests')

    def test_site_help_and_coverage(self):
        tools = SurveyTools(MemoryDatabase())
        self.assertIn('JSON', ' '.join(get_site_help('data')['details']))
        self.assertEqual(tools.get_methodology(None)['component_weight'], 0.33)
        coverage = tools.get_data_coverage(None, None, None, 'missing', 0, 40)
        self.assertEqual(coverage['assessment_count'], 5)
        self.assertEqual(coverage['catalogue_units'], 4)
        self.assertEqual(coverage['reported_units'], 3)
        self.assertEqual(coverage['records_without_catalogue_soum'], 1)
        self.assertEqual(coverage['coverage_pct'], 75)
        self.assertEqual(coverage['locations'][0]['id'], '42201')
        filtered = tools.get_data_coverage('Сүхбаатар', None, 2025, 'reported', 0, 40)
        self.assertEqual(filtered['assessment_count'], 1)
        self.assertEqual(filtered['coverage_pct'], 50)
        listing = tools.list_assessments('Сүхбаатар', None, None, 1, 1)
        self.assertEqual(listing['assessment_count'], 3)
        self.assertTrue(listing['has_more'])
        self.assertEqual(listing['assessments'][0]['id'], RECORD['id'])

    def test_rank_areas_and_compare_years(self):
        tools = SurveyTools(MemoryDatabase())
        result = tools.compare_assessments(None, None, 2026, 'aimag', 'capacity', 'wildfire', 'c1', False, 'asc', 0, 40)
        self.assertEqual([row['label'] for row in result['groups']], ['Сүхбаатар', 'Сэлэнгэ'])
        self.assertEqual([row['value'] for row in result['groups']], [1, 2])
        self.assertEqual(result['groups_without_value'], 1)
        official = tools.compare_assessments(None, None, 2026, 'soum', 'risk', 'wildfire', None, False, 'desc', 0, 40)
        self.assertEqual([row['group'] for row in official['groups']], ['34301', '42222'])
        self.assertAlmostEqual(official['groups'][1]['value'], -0.99)
        years = tools.compare_assessments(None, None, None, 'year', 'capacity', 'wildfire', None, False, 'desc', 0, 40)
        self.assertEqual(years['ungrouped_assessment_count'], 1)
        self.assertFalse(years['same_reporting_areas_across_years'])
        scope_years = tools.compare_assessments('Сүхбаатар', '42222', None, 'year', 'capacity', 'wildfire', 'c1', False, 'desc', 0, 40)
        self.assertTrue(scope_years['same_reporting_areas_across_years'])
        self.assertEqual([row['value'] for row in scope_years['groups']], [3, 1])

    def test_openai_credit_error(self):
        def openai_request(*args):
            error = io.BytesIO(b'{"error":{"code":"credit_balance_exhausted"}}')
            raise HTTPError('https://api.openai.com/v1/responses', 429, 'Too Many Requests', {}, error)

        with self.assertRaisesRegex(AssistantError, 'кредит дууссан'):
            ask([{'role': 'user', 'content': QUESTION}], CONFIG, request=openai_request)

    def test_general_tool_round_trip(self):
        calls = [
            ('get_site_help', {'topic': 'data'}),
            ('get_data_coverage', {'aimag': None, 'soum_id': None, 'year': None, 'locations': 'missing', 'offset': 0, 'limit': 40}),
            ('compare_assessments', {'aimag': None, 'soum_id': None, 'year': 2026, 'group_by': 'aimag',
                                     'metric': 'capacity', 'hazard_id': 'wildfire', 'indicator_id': 'c1',
                                     'latest_per_group': False, 'order': 'asc', 'offset': 0, 'limit': 40}),
        ]
        observed = []

        def openai_request(url, headers, deadline, payload):
            last = payload['input'][-1]
            if last.get('type') == 'function_call_output':
                observed.append(json.loads(last['output']))
            if len(observed) == len(calls):
                return {'status': 'completed', 'output': [{'type': 'message', 'content': [
                    {'type': 'output_text', 'text': 'Үнэлгээний хамрагдалт, харьцуулалт.'}]}]}
            name, arguments = calls[len(observed)]
            return {'status': 'completed', 'output': [{'type': 'function_call',
                    'call_id': f'call{len(observed)}', 'name': name, 'arguments': json.dumps(arguments)}]}

        result = ask([{'role': 'user', 'content': 'Үнэлгээний хамрагдалт болон аймгийн харьцуулалт ямар байна?'}], CONFIG,
                     request=openai_request, database_factory=lambda *args: MemoryDatabase())
        self.assertIn('JSON', ' '.join(observed[0]['details']))
        self.assertEqual(observed[1]['missing_units'], 1)
        self.assertEqual(observed[2]['groups'][0]['label'], 'Сүхбаатар')
        self.assertGreater(len(result['sources']), 0)


if __name__ == '__main__':
    unittest.main()
