import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutFor } from '@/hooks/useLayout';

test('each kind of device gets its own layout', () => {
  assert.equal(layoutFor(360, 640), 'phone');
  assert.equal(layoutFor(430, 932), 'phone');
  assert.equal(layoutFor(844, 390), 'landscape');
  assert.equal(layoutFor(932, 430), 'landscape');
  assert.equal(layoutFor(768, 1024), 'tablet');
  assert.equal(layoutFor(820, 1180), 'tablet');
  assert.equal(layoutFor(1024, 768), 'tabletWide');
  assert.equal(layoutFor(1180, 820), 'tabletWide');
  assert.equal(layoutFor(1366, 768), 'desktop');
  assert.equal(layoutFor(1440, 900), 'desktop');
  assert.equal(layoutFor(1920, 1080), 'wide');
});
