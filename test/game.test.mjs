import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import test from 'node:test';
import { ask, answersQuestion, candidatesFor, createQuestions, declare, grade, isCleared, startGame } from '../game.mjs';

const roster = JSON.parse(readFileSync(new URL('../data/students.json', import.meta.url)));
const sample = [
  { id: 1, name: '甲', school: 'A', role: 'STRIKER', attack: '爆発', defense: '軽装備' },
  { id: 2, name: '乙', school: 'B', role: 'SPECIAL', attack: '神秘', defense: '重装甲' },
  { id: 3, name: '丙', school: 'B', role: 'STRIKER', attack: '貫通', defense: '特殊装甲' },
  { id: 4, name: '丁', school: 'A', role: 'STRIKER', attack: '爆発', defense: '軽装備' },
  { id: 5, name: '戊', school: 'C', role: 'SPECIAL', attack: '振動', defense: '弾力装甲' },
];
const gameWithFirstThree = () => startGame(sample, () => 0);
const candidateIds = (game, index) => candidatesFor(game, index).map(student => student.id);

test('質問は全学園と指定された全属性から重複なく生成する', () => {
  const questions = createQuestions(sample).filter(({ field }) => ['school', 'role', 'attack', 'defense'].includes(field));
  assert.equal(questions.length, 13);
  assert.equal(new Set(questions.map(question => question.id)).size, 13);
  assert.deepEqual(questions.map(question => question.text), [
    '学園はAですか？', '学園はBですか？', '学園はCですか？',
    'STRIKERですか？', 'SPECIALですか？',
    '攻撃タイプは爆発ですか？', '攻撃タイプは貫通ですか？', '攻撃タイプは神秘ですか？', '攻撃タイプは振動ですか？',
    '防御タイプは軽装備ですか？', '防御タイプは重装甲ですか？', '防御タイプは特殊装甲ですか？', '防御タイプは弾力装甲ですか？',
  ]);
});

test('3枠の回答はそれぞれの属性に一致し、質問を再使用できない', () => {
  const game = gameWithFirstThree();
  assert.deepEqual(ask(game, 'school:B').answers, [false, true, true]);
  assert.deepEqual(ask(game, 'role:STRIKER').answers, [true, false, true]);
  assert.deepEqual(ask(game, 'attack:爆発').answers, [true, false, false]);
  assert.deepEqual(ask(game, 'defense:特殊装甲').answers, [false, false, true]);
  assert.equal(ask(game, 'school:B'), null);
  assert.equal(ask(game, 'invalid'), null);
  assert.equal(game.history.length, 4);
  assert.equal(answersQuestion(sample[0], { field: 'school', value: 'A' }), true);
});

test('候補は各枠のYESとNOの全履歴に従って絞り込まれる', () => {
  const game = gameWithFirstThree();
  ask(game, 'school:B');
  assert.deepEqual([0, 1, 2].map(index => candidateIds(game, index)), [[1, 4, 5], [2, 3], [2, 3]]);
  ask(game, 'role:STRIKER');
  assert.deepEqual([0, 1, 2].map(index => candidateIds(game, index)), [[1, 4], [2], [3]]);
});

test('不正解は宣言した枠の候補のみから外れ、正解した生徒は他枠からも外れる', () => {
  const game = gameWithFirstThree();
  assert.equal(declare(game, 0, 4), false);
  assert.equal(game.misses, 1);
  assert.deepEqual(candidateIds(game, 0), [1, 2, 3, 5]);
  assert.deepEqual(candidateIds(game, 1), [1, 2, 3, 4, 5]);
  assert.equal(declare(game, 0, 4), null);
  assert.equal(game.misses, 1);
  assert.equal(declare(game, 0, 1), true);
  assert.deepEqual(candidateIds(game, 0), [1]);
  assert.deepEqual(candidateIds(game, 1), [2, 3, 4, 5]);
  assert.equal(declare(game, 0, 1), null);
});

