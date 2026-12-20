import json
import subprocess
from collections import Counter, defaultdict
from datetime import datetime
from functools import cached_property, lru_cache
from time import monotonic
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from uuid import UUID

from .config import ROOT


class DataError(Exception):
    pass


def request_json(url, headers, deadline, payload=None):
    remaining = deadline - monotonic()
    if remaining <= 0:
        raise TimeoutError
    data = None if payload is None else json.dumps(payload, ensure_ascii=False).encode('utf-8')
    request = Request(url, data=data, headers=headers)
    with urlopen(request, timeout=min(remaining, 45)) as response:
        return json.load(response)


def risk_core(script, payload=None):
    """Use the website's canonical methodology and score engine from Python."""
    result = subprocess.run(
        ['node', '-e', "const C = require('./src/risk-core.js'); " + script],
        cwd=ROOT, input=json.dumps(payload), capture_output=True,
        encoding='utf-8', check=True, timeout=10,
    )
    return json.loads(result.stdout)


@lru_cache(maxsize=1)
def methodology():
    return risk_core('console.log(JSON.stringify({hazards: C.HAZARDS, sheets: C.SHEETS, '
                     'thresholds: C.defaultThresholds(), risk_range: C.riskRange(), '
                     'component_weight: C.COMPONENT_WEIGHT}))')


class PublicDatabase:
    def __init__(self, url, key, deadline):
        self.url = url + '/rest/v1/'
        self.headers = {'apikey': key, 'Accept': 'application/json'}
        self.deadline = deadline

    def get(self, table, params):
        try:
            rows = request_json(self.url + table + '?' + urlencode(params), self.headers, self.deadline)
        except (URLError, ValueError, OSError) as exc:
            raise DataError('Өгөгдлийн сантай холбогдож чадсангүй.') from exc
        if not isinstance(rows, list):
            raise DataError('Өгөгдлийн сангаас буруу хариу ирлээ.')
        return rows

    def pages(self, table, fields, filters, page_size=50):
        cursor = None
        while True:
            params = {'select': fields, 'order': 'id.asc', 'limit': page_size, **filters}
            if cursor is not None:
                params['id'] = 'gt.' + cursor
            rows = self.get(table, params)
            if not rows:
                return
            if cursor is not None and rows[-1]['id'] <= cursor:
                raise DataError('Өгөгдлийн жагсаалтыг бүрэн уншиж чадсангүй.')
            yield rows
            cursor = rows[-1]['id']

    @cached_property
    def locations(self):
        return [row for page in self.pages('soums', 'id,aimag,name', {}, 100) for row in page]

    def assessments(self, filters, latest=False, include_inputs=True):
        fields = 'id,created_at,year,aimag,soum_id,soum_name'
        if include_inputs:
            fields += ',inputs,thresholds'
        if latest or 'id' in filters:
            pages = [self.get('published_assessments', {
                'select': fields, 'order': 'created_at.desc,id.desc', 'limit': 1, **filters,
            })]
        else:
            pages = self.pages('published_assessments', fields, filters)
        for rows in pages:
            if not rows:
                continue
            methods = self.get('assessments', {
                'select': 'id,methodology_id',
                'id': 'in.(' + ','.join(row['id'] for row in rows) + ')',
            })
            by_id = {row['id']: row['methodology_id'] for row in methods}
            if any(row['id'] not in by_id for row in rows):
                raise DataError('Үнэлгээ унших явцад өгөгдөл өөрчлөгдлөө. Дахин оролдоно уу.')
            for row in rows:
                yield {**row, 'methodology_id': by_id[row['id']]}


def distribution(counts, slots):
    answered = sum(counts.values())
    rating_sum = sum(rating * count for rating, count in counts.items())
    return {
        'answered': answered,
        'missing': slots - answered,
        'rating_1': counts[1], 'rating_2': counts[2], 'rating_3': counts[3],
        'mean_answered': round(rating_sum / answered, 3) if answered else None,
    }


def read_rating(inputs, sheet, indicator, hazard):
    rating = inputs.get(sheet, {}).get(indicator, {}).get(hazard)
    return rating if type(rating) is int and 1 <= rating <= 3 else None


def aggregate_cells(records):
    method = methodology()
    cells = {}
    for sheet_id, sheet in method['sheets'].items():
        for indicator in sheet['indicators']:
            for hazard in method['hazards']:
                key = (sheet_id, indicator['id'], hazard['id'])
                cells[key] = Counter(rating for row in records
                                     if (rating := read_rating(row['inputs'], *key)) is not None)
    return cells


def score_input(cells, count):
    return {'totals': [[*key, sum(rating * n for rating, n in ratings.items())]
                       for key, ratings in cells.items() if ratings], 'count': count}


