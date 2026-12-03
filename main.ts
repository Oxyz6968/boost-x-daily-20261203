// Entry program for a make.fun X-boost bounty (Node 22, standard library only, no network).
//
// What the house needs from this program is simple: take the repository's
// POSTS.json and place a copy of it in the output directory. Everything else
// here is this entry's own housekeeping on top of that duty:
//
//   - every listed address is checked against the shape of a real X post URL
//     (https, host x.com, a /<account>/status/<numeric id> path);
//   - the numeric status id of each post is pulled out and reported;
//   - repeated addresses and repeated status ids are flagged, because the
//     same post handed in twice can only waste one of the four slots;
//   - a short per-post summary is printed so a human skimming the run log
//     can see exactly which posts this entry stands behind.
//
// Run locally the same way the grader's layout is mimicked:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const sourcePath = join(botDir, 'POSTS.json');
const targetPath = join(outputDir, 'POSTS.json');

// One listed post, after inspection.
interface PostCheck {
  raw: string;
  account: string | null;
  statusId: string | null;
  problems: string[];
}

// Inspect one address. Anything that is not a string, not parseable as a
// URL, not served over https, not on x.com, or not shaped like a status
// permalink earns a note in `problems` instead of throwing.
function inspectPost(raw: unknown): PostCheck {
  const check: PostCheck = { raw: String(raw), account: null, statusId: null, problems: [] };
  if (typeof raw !== 'string' || raw.trim() === '') {
    check.problems.push('not a non-empty string');
    return check;
  }
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    check.problems.push('not a parseable URL');
    return check;
  }
  if (url.protocol !== 'https:') check.problems.push(`unexpected protocol ${url.protocol}`);
  if (url.hostname !== 'x.com' && url.hostname !== 'www.x.com') {
    check.problems.push(`unexpected host ${url.hostname}`);
  }
  const parts = url.pathname.split('/').filter((piece) => piece !== '');
  if (parts.length === 3 && parts[1] === 'status' && /^[0-9]+$/.test(parts[2])) {
    check.account = parts[0];
    check.statusId = parts[2];
  } else {
    check.problems.push(`path ${url.pathname} is not /<account>/status/<numeric id>`);
  }
  return check;
}

// Read and parse POSTS.json. A file that cannot be read, is not JSON, or
// does not hold a "posts" array is a hard failure: there is no entry
// without the list, so the program stops before copying anything.
function loadPostList(path: string): unknown[] {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    console.error(`cannot read ${path}: ${(err as Error).message}`);
    process.exit(1);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    console.error(`${path} is not valid JSON: ${(err as Error).message}`);
    process.exit(1);
  }
  const posts = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    console.error(`${path} does not contain a "posts" array`);
    process.exit(1);
  }
  return posts;
}

const entries = loadPostList(sourcePath).map(inspectPost);

// Duplicate detection runs over both the literal address and the status id:
// two different spellings of one post still name the same post.
const seenAddresses = new Map<string, number>();
const seenStatusIds = new Map<string, number>();
entries.forEach((entry, index) => {
  const firstAddress = seenAddresses.get(entry.raw);
  if (firstAddress !== undefined) {
    entry.problems.push(`same address as post ${firstAddress + 1}`);
  } else {
    seenAddresses.set(entry.raw, index);
  }
  if (entry.statusId !== null) {
    const firstId = seenStatusIds.get(entry.statusId);
    if (firstId !== undefined) {
      entry.problems.push(`same status id as post ${firstId + 1}`);
    } else {
      seenStatusIds.set(entry.statusId, index);
    }
  }
});

console.log(`POSTS.json lists ${entries.length} post(s):`);
entries.forEach((entry, index) => {
  const label = entry.statusId !== null ? `@${entry.account} status ${entry.statusId}` : 'unrecognized address';
  console.log(`  ${index + 1}. ${label} — ${entry.raw}`);
  for (const problem of entry.problems) console.log(`     ! ${problem}`);
});

const validCount = entries.filter((entry) => entry.problems.length === 0).length;
console.log(`summary: ${validCount} of ${entries.length} post(s) pass every check.`);

// Scoring outlook. This program is never scored itself; the house reads the
// engagement of the listed posts from X and awards 2 points for each repost
// and each quote of them, and 1 point for each like. So the only figure
// worth printing here is how many posts this entry actually fields: every
// valid post is one more surface that can collect those points, and every
// invalid or duplicated one is a slot that cannot.
console.log(
  `scoring outlook: ${validCount} valid post(s) stand to earn from reposts, quotes and likes on X; ` +
    'the points themselves are counted by the house from X, not by this program.',
);

// The one duty the house grades this program on: deliver POSTS.json.
mkdirSync(outputDir, { recursive: true });
try {
  copyFileSync(sourcePath, targetPath);
} catch (err) {
  console.error(`POSTS.json could not be copied to ${targetPath}: ${(err as Error).message}`);
  process.exit(1);
}
console.log(`copied POSTS.json to ${targetPath}`);
