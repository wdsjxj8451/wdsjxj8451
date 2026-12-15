import { accessSync, readFileSync, writeFileSync } from 'node:fs';

function sceneAt(date) {
  const hour = (date.getUTCHours() + 8) % 24;
  if (hour < 6 || hour >= 19) return 'night';
  if (hour < 10) return 'dawn';
  if (hour < 17) return 'day';
  return 'sunset';
}

function formatPullRequest(pr) {
  const match = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)$/.exec(pr.html_url);
  if (!match) throw new Error('Unexpected pull request link');
  const [, repo, number] = match;
  const title = pr.title.replace(/\s+/g, ' ').trim().replace(/[&<>]/g, char => `&#${char.charCodeAt(0)};`);
  let state = pr.draft ? 'Draft' : 'Open';
  if (pr.state === 'closed') state = pr.pull_request.merged_at ? 'Merged' : 'Closed';
  return `<tr><td><a href="${pr.html_url}">${repo}#${number}</a></td><td>${title}</td><td>${state}</td></tr>`;
}

async function contributions(owner) {
  const url = new URL('https://api.github.com/search/issues');
  url.search = new URLSearchParams({
    q: `is:pr is:public author:${owner} -user:${owner}`,
    sort: 'updated', order: 'desc', per_page: '5',
  });
  // Search as a public visitor so the table reflects only publicly visible activity.
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`GitHub search returned ${response.status}`);
  const data = await response.json();
  if (data.incomplete_results || !Array.isArray(data.items)) throw new Error('Incomplete GitHub search');
  if (!data.items.length) return '';
  return [
    '', '### Recent pull requests', '', '<table>',
    '<tr><th>Pull request</th><th>Contribution</th><th>Status</th></tr>',
    ...data.items.map(formatPullRequest), '</table>', '', '',
  ].join('\n');
}

const file = 'README.md';
const now = new Date();
const scene = sceneAt(now);
const image = `./assets/${scene}.gif`;
accessSync(image);
const banner = /src="\.\/assets\/(dawn|day|sunset|night)\.gif"/;
const original = readFileSync(file, 'utf8');
if (!banner.test(original)) throw new Error('Missing profile banner');
const readme = original.replace(banner, `src="${image}"`);
console.log(`Beijing ${now.toLocaleString('en-GB', { timeZone: 'Asia/Shanghai' })} — ${image}`);
const region = /<!-- contributions:start -->[\s\S]*?<!-- contributions:end -->/;
if (!region.test(readme)) throw new Error('Missing contribution markers');
try {
  const table = await contributions(process.env.GITHUB_REPOSITORY_OWNER);
  writeFileSync(file, readme.replace(region, () => `<!-- contributions:start -->\n${table}<!-- contributions:end -->`));
} catch (error) {
  // A search outage should not erase the previous table or prevent a change of scene.
  writeFileSync(file, readme);
  console.error(error);
  process.exitCode = 1;
}
