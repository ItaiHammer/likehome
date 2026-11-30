import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('both homepage points cards display the existing rewards leaf without changing the balance', () => {
  for (const file of ['app/_components/home/TravelerSummary.tsx', 'app/_components/home/TravelHome.tsx']) {
    const contents = source(file);
    assert.match(contents, /src="\/rewards\/leaf\.png"/);
    assert.match(contents, /alt=""/);
    assert.match(contents, /\{value\}/);
  }
});

test('reward cards keep their aligned action row but use a shorter minimum height', () => {
  const card = source('app/_components/rewards/RewardCard.tsx');
  assert.match(card, /min-h-\[210px\]/);
  assert.doesNotMatch(card, /min-h-\[255px\]/);
  assert.match(card, /mt-auto flex min-h-\[30px\]/);
});
