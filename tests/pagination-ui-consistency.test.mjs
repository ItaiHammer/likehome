import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

const search = read('app/search/page.tsx');
const rewards = read('app/MyBookings/rewards/history/page.tsx');
const personalMessages = read('app/messages/_components/MessageHub.tsx');
const customers = read('app/property-dashboard/customers/CustomersDashboard.tsx');
const ownerMessages = read('app/property-dashboard/messages/OwnerMessagesDashboard.tsx');
const shared = read('app/_components/Pagination.tsx');
const client = read('app/_components/ClientPagination.tsx');
const styles = read('app/_components/paginationStyles.ts');

test('search, rewards history and personal messages all use default shared pagination styling', () => {
  for (const source of [search, rewards, personalMessages]) {
    assert.match(source, /<Pagination\b/);
    assert.doesNotMatch(source, /<Pagination[^>]*size="sm"/);
  }
  assert.match(rewards, /label="Activity pages"/);
});

test('business customer and sent-message paging use matching client controls', () => {
  assert.match(customers, /<ClientPagination\b/);
  assert.match(ownerMessages, /<ClientPagination\b/);
  assert.match(customers, /onChange=\{changePage\}/);
  assert.match(ownerMessages, /setSelectedMessageId\(null\)/);
  assert.doesNotMatch(customers, /function pageItems\(/);
  assert.doesNotMatch(ownerMessages, /function pageItems\(/);
});

test('server link pagination and client button pagination share Search visual tokens', () => {
  assert.match(shared, /import \{ looks, focusRing, type PaginationSize \} from "\.\/paginationStyles"/);
  assert.match(client, /import \{ focusRing, looks \} from "\.\/paginationStyles"/);
  assert.match(client, /const look = looks\.md/);
  assert.match(styles, /border-blue bg-blue text-on-blue/);
  assert.match(styles, /hover:border-blue hover:text-blue/);
  assert.match(client, /visiblePages\(current, pages\)/);
  assert.match(client, /aria-current=\{page === current \? "page" : undefined\}/);
  assert.match(client, /onClick=\{\(\) => onChange\(page\)\}/);
  assert.match(client, /pages <= 1/);
});
