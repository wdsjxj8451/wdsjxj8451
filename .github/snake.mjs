import { readFileSync, writeFileSync } from 'node:fs';

const weeks = JSON.parse(readFileSync(0, 'utf8'));
const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
if (weeks.length < 52 || weeks.length > 54) throw new Error('Expected a year of contribution data');

// Number cells by column, padding partial weeks with empty squares.
const board = Array(weeks.length * 7).fill(0);
const dates = new Set();
for (const [column, week] of weeks.entries()) {
  for (const { weekday, contributionLevel } of week.contributionDays) {
    const position = column * 7 + weekday;
    const level = levels.indexOf(contributionLevel);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || level < 0 || dates.has(position)) {
      throw new Error('Invalid contribution day');
    }
    dates.add(position);
    board[position] = level;
  }
}
if (dates.size < 364) throw new Error('Incomplete contribution calendar');

function neighbors(position) {
  const result = [];
  if (position + 7 < board.length) result.push(position + 7);
  if (position % 7 < 6) result.push(position + 1);
  if (position >= 7) result.push(position - 7);
  if (position % 7 > 0) result.push(position - 1);
  return result;
}

// A four-segment snake on a square grid can only hit its body by reversing.
// Search by both position and incoming direction, including the final turn.
function extend(route, reached) {
  const queue = [{ position: route.at(-1), previous: route.at(-2) }];
  const visited = new Set();
  for (const step of queue) {
    if (reached(step.position, step.previous)) {
      const path = [];
      for (let node = step; node.parent; node = node.parent) path.push(node.position);
      route.push(...path.reverse());
      return;
    }
    for (const next of neighbors(step.position)) {
      const edge = step.position * board.length + next;
      if (next === step.previous || visited.has(edge)) continue;
      visited.add(edge);
      queue.push({ position: next, previous: step.position, parent: step });
    }
  }
  throw new Error('Cannot complete snake route');
}

const route = [0, 7];
const remaining = new Set();
for (const [position, level] of board.entries()) {
  if (level && !route.includes(position)) remaining.add(position);
}
while (remaining.size) {
  extend(route, position => remaining.has(position));
  remaining.delete(route.at(-1));
}
const lastColumn = position => position >= board.length - 7;
if (!route.some(lastColumn)) extend(route, lastColumn);
extend(route, (position, previous) => position === 0 && previous === 1);
route.pop();

const firstVisit = new Map();
for (const [index, position] of route.entries()) {
  const previous = route.at(index - 1);
  const body = [position, previous, route.at(index - 2), route.at(index - 3)];
  if (!neighbors(previous).includes(position) || new Set(body).size !== 4) {
    throw new Error('Invalid snake movement');
  }
  if (board[position] && !firstVisit.has(position)) firstVisit.set(position, index);
}

const pitch = 16;
const width = weeks.length * pitch;
const x = position => Math.floor(position / 7) * pitch;
const y = position => (position % 7) * pitch;
const duration = route.length * 100;
const percent = index => (100 * index / route.length).toFixed(5);

function render(colors, snake) {
  const lines = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 136" width="${width}" height="136">`,
    '<title>GitHub contributions over the past year</title>',
    '<style>',
    `rect{fill:${colors[0]}}`,
    '@keyframes move{',
  ];
  for (const [index, position] of route.entries()) {
    lines.push(`${percent(index)}%{transform:translate(${x(position)}px,${y(position)}px)}`);
  }
  lines.push('100%{transform:translate(0px,0px)}}');
  lines.push(`.snake{fill:${snake};animation:move ${duration}ms linear infinite}`);
  for (const [position, step] of firstVisit) {
    const color = colors[board[position]];
    lines.push(`.d${position}{fill:${color};animation:eat${position} ${duration}ms steps(1) infinite}`);
    lines.push(`@keyframes eat${position}{${percent(step)}%,100%{fill:${colors[0]}}}`);
    lines.push(`.p${position}{fill:${color};animation:bar${position} ${duration}ms steps(1) infinite}`);
    lines.push(`@keyframes bar${position}{0%{opacity:0}${percent(step)}%,100%{opacity:1}}`);
  }
  lines.push('</style>');
  for (const [position, level] of board.entries()) {
    const style = level ? ` class="d${position}"` : '';
    lines.push(`<rect${style} x="${x(position) + 2}" y="${y(position) + 2}" width="12" height="12" rx="2"/>`);
  }
  if (firstVisit.size) {
    const barWidth = (width - 4) / firstVisit.size;
    let index = 0;
    for (const position of firstVisit.keys()) {
      lines.push(`<rect class="p${position}" x="${(2 + index * barWidth).toFixed(2)}" y="124" width="${barWidth.toFixed(2)}" height="8"/>`);
      index++;
    }
  }
  for (const [index, size] of [14, 12, 11, 10].entries()) {
    const inset = (pitch - size) / 2;
    const delay = index === 0 ? 0 : index * 100 - duration;
    lines.push(`<rect class="snake" x="${inset}" y="${inset}" width="${size}" height="${size}" rx="4" style="animation-delay:${delay}ms"/>`);
  }
  lines.push('</svg>');
  return lines.join('\n') + '\n';
}

writeFileSync('assets/snake.svg', render(['#f1edf5', '#ffd0a1', '#ff9a80', '#db6581', '#914e81'], '#524374'));
writeFileSync('assets/snake-dark.svg', render(['#25263b', '#584875', '#97618d', '#ed8c84', '#ffbb88'], '#ffda89'));
console.log(`Checked ${route.length} moves across ${weeks.length} weeks and ${firstVisit.size} active days.`);
