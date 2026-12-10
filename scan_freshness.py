"""Build the browser's exchange calendar and guard against duplicate scheduled scans."""
import datetime as dt
import json
import os
import sys
from pathlib import Path

import pandas_market_calendars as mcal
from screener import expected_session_date

DATA = Path('data')


def is_saved(expected, data=DATA):
    try:
        status = json.loads((data / 'scan_status.json').read_text(encoding='utf-8'))
        return (status.get('ok') is True and status.get('market_date') == expected
                and (data / 'last_updated.txt').read_text(encoding='utf-8').strip() == expected
                and (data / 'results.csv').stat().st_size > 0)
    except (OSError, ValueError, AttributeError):
        return False


def write_calendar(now):
    start = f'{now.year - 1}-01-01'
    end = f'{now.year + 2}-12-31'
    days = mcal.get_calendar('NYSE').schedule(start_date=start, end_date=end).index
    payload = {'start': start, 'end': end, 'sessions': [day.date().isoformat() for day in days]}
    (DATA / 'market_sessions.json').write_text(
        json.dumps(payload, separators=(',', ':')) + '\n', encoding='utf-8')


def scan_needed(expected, event, mode='', data=DATA):
    force = event == 'workflow_dispatch' and mode in ('', 'force')
    return force or not is_saved(expected, data)


if __name__ == '__main__':
    now = dt.datetime.now(dt.timezone.utc)
    if sys.argv[1:] == ['calendar']:
        write_calendar(now)
    else:
        expected = expected_session_date(now)
        event = os.getenv('GITHUB_EVENT_NAME', '')
        mode = os.getenv('SCAN_MODE', '')
        cron = os.getenv('SCAN_CRON', '')
        needed = scan_needed(expected, event, mode)
        print(f'Started UTC: {now.isoformat()}; event: {event}; cron: {cron or "-"}; '
              f'mode: {mode or "automatic"}; US market session: {expected}; scan needed: {needed}')
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as out:
            print('needed=' + str(needed).lower(), file=out)