test('3枠の解決でクリアし、質問とミスを成績に反映する', () => {
  const game = gameWithFirstThree();
  for (const item of game.questions.slice(0, 7)) ask(game, item.id);
  assert.equal(grade(game)[0], 'S');
  declare(game, 0, 4);
  assert.equal(grade(game)[0], 'A');
  declare(game, 0, 1);
  declare(game, 1, 2);
  assert.equal(isCleared(game), false);
  declare(game, 2, 3);
  assert.equal(isCleared(game), true);
  assert.equal(ask(game, game.questions[7].id), null);
});

test('抽選したお題は常に異なる3つのIDを持つ', () => {
  for (const random of [() => 0, () => 0.999, Math.random]) {
    for (let i = 0; i < 30; i += 1) {
      const game = startGame(roster, random);
      assert.equal(game.slots.length, 3);
      assert.equal(new Set(game.slots.map(slot => slot.secret.id)).size, 3);
      assert.equal(game.slots.every(slot => !slot.solved), true);
    }
  }
});

test('名簿の項目と属性は統一され、切り替え形態と複合装甲の2人を含む', () => {
  assert.equal(new Set(roster.map(student => student.id)).size, roster.length);
  assert.equal(new Set(roster.map(student => student.name)).size, roster.length);
  for (const student of roster) {
    assert.deepEqual(Object.keys(student).sort(), [
      'age', 'attack', 'birthMonth', 'club', 'defense', 'exCost', 'heightCm', 'id',
      'name', 'position', 'rarity', 'role', 'school', 'terrain', 'weapon',
    ]);
    assert.ok(Number.isInteger(student.id) && student.name && student.school);
    assert.ok(['STRIKER', 'SPECIAL'].includes(student.role));
    assert.ok(['爆発', '貫通', '神秘', '振動'].includes(student.attack));
    assert.ok(['軽装備', '重装甲', '特殊装甲', '弾力装甲'].includes(student.defense));
  }
  for (const id of [10098, 10099, 10143, 10144]) assert.ok(roster.some(student => student.id === id));
  for (const id of [10134, 10135]) assert.equal(roster.find(student => student.id === id)?.defense, '特殊装甲');
});

test('追加された名簿データは表示用の文字列・数値・地形ランクに統一される', () => {
  for (const student of roster) {
    for (const field of ['weapon', 'position', 'club']) {
      assert.ok(student[field] === null || (typeof student[field] === 'string' && student[field].trim()), student.name);
    }
    assert.ok(student.rarity === null || [1, 2, 3].includes(student.rarity), student.name);
    assert.ok(student.exCost === null || (Number.isInteger(student.exCost) && student.exCost >= 0), student.name);
    assert.ok(student.birthMonth === null || (Number.isInteger(student.birthMonth)
      && student.birthMonth >= 1 && student.birthMonth <= 12), student.name);
    for (const field of ['age', 'heightCm']) {
      assert.ok(student[field] === null || (Number.isInteger(student[field]) && student[field] > 0), student.name);
    }
    assert.deepEqual(Object.keys(student.terrain).sort(), ['indoor', 'outdoor', 'street']);
    assert.ok(Object.values(student.terrain).every(value => [null, 'D', 'C', 'B', 'A', 'S'].includes(value)), student.name);
  }
  assert.equal(roster.find(student => student.id === 10002)?.exCost, 4); // ハルナのLv.1
  assert.equal(roster.find(student => student.id === 20060)?.exCost, 0); // イブキ（水着）
});