def official_reports(groups):
    if not groups:
        return []
    return risk_core("const p = JSON.parse(require('fs').readFileSync(0, 'utf8')); "
                     "console.log(JSON.stringify(p.map(g => C.computeAverage(g.totals, g.count))))", groups)


def recent_records(records):
    return sorted(records, key=lambda row: (datetime.fromisoformat(row['created_at']), row['id']), reverse=True)


def source_details(row):
    return {key: row[key] for key in ('id', 'year', 'aimag', 'soum_id', 'soum_name', 'created_at', 'methodology_id')}


def summarize(records, component, hazard_id, indicator_id, own_thresholds=False):
    method = methodology()
    sheets = method['sheets']
    hazards = method['hazards']
    valid = [row for row in records if row['methodology_id'] == 'excel-v1']
    count = len(valid)

    result = {
        'assessment_count': len(records), 'excel_v1_count': count,
        'unsupported_methodology_count': len(records) - count,
        'survey_years': sorted({row['year'] for row in valid if row['year'] is not None}),
        'undated_count': sum(row['year'] is None for row in valid),
        'reporting_area_count': len({(row['aimag'], row['soum_id']) for row in valid if row['aimag']}),
        'methodology_counts': dict(Counter(row['methodology_id'] for row in records)),
        'recent_sources': [source_details(row) for row in recent_records(records)[:5]],
    }
    if not count:
        return result

    cells = aggregate_cells(valid)
    report, = official_reports([score_input(cells, count)])
    thresholds = valid[0]['thresholds'] if own_thresholds and count == 1 else None
    thresholds = thresholds or method['thresholds']
    scores = []
    for row in report['rows']:
        available = {sheet: any(cells[(sheet, indicator['id'], row['id'])]
                                for indicator in sheets[sheet]['indicators']) for sheet in sheets}
        risk = row['risk'] if any(available.values()) else None
        scores.append({'hazard': row['name'], 'hazard_id': row['id'],
                       **{sheet: round(row[sheet], 3) if available[sheet] else None for sheet in sheets},
                       'risk': round(risk, 3) if risk is not None else None,
                       'risk_level': None if risk is None else 'Бага' if risk < thresholds[0] else
                       'Дунд' if risk < thresholds[1] else 'Их'})
    result.update({
        'official_indices': {key: round(value, 3) for key, value in report['idx'].items()},
        'official_scores_follow_website_formula_blank_as_zero': True,
        'thresholds': thresholds,
        'hazard_scores': [row for row in scores if not hazard_id or row['hazard_id'] == hazard_id],
        'total_answered': sum(sum(ratings.values()) for ratings in cells.values()),
        'total_slots': len(cells) * count,
        'component_answered': {sheet: sum(sum(ratings.values()) for key, ratings in cells.items() if key[0] == sheet)
                               for sheet in sheets},
    })

    if component:
        sheet = sheets[component]
        selected_hazards = [hazard for hazard in hazards if not hazard_id or hazard['id'] == hazard_id]
        indicators = []
        for indicator in sheet['indicators']:
            if indicator_id and indicator_id != indicator['id']:
                continue
            ratings = Counter()
            by_hazard = []
            for hazard in selected_hazards:
                values = cells[(component, indicator['id'], hazard['id'])]
                ratings.update(values)
                by_hazard.append({'hazard': hazard['name'], **distribution(values, count)})
            item = {**indicator, **distribution(ratings, count * len(selected_hazards))}
            if indicator_id:
                item['by_hazard'] = by_hazard
            indicators.append(item)
        # Start with the weakest recorded capacity ratings (or the highest other risk factors).
        direction = 1 if component == 'capacity' else -1
        indicators.sort(key=lambda item: (item['mean_answered'] is None,
                                         direction * (item['mean_answered'] or 0)))
        result.update({'component': sheet['title'], 'scale': sheet['scaleNames'], 'indicators': indicators})
    return result


