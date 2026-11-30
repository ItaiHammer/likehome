import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (filename) => fs.readFileSync(path.join(root, filename), 'utf8');

const owner = read('app/property-dashboard/account/OwnerAccountClient.tsx');
const theme = read('app/_components/ThemeToggle.tsx');
const hub = read('app/messages/_components/MessageHub.tsx');

test('owner dashboard section headings use consistent 32px DM Serif', () => {
  assert.match(owner, /font-serif text-\[32px\] leading-10 text-ink">Account details<\/h2>/);
  assert.match(owner, /font-serif text-\[32px\] leading-10 text-ink">Portfolio overview<\/h2>/);
});

test('account and portfolio cards stretch together without fixed heights', () => {
  assert.match(owner, /grid items-stretch gap-5 md:grid-cols-2/);
  assert.match(owner, /padding="none" className="flex h-full flex-col justify-between gap-4 p-5 lg:p-6"/);
  assert.match(owner, /padding="none" className="flex h-full flex-col gap-5 p-5 lg:p-6"/);
  assert.doesNotMatch(owner, /min-h-\[\d+px\]|h-\[\d+px\]/);
});

test('duplicate portfolio navigation is gone but editing the name is available', () => {
  assert.doesNotMatch(owner, /Manage listings|View customer history/);
  assert.match(owner, /Edit display name/);
  assert.match(owner, /onSubmit=\{handleSaveName\}/);
});

test('payouts and guest communications and promotions are untouched in this pass', () => {
  assert.match(owner, /Payouts &amp; guest communications/);
  assert.match(owner, /<SoonButton variant="secondary">Payout settings<\/SoonButton>/);
  assert.match(owner, /href=\{PAGE_ROUTES\.OWNER_PROMOTIONS\}/);
});

test('theme toggle describes its next action in both modes', () => {
  assert.match(theme, /dark \? "Switch to light mode" : "Switch to dark mode"/);
  assert.match(theme, /aria-label=\{actionLabel\}/);
  assert.match(theme, /title=\{actionLabel\}/);
  assert.doesNotMatch(theme, /aria-pressed=\{dark\}/);
  assert.match(theme, /root\.dataset\.theme = next/);
});

test('message filters are ordinary All messages and Unread navigation tabs', () => {
  assert.match(hub, /<nav aria-label="Message views"/);
  assert.match(hub, /label: "All messages", unread: false/);
  assert.match(hub, /label: "Unread", unread: true/);
  assert.match(hub, /hubHref\(\{ unread: item\.unread, page: 1 \}\)/);
  assert.match(hub, /aria-current=\{selected \? "page" : undefined\}/);
  assert.match(hub, /buttonClass\("primary"\)/);
  assert.match(hub, /buttonClass\("secondary"\)/);
  assert.doesNotMatch(hub, /border-b-2/);
  assert.doesNotMatch(hub, /filterChipClass|Unread only|"On" : "Off"/);
});
