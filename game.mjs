const questionGroups = [
  { field: 'school', label: '学園' },
  { field: 'role', label: '編成', values: ['STRIKER', 'SPECIAL'], format: value => `${value}ですか？` },
  { field: 'attack', label: '攻撃タイプ', values: ['爆発', '貫通', '神秘', '振動'] },
  { field: 'defense', label: '防御タイプ', values: ['軽装備', '重装甲', '特殊装甲', '弾力装甲'] },
  { field: 'weapon', label: '武器種' },
  { field: 'position', label: 'ポジション' },
  { field: 'rarity', label: 'レアリティ', format: value => `★${value}ですか？` },
  { field: 'exCost', label: 'EXコスト' },
  { field: 'club', label: '所属クラブ' },
  { field: 'birthMonth', label: '誕生月', values: Array.from({ length: 12 }, (_, index) => index + 1),
    format: value => `誕生月は${value}月ですか？` },
  { field: 'heightCm', label: '身長', values: [130, 140, 150, 160, 170, 180], operator: 'atLeast',
    format: value => `身長は${value}cm以上ですか？` },
  { field: 'age', label: '年齢', format: value => `年齢は${value}歳ですか？` },
  { field: 'terrain.street', label: '市街地適性', values: ['S'] },
  { field: 'terrain.outdoor', label: '屋外適性', values: ['S'] },
  { field: 'terrain.indoor', label: 'フィールド適性', values: ['S'] },
];

export const groups = questionGroups.map(({ field, label }) => [field, label]);

function studentValue(student, field) {
  const [key, subkey] = field.split('.');
  const value = subkey ? student[key]?.[subkey] : student[key];
  if (typeof value === 'string' && value.trim() === '') return null;
  return value ?? null;
}

function knownValues(students, field) {
  return [...new Set(students.map(student => studentValue(student, field)))]
    .filter(value => value !== null)
    .sort((a, b) => typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a).localeCompare(String(b), 'ja'));
}

export function createQuestions(students) {
  return questionGroups.flatMap(({ field, label, values, format, operator }) =>
    (values ?? knownValues(students, field)).map(value => ({
      id: `${field}:${value}`,
      field,
      value,
      operator,
      text: format ? format(value) : `${label}は${value}ですか？`,
    })));
}

export function answersQuestion(student, question) {
  const value = studentValue(student, question.field);
  if (value === null) return false;
  if (question.operator === 'atLeast') return Number.isFinite(value) && value >= question.value;
  return value === question.value;
}

export function startGame(students, random = Math.random) {
  if (students.length < 3) throw new RangeError('生徒が3人以上必要です。');
  const pool = [...students];
  const slots = Array.from({ length: 3 }, () => ({
    secret: pool.splice(Math.floor(random() * pool.length), 1)[0],
    solved: false,
    rejected: new Set(),
  }));

  return { students, questions: createQuestions(students), slots, history: [], misses: 0 };
}

export function ask(game, id) {
  const question = game.questions.find(item => item.id === id);
  if (!question || isCleared(game) || game.history.some(entry => entry.question.id === id)) {
    return null;
  }

  const entry = { question, answers: game.slots.map(slot => answersQuestion(slot.secret, question)) };
  game.history.push(entry);
  return entry;
}

export function candidatesFor(game, index) {
  const slot = game.slots[index];
  if (slot.solved) return [slot.secret];

  const solvedIds = new Set(game.slots.filter(item => item.solved).map(item => item.secret.id));
  return game.students.filter(student => !slot.rejected.has(student.id)
    && !solvedIds.has(student.id)
    && game.history.every(({ question, answers }) => answersQuestion(student, question) === answers[index]));
}

export function declare(game, index, id) {
  const slot = game.slots[index];
  if (!slot || slot.solved || !candidatesFor(game, index).some(student => student.id === id)) {
    return null;
  }
  if (slot.secret.id === id) {
    slot.solved = true;
    return true;
  }

  slot.rejected.add(id);
  game.misses += 1;
  return false;
}

export function isCleared(game) {
  return game.slots.every(slot => slot.solved);
}

export function grade(game) {
  const score = game.history.length + game.misses * 3;
  if (score <= 9) return ['S', '鮮やかな推理！'];
  if (score <= 15) return ['A', '手がかりをうまく活かしました。'];
  if (score <= 24) return ['B', '着実に3人を見つけました。'];
  return ['C', '最後まで推理をやり遂げました。'];
}
