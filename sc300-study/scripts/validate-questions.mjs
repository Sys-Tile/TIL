// 問題データ (JSON) の整合性チェック: npm run validate:data
import { readFileSync } from 'node:fs';

const CATEGORIES = ['Graph Commands', 'Permissions', 'PIM', 'Conditional Access', 'Access Reviews', 'Service Principals', 'Application Registrations', 'Role Management'];
const TYPES = ['command', 'permission', 'scenario', 'comparison', 'concept'];
const DIFFS = ['Easy', 'Medium', 'Hard'];

const questions = JSON.parse(readFileSync(new URL('../src/data/questions.json', import.meta.url), 'utf8'));
const errors = [];
const ids = new Set();
for (const q of questions) {
  if (ids.has(q.id)) errors.push(`${q.id}: duplicate id`);
  ids.add(q.id);
  if (!CATEGORIES.includes(q.category)) errors.push(`${q.id}: bad category ${q.category}`);
  if (!TYPES.includes(q.type)) errors.push(`${q.id}: bad type ${q.type}`);
  if (!DIFFS.includes(q.difficulty)) errors.push(`${q.id}: bad difficulty ${q.difficulty}`);
  if (!Array.isArray(q.choices) || q.choices.length !== 4) errors.push(`${q.id}: choices must be 4`);
  if (new Set(q.choices).size !== 4) errors.push(`${q.id}: duplicate choices`);
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) errors.push(`${q.id}: bad answer index`);
  if (!q.explanation) errors.push(`${q.id}: missing explanation`);
}
const count = (key) => questions.reduce((acc, q) => ({ ...acc, [q[key]]: (acc[q[key]] ?? 0) + 1 }), {});
console.log(`Total: ${questions.length}`);
console.table(count('category'));
console.table(count('type'));
console.table(count('difficulty'));
if (questions.length < 100) errors.push('need at least 100 questions');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('OK');
