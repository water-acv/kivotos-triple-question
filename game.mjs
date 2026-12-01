export const groups = [
  ['school', '学園'],
  ['role', '編成'],
  ['attack', '攻撃タイプ'],
  ['defense', '防御タイプ'],
];

export function createQuestions(students) {
  const values = {
    school: [...new Set(students.map(student => student.school))]
      .sort((a, b) => a.localeCompare(b, 'ja')),
    role: ['STRIKER', 'SPECIAL'],
    attack: ['爆発', '貫通', '神秘', '振動'],
    defense: ['軽装備', '重装甲', '特殊装甲', '弾力装甲'],
  };

  return groups.flatMap(([field, label]) => values[field].map(value => ({
    id: `${field}:${value}`,
    field,
    value,
    text: field === 'role' ? `${value}ですか？` : `${label}は${value}ですか？`,
  })));
}

export function answersQuestion(student, question) {
  return student[question.field] === question.value;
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
