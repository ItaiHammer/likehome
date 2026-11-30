import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('Account overview shows only three transactions while full history remains available', () => {
  const src = read('app/MyBookings/_components/AccountTabContent.tsx');
  assert.match(src, /transactions\.slice\(0, 3\)\.map/);
  assert.match(src, /transactions\.length > 3/);
  assert.match(src, /transactions\.map\(\(tx\) =>/);
  assert.match(src, /View all \{transactions\.length\} transactions/);
  assert.match(src, />Status<\/p>/);
});

test('Account reward balance uses the existing LikeHome leaf asset', () => {
  const src = read('app/MyBookings/_components/AccountTabContent.tsx');
  assert.match(src, /<Image src="\/rewards\/leaf\.png" alt=""/);
  assert.ok(fs.existsSync(path.join(root, 'public/rewards/leaf.png')));
  assert.match(src, /pointsNumber\(pointsBalance\)/);
});

test('Cancellation confirmation has safe Keep and red destructive action', () => {
  const src = read('app/MyBookings/_components/CancelBooking.tsx');
  assert.match(src, /variant="secondary" onClick=\{close\}[\s\S]*?Keep reservation/);
  assert.match(src, /onClick=\{confirm\}[\s\S]*?!bg-\[#a62330\][\s\S]*?Cancel reservation/);
});

test('Room options constrain intrinsic width and allow long room names to wrap', () => {
  const src = read('app/reserve/[slug]/RoomOptions.tsx');
  assert.match(src, /grid-cols-\[minmax\(0,1fr\)_auto\]/);
  assert.match(src, /w-full min-w-0 max-w-full/);
  assert.match(src, /\[overflow-wrap:anywhere\]/);
  assert.match(src, /break-words text-base font-semibold/);
  assert.match(src, /sm:col-start-3 sm:inline-flex/);
  const stay = read('app/reserve/[slug]/StayReservation.tsx');
  assert.match(stay, /min-w-0 w-full max-w-full scroll-mt-6/);
});

test('Shared section titles are 32px and search eyebrows follow the page pattern', () => {
  const shared = read('app/_components/ui/Display.tsx');
  assert.match(shared, /<Heading id=\{id\} className="font-serif text-\[32px\] leading-10 text-ink"/);
  const stay = read('app/reserve/[slug]/StayReservation.tsx');
  for (const name of ['About this property', 'Amenities', 'Find the best stay for you']) {
    assert.match(stay, new RegExp(`text-\\[32px\\][^>]*>${name}<\\/h2>`));
  }
  assert.match(read('app/search/page.tsx'), /text-xs font-semibold uppercase tracking-\[0\.08em\] text-blue">Search results/);
});

test('Account forms have associated labels and readable controls', () => {
  const src = read('app/MyBookings/_components/AccountTabContent.tsx');
  for (const name of ['phone', 'street', 'city', 'state', 'zip', 'card-number', 'card-expiry', 'card-cvc']) {
    assert.match(src, new RegExp(`htmlFor="account-${name}"`));
    assert.match(src, new RegExp(`id="account-${name}"`));
  }
  assert.match(src, /h-10 w-full min-w-0 rounded-md/);
  assert.match(src, /text-on-blue hover:bg-blue-dark/);
});

test('No sitewide coming-soon footer message remains', () => {
  assert.doesNotMatch(read('app/_components/SiteChrome.tsx'), /pages coming soon/);
});

test('Demo-only role selector and sample data are not removed in the UI cleanup', () => {
  assert.match(read('app/layout.tsx'), /DevRoleSwitch/);
  assert.ok(fs.existsSync(path.join(root, 'app/listings/mock/data.ts')));
});
