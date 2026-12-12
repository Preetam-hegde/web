"""Refresh the public DevPulse snapshot without runtime credentials."""
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from xml.etree import ElementTree

NOW = datetime.now(timezone.utc).replace(microsecond=0)
STAMP = NOW.isoformat()
GITHUB = 'https://api.github.com'
FEATURED = {
	'BurntSushi/ripgrep': 'Fast project-wide search with regex and ignore-file support.',
	'astral-sh/uv': 'A fast Python workflow for dependencies, environments and scripts.',
	'oven-sh/bun': 'A JavaScript runtime, package manager, bundler and test runner.',
	'dlvhdr/gh-dash': 'Review pull requests and issues from a terminal dashboard.',
}
SKILLS = {
	'anthropics/skills': 'skills/skill-creator/SKILL.md',
	'openai/skills': 'skills/.curated/figma/SKILL.md',
	'obra/superpowers': 'skills/brainstorming/SKILL.md',
	'vercel-labs/agent-skills': 'skills/react-best-practices/SKILL.md',
}


def fetch(url, token=None):
	headers = {'User-Agent': 'DevPulse/1.0 (https://github.com/Preetam-hegde/web)'}
	if token:
		headers['Authorization'] = f'Bearer {token}'
	with urlopen(Request(url, headers=headers), timeout=16) as response:
		return response.read()


def fetch_json(url, token=None):
	return json.loads(fetch(url, token))


def github(path):
	return fetch_json(GITHUB + path, os.getenv('GITHUB_TOKEN'))


def repo(item, **extra):
	return {
		'name': item['full_name'], 'url': item['html_url'],
		'description': (item.get('description') or '')[:300],
		'language': item.get('language'), 'stars': item['stargazers_count'],
		'created': item['created_at'], 'pushed': item['pushed_at'],
		'license': (item.get('license') or {}).get('spdx_id'),
		'topics': item.get('topics', [])[:10], **extra,
	}


def featured():
	return [repo(github(f'/repos/{name}'), reason=reason) for name, reason in FEATURED.items()]


def skills():
	results = []
	for name, file in SKILLS.items():
		items = github(f'/repos/{name}/git/trees/HEAD?recursive=1')['tree']
		paths = {item['path'] for item in items if item['type'] == 'blob'}
		if file not in paths:
			file = next((path for path in sorted(paths) if path.endswith('/SKILL.md') and path.startswith('skills/')), None)
		if not file:
			continue
		item = github(f'/repos/{name}')
		results.append(repo(item, skill=f"https://github.com/{name}/blob/{item['default_branch']}/{file}"))
	return results


def repo_search(query):
	params = urlencode({'q': query + ' archived:false fork:false', 'sort': 'stars', 'order': 'desc', 'per_page': 30})
	return [repo(item) for item in github('/search/repositories?' + params)['items']]


def hn(feed):
	base = 'https://hacker-news.firebaseio.com/v0/'
	ids = fetch_json(f'{base}{feed}stories.json')[:12]
	with ThreadPoolExecutor(max_workers=5) as pool:
		stories = pool.map(lambda item: fetch_json(f'{base}item/{item}.json'), ids)
		return [story for story in stories if story and story.get('type') == 'story'
				and not story.get('dead') and not story.get('deleted')]


def lobsters():
	return [{
		'title': item['title'], 'url': item['url'] or item['comments_url'],
		'date': item['created_at'], 'source': 'Lobsters', 'tags': item['tags'][:4],
	} for item in fetch_json('https://lobste.rs/hottest.json')[:15]]


def changelog():
	root = ElementTree.fromstring(fetch('https://blog.github.com/changelog/feed/'))
	return [{
		'title': item.findtext('title'), 'url': item.findtext('link'),
		'date': parsedate_to_datetime(item.findtext('pubDate')).isoformat(),
		'source': 'GitHub Changelog', 'tags': [],
	} for item in root.findall('./channel/item')[:12]]


def kev():
	data = fetch_json('https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json')
	return {
		'catalogDate': data['dateReleased'],
		'items': sorted(data['vulnerabilities'], key=lambda item: item['dateAdded'], reverse=True)[:8],
	}


def service(domain):
	data = fetch_json(f'https://{domain}/api/v2/summary.json')
	return {
		'indicator': data['status']['indicator'], 'description': data['status']['description'],
		'incidents': [{'name': item['name'], 'url': item['shortlink'], 'status': item['status']}
					  for item in data['incidents'] if item['status'] not in ('resolved', 'postmortem')][:4],
	}