class SurveyTools:
    def __init__(self, database):
        self.database = database

    def find_locations(self, query, aimag):
        match = query.strip().casefold()
        entries = self.database.locations
        aimags = sorted({row['aimag'] for row in entries})
        matches = [row for row in entries if match in row['name'].casefold()
                   and (not aimag or row['aimag'].casefold() == aimag.strip().casefold())]
        return {'aimags': [name for name in aimags if match in name.casefold()],
                'locations': matches[:40], 'location_match_count': len(matches)}

    def get_methodology(self, component):
        method = methodology()
        if component:
            return {**{key: value for key, value in method.items() if key != 'sheets'},
                    'sheet': method['sheets'][component]}
        return method

    def scope_filters(self, aimag, soum_id, year, assessment_id=None):
        filters = {}
        scope = {'aimag': None, 'soum': None, 'year': year, 'assessment_id': assessment_id}
        if aimag:
            names = {row['aimag'].casefold(): row['aimag'] for row in self.database.locations}
            name = names.get(aimag.strip().casefold())
            if not name:
                raise ValueError('Аймаг, нийслэлийн нэрийг байршлын жагсаалтаас шалгана уу.')
            filters['aimag'] = 'eq.' + name
            scope['aimag'] = name
        if soum_id:
            location = next((row for row in self.database.locations if row['id'] == soum_id), None)
            if not location or (scope['aimag'] and location['aimag'] != scope['aimag']):
                raise ValueError('Сум, дүүргийн код болон аймаг, нийслэлийн нэрийг шалгана уу.')
            filters['soum_id'] = 'eq.' + soum_id
            scope.update({'aimag': location['aimag'], 'soum': location['name'], 'soum_id': soum_id})
        if year is not None:
            if type(year) is not int or not 2000 <= year <= 2100:
                raise ValueError('Судалгааны он буруу байна.')
            filters['year'] = 'eq.' + str(year)
        if assessment_id:
            filters['id'] = 'eq.' + str(UUID(assessment_id))
        return scope, filters

    def get_assessment_summary(self, aimag, soum_id, year, latest, component, hazard_id, indicator_id, assessment_id):
        validate_measure(component, hazard_id, indicator_id)
        scope, filters = self.scope_filters(aimag, soum_id, year, assessment_id)
        records = list(self.database.assessments(filters, latest=latest))
        return {'scope': {**scope, 'latest': latest},
                **summarize(records, component, hazard_id, indicator_id, latest or bool(assessment_id))}

    def list_assessments(self, aimag, soum_id, year, offset, limit):
        validate_page(offset, limit)
        scope, filters = self.scope_filters(aimag, soum_id, year)
        rows = recent_records(self.database.assessments(filters, include_inputs=False))
        page = [source_details(row) for row in rows[offset:offset + limit]]
        return {'scope': scope, 'assessment_count': len(rows), 'offset': offset,
                'has_more': offset + len(page) < len(rows), 'assessments': page,
                'recent_sources': page[:15]}

    def get_data_coverage(self, aimag, soum_id, year, locations, offset, limit):
        validate_page(offset, limit)
        if locations not in ('all', 'reported', 'missing', 'none'):
            raise ValueError('Байршлын төлөв буруу байна.')
        scope, filters = self.scope_filters(aimag, soum_id, year)
        catalogue = [row for row in self.database.locations
                     if (not scope['aimag'] or row['aimag'] == scope['aimag'])
                     and (not soum_id or row['id'] == soum_id)]
        rows = list(self.database.assessments(filters, include_inputs=False))
        counts = Counter(row['soum_id'] for row in rows)
        entries = [{**row, 'assessment_count': counts[row['id']]} for row in catalogue]
        groups = defaultdict(list)
        for entry in entries:
            groups[entry['aimag']].append(entry)
        aimags = []
        for name, group in sorted(groups.items()):
            reported = sum(entry['assessment_count'] > 0 for entry in group)
            aimags.append({'aimag': name, 'catalogue_units': len(group), 'reported_units': reported,
                           'missing_units': len(group) - reported,
                           'assessment_count': sum(row['aimag'] == name for row in rows),
                           'coverage_pct': round(reported / len(group) * 100, 2)})
        reported = sum(entry['assessment_count'] > 0 for entry in entries)
        eligible_ids = {entry['id'] for entry in entries}
        selected = [entry for entry in entries if locations == 'all'
                    or (locations == 'reported' and entry['assessment_count'])
                    or (locations == 'missing' and not entry['assessment_count'])]
        selected.sort(key=lambda entry: (entry['aimag'], entry['name'], entry['id']))
        return {'scope': scope, 'assessment_count': len(rows),
                'catalogue_units': len(entries), 'reported_units': reported,
                'missing_units': len(entries) - reported,
                'coverage_pct': round(reported / len(entries) * 100, 2) if entries else None,
                'records_without_catalogue_soum': sum(row['soum_id'] not in eligible_ids for row in rows),
                'survey_year_counts': [{'year': value, 'assessment_count': count} for value, count in Counter(row['year'] for row in rows).items()],
                'methodology_counts': dict(Counter(row['methodology_id'] for row in rows)),
                'by_aimag': aimags, 'location_match_count': len(selected), 'offset': offset,
                'locations': selected[offset:offset + limit], 'has_more': offset + limit < len(selected),
                'recent_sources': [source_details(row) for row in recent_records(rows)[:5]]}

    def compare_assessments(self, aimag, soum_id, year, group_by, metric, hazard_id,
                            indicator_id, latest_per_group, order, offset, limit):
        validate_measure(metric, hazard_id, indicator_id, allow_risk=True)
        validate_page(offset, limit)
        if metric is None or group_by not in ('aimag', 'soum', 'year') or order not in ('asc', 'desc'):
            raise ValueError('Харьцуулах тохиргоо буруу байна.')
        scope, filters = self.scope_filters(aimag, soum_id, year)
        records = list(self.database.assessments(filters))
        return {'scope': scope, **compare_groups(records, group_by, metric, hazard_id, indicator_id,
                                                latest_per_group, order, offset, limit)}


