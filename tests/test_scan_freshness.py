import json
import tempfile
import unittest
from pathlib import Path

from scan_freshness import is_saved, scan_needed


class ScheduledScanGuard(unittest.TestCase):
    def test_only_confirmed_matching_date_can_skip(self):
        with tempfile.TemporaryDirectory() as temp:
            data = Path(temp)
            self.assertFalse(is_saved('2026-12-07', data))
            (data / 'last_updated.txt').write_text('2026-12-07\n')
            status = data / 'scan_status.json'
            status.write_text(json.dumps({'ok': True, 'market_date': '2026-12-07'}))
            self.assertFalse(is_saved('2026-12-07', data))
            (data / 'results.csv').write_text('ticker\n')  # zero matches, but valid
            self.assertTrue(is_saved('2026-12-07', data))
            self.assertTrue(scan_needed('2026-12-07', 'workflow_dispatch', 'force', data))
            self.assertFalse(scan_needed('2026-12-07', 'workflow_dispatch', 'if-stale', data))
            self.assertFalse(scan_needed('2026-12-07', 'schedule', '', data))
            self.assertTrue(scan_needed('2026-12-08', 'workflow_dispatch', 'if-stale', data))
            self.assertFalse(is_saved('2026-12-08', data))
            status.write_text(json.dumps({'ok': False, 'market_date': '2026-12-07'}))
            self.assertFalse(is_saved('2026-12-07', data))
            status.write_text('{')
            self.assertFalse(is_saved('2026-12-07', data))