def arena(config):
	params = urlencode({
		'dataset': 'lmarena-ai/leaderboard-dataset', 'config': config,
		'split': 'latest', 'offset': 0, 'length': 100,
	})
	data = fetch_json('https://datasets-server.huggingface.co/rows?' + params)
	agent = config == 'agent_capability'
	fields = ('index_score', 'index_score_ci_lower', 'index_score_ci_upper', 'session_count') if agent else (
		'rating', 'rating_lower', 'rating_upper', 'vote_count',
	)
	rows = [entry['row'] for entry in data['rows'] if entry['row']['category'] == 'overall']
	if not rows:
		raise ValueError('Arena returned no overall rankings.')
	snapshot_date = max(row['leaderboard_publish_date'] for row in rows)
	models = []
	for row in sorted(rows, key=lambda row: row['rank'] or float('inf')):
		if row['leaderboard_publish_date'] != snapshot_date or not row['rank']:
			continue
		score, low, high, count = (row.get(key) for key in fields)
		if score is None:
			continue
		models.append({
			'name': row['model_name'], 'provider': row.get('organization'), 'license': row.get('license'),
			'rank': int(row['rank']), 'score': round(score, 1), 'low': low, 'high': high, 'count': count,
		})
	if not models:
		raise ValueError('Arena returned no scored models.')
	return {'published': snapshot_date, 'models': models[:20]}


def radar():
	params = urlencode({'dateRange': '7d', 'aggInterval': '1d', 'mitigationProduct': 'DDOS', 'normalization': 'MIN0_MAX'})
	data = fetch_json(
		'https://api.cloudflare.com/client/v4/radar/attacks/layer7/timeseries?' + params,
		os.environ['CLOUDFLARE_RADAR_TOKEN'],
	)['result']
	series = data['serie_0']
	points = [{'at': date, 'value': float(value)} for date, value in zip(series['timestamps'], series['values'], strict=True)]
	if len(points) < 2:
		raise ValueError('Radar returned fewer than two points.')
	return {'points': points, 'updated': data['meta'].get('lastUpdated')}


def sample_repos(snapshot, previous, successful):
	candidates = {
		item['name']: item for feed in ('popular', 'new', 'watch')
		if feed in successful
		for item in snapshot[feed]['data']
	}
	history = previous.get('history', {})
	day = NOW.date().isoformat()
	cutoff = (NOW.date() - timedelta(days=7)).isoformat()
	recent = (NOW.date() - timedelta(days=1)).isoformat()
	rising = []
	for name, item in candidates.items():
		samples = history.setdefault(name, {})
		samples[day] = item['stars']
		baseline = min((date for date in samples if cutoff <= date <= recent), default=None)
		if baseline and item['stars'] > samples[baseline]:
			rising.append({**item, 'gain': item['stars'] - samples[baseline], 'since': baseline})
	snapshot['history'] = {
		name: usable for name, samples in history.items()
		if (usable := {date: stars for date, stars in samples.items() if date >= cutoff})
	}
	if candidates:
		snapshot['rising'] = {
			'at': STAMP,
			'data': sorted(rising, key=lambda item: item['gain'], reverse=True)[:30],
		}


def main():
	output = Path(sys.argv[1])
	previous_path = Path(sys.argv[2]) if len(sys.argv) > 2 else output
	previous = json.loads(previous_path.read_text()) if previous_path.exists() else {}
	snapshot = dict(previous)
	month = (NOW.date() - timedelta(days=30)).isoformat()
	week = (NOW.date() - timedelta(days=7)).isoformat()
	sources = {
		'featured': featured, 'skills': skills,
		'popular': lambda: repo_search(f'stars:>500 pushed:>={month}'),
		'new': lambda: repo_search(f'created:>={month} stars:>5'),
		'watch': lambda: repo_search(f'created:>={week} stars:>2'),
		'lobsters': lobsters, 'changelog': changelog, 'kev': kev,
		'githubStatus': lambda: service('www.githubstatus.com'),
		'cloudflareStatus': lambda: service('www.cloudflarestatus.com'),
		'arenaText': lambda: arena('text'),
		'arenaWebdev': lambda: arena('webdev'),
		'arenaAgent': lambda: arena('agent_capability'),
		**{f'hn-{feed}': (lambda feed=feed: hn(feed)) for feed in ('top', 'new', 'ask', 'show')},
	}
	if os.getenv('CLOUDFLARE_RADAR_TOKEN'):
		sources['radar'] = radar
	successful = set()
	with ThreadPoolExecutor(max_workers=5) as pool:
		jobs = {key: pool.submit(loader) for key, loader in sources.items()}
		for key, job in jobs.items():
			try:
				snapshot[key] = {'at': STAMP, 'data': job.result()}
				successful.add(key)
			except Exception as error:
				print(f'{key}: {type(error).__name__}: {error}', file=sys.stderr)
	if not successful:
		raise SystemExit('No feeds refreshed. The existing snapshot was preserved.')
	sample_repos(snapshot, previous, successful)
	output.parent.mkdir(parents=True, exist_ok=True)
	output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
	main()