test('追加質問を名簿の実値から重複なく生成し、月・身長・地形の指定条件をそろえる', () => {
  const questions = createQuestions(roster);
  const valuesFor = field => questions.filter(question => question.field === field).map(question => question.value);
  assert.equal(new Set(questions.map(question => question.id)).size, questions.length);
  for (const field of ['weapon', 'position', 'rarity', 'exCost', 'club', 'age']) {
    const expected = new Set(roster.map(student => student[field]).filter(value => value !== null));
    assert.deepEqual(new Set(valuesFor(field)), expected);
  }
  assert.deepEqual(valuesFor('exCost'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 10]);
  assert.deepEqual(valuesFor('birthMonth'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(valuesFor('heightCm'), [130, 140, 150, 160, 170, 180]);
  for (const field of ['terrain.street', 'terrain.outdoor', 'terrain.indoor']) {
    assert.deepEqual(valuesFor(field), ['S']);
  }
});

test('新しい11カテゴリはそれぞれの枠で照合され、不明値は全カテゴリでNOとして候補に残る', () => {
  const matches = {
    weapon: 'AR', position: 'タンク', rarity: 3, exCost: 0, club: '無し',
    birthMonth: 12, heightCm: 160, age: 16,
    terrain: { street: 'S', outdoor: 'S', indoor: 'S' },
  };
  const mismatches = {
    weapon: 'MG', position: 'アタッカー', rarity: 2, exCost: 4, club: '他のクラブ',
    birthMonth: 4, heightCm: 159, age: 17,
    terrain: { street: 'A', outdoor: 'B', indoor: 'D' },
  };
  const unknown = {
    weapon: '', position: ' ', rarity: null, exCost: null, club: null,
    birthMonth: null, heightCm: null, age: null, terrain: { street: null, outdoor: null },
  };
  const students = [
    { ...sample[0], ...matches },
    { ...sample[1], ...mismatches },
    { ...sample[2], ...unknown },
    { ...sample[3], ...matches, heightCm: 181 },
    { ...sample[4], terrain: null },
  ];
  const checks = [
    ['weapon:AR', '武器種はARですか？'],
    ['position:タンク', 'ポジションはタンクですか？'],
    ['rarity:3', '★3ですか？'],
    ['exCost:0', 'EXコストは0ですか？'],
    ['club:無し', '所属クラブは無しですか？'],
    ['birthMonth:12', '誕生月は12月ですか？'],
    ['heightCm:160', '身長は160cm以上ですか？'],
    ['age:16', '年齢は16歳ですか？'],
    ['terrain.street:S', '市街地適性はSですか？'],
    ['terrain.outdoor:S', '屋外適性はSですか？'],
    ['terrain.indoor:S', 'フィールド適性はSですか？'],
  ];

  for (const [id, text] of checks) {
    const game = startGame(students, () => 0);
    const entry = ask(game, id);
    assert.equal(entry?.question.text, text, id);
    assert.deepEqual(entry.answers, [true, false, false], id);
    assert.deepEqual([0, 1, 2].map(index => candidateIds(game, index)), [[1, 4], [2, 3, 5], [2, 3, 5]], id);
    assert.equal(ask(game, id), null, id);
  }

  const game = startGame(students, () => 0);
  assert.deepEqual(ask(game, 'heightCm:150').answers, [true, true, false]);
  assert.deepEqual(candidateIds(game, 2), [3, 5]);
  assert.deepEqual(ask(game, 'weapon:AR').answers, [true, false, false]);
  assert.deepEqual([0, 1, 2].map(index => candidateIds(game, index)), [[1, 4], [2], [3, 5]]);
});

test('名簿全員にローカルWebPアイコンがあり、全体の容量は3 MB以内', () => {
  const icons = new URL('../icons/', import.meta.url);
  const names = roster.map(({ id }) => `${id}.webp`).sort();
  assert.deepEqual(readdirSync(icons).sort(), names);
  let bytes = 0;
  for (const name of names) {
    const path = new URL(name, icons);
    const image = readFileSync(path);
    assert.equal(image.toString('ascii', 0, 4), 'RIFF', name);
    assert.equal(image.toString('ascii', 8, 12), 'WEBP', name);
    assert.equal(image.readUInt32LE(4) + 8, image.length, name);
    bytes += statSync(path).size;
  }
  assert.ok(bytes <= 3_000_000, `${bytes} bytes`);
});