def validate_measure(component, hazard_id, indicator_id, allow_risk=False):
    method = methodology()
    sheets = method['sheets']
    if component and component not in sheets and not (allow_risk and component == 'risk'):
        raise ValueError('Үнэлгээний хэсэг буруу байна.')
    if hazard_id and hazard_id not in {hazard['id'] for hazard in method['hazards']}:
        raise ValueError('Аюулын код буруу байна.')
    if indicator_id and (component not in sheets or indicator_id not in {i['id'] for i in sheets[component]['indicators']}):
        raise ValueError('Үзүүлэлтийн код буруу байна. Арга зүйг шалгана уу.')


def validate_page(offset, limit):
    if type(offset) is not int or offset < 0 or type(limit) is not int or not 1 <= limit <= 40:
        raise ValueError('Хуудасны хэмжээ буруу байна. limit нь 1–40 байна.')


def compare_groups(records, group_by, metric, hazard_id, indicator_id, latest_per_group, order, offset, limit):
    groups = defaultdict(list)
    for row in records:
        group = row[{'aimag': 'aimag', 'soum': 'soum_id', 'year': 'year'}[group_by]]
        if group is not None:
            groups[group].append(row)
    selections = []
    scores = []
    sources = {}
    for group, rows in groups.items():
        recent = recent_records(rows)
        chosen = recent[:1] if latest_per_group else rows
        valid = [row for row in chosen if row['methodology_id'] == 'excel-v1']
        cells = aggregate_cells(valid)
        measure = Counter()
        slots = 0
        for (sheet, indicator, hazard), counts in cells.items():
            if (metric == 'risk' or sheet == metric) and (not hazard_id or hazard == hazard_id) and (not indicator_id or indicator == indicator_id):
                measure.update(counts)
                slots += len(valid)
        data = distribution(measure, slots)
        areas = {(row['aimag'], row['soum_id']) for row in valid if row['aimag']}
        label = str(group)
        if group_by == 'soum':
            label = ', '.join(filter(None, (recent[0]['aimag'], recent[0]['soum_name']))) or label
        exact_mean = sum(rating * n for rating, n in measure.items()) / data['answered'] if data['answered'] else None
        entry = {'group': group, 'label': label, 'assessment_count': len(rows), 'selected_count': len(chosen),
                 'excel_v1_count': len(valid), 'reporting_area_count': len(areas), **data,
                 'value': exact_mean if indicator_id else None}
        if not indicator_id and data['answered']:
            scores.append((entry, score_input(cells, len(valid))))
        selections.append((entry, areas, len(areas) > 0 and all(row['aimag'] for row in valid)))
        sources[group] = [source_details(row) for row in recent_records(valid)[:1]]
    for (entry, _), report in zip(scores, official_reports([payload for _, payload in scores])):
        result = next(row for row in report['rows'] if row['id'] == hazard_id) if hazard_id else report['idx']
        entry['value'] = result[metric]
    available = [entry for entry, _, _ in selections if entry['value'] is not None]
    available.sort(key=lambda entry: (entry['value'] if order == 'asc' else -entry['value'], entry['label']))
    previous = None
    for position, entry in enumerate(available, 1):
        if previous is None or abs(entry['value'] - previous) > 1e-10:
            rank = position
            previous = entry['value']
        entry['rank'] = rank
        entry['value'] = round(entry['value'], 3)
    page = available[offset:offset + limit]
    missing = [entry for entry, _, _ in selections if entry['value'] is None]
    missing.sort(key=lambda entry: entry['label'])
    same_areas = group_by == 'year' and len(selections) > 1 and all(known for _, _, known in selections) and all(
        areas == selections[0][1] for _, areas, _ in selections)
    return {'group_by': group_by, 'metric': metric, 'hazard_id': hazard_id, 'indicator_id': indicator_id,
            'latest_per_group': latest_per_group, 'value_type': 'mean_answered_rating' if indicator_id else 'official_index_blank_as_zero',
            'assessment_count': len(records), 'ungrouped_assessment_count': len(records) - sum(map(len, groups.values())),
            'group_count': len(groups), 'groups_with_value': len(available),
            'groups_without_value': len(missing), 'groups_without_value_sample': missing[:40],
            'same_reporting_areas_across_years': same_areas if group_by == 'year' else None,
            'order': order, 'offset': offset, 'has_more': offset + limit < len(available), 'groups': page,
            'recent_sources': [source for entry in page[:15] for source in sources[entry['group']]]}
