import { ask, candidatesFor, declare, grade, groups, isCleared, startGame } from './game.mjs';

const get = id => document.getElementById(id);
const question = get('question');
const search = get('search');
const roster = get('candidates');
let students;
let game;
let active = 0;
let selected = null;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function portrait(student) {
  const frame = element('span', 'portrait');
  frame.setAttribute('aria-hidden', 'true');
  const fallback = element('span', 'initial', Array.from(student.name)[0]);
  const img = element('img');
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.addEventListener('error', () => img.remove(), { once: true });
  img.src = `./icons/${student.id}.webp`;
  frame.append(fallback, img);
  return frame;
}

function renderSlots() {
  const buttons = game.slots.map((slot, index) => {
    const button = element('button', 'slot');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(index === active));
    const label = element('span', 'slot-label', `お題${index + 1}`);
    const status = element('span', 'slot-status', slot.solved ? '解決済み' : '未解決');
    const detail = element('span', 'slot-detail', slot.solved
      ? slot.secret.name : `残り候補 ${candidatesFor(game, index).length}人`);
    const icon = slot.solved ? portrait(slot.secret) : element('span', 'unknown', '?');
    icon.setAttribute('aria-hidden', 'true');
    const copy = element('span', 'slot-copy');
    copy.append(label, status, detail);
    button.append(icon, copy);
    button.addEventListener('click', () => {
      chooseSlot(index);
      get('slots').children[index].focus();
    });
    return button;
  });
  get('slots').replaceChildren(...buttons);
}

function renderQuestions() {
  const used = new Set(game.history.map(entry => entry.question.id));
  const choice = new Option('質問を選択…', '', true, true);
  choice.disabled = true;
  question.replaceChildren(choice);
  for (const [field, label] of groups) {
    const available = game.questions.filter(item => item.field === field && !used.has(item.id));
    if (!available.length) continue;
    const group = element('optgroup');
    group.label = label;
    group.append(...available.map(item => new Option(item.text, item.id)));
    question.append(group);
  }
  question.disabled = isCleared(game) || used.size === game.questions.length;
  if (used.size === game.questions.length) choice.textContent = 'すべての質問を使用済み';
  get('ask').disabled = true;
}

function renderHistory() {
  const rows = [...game.history].reverse().map(({ question: asked, answers }) => {
    const row = element('tr');
    const label = element('th', '', asked.text);
    label.scope = 'row';
    row.append(label, ...answers.map(answer => {
      const cell = element('td');
      cell.append(element('span', answer ? 'answer yes' : 'answer no', answer ? 'YES' : 'NO'));
      return cell;
    }));
    return row;
  });

  if (!rows.length) {
    const row = element('tr');
    const cell = element('td', 'empty', '質問すると、3人分の答えがここに並びます。');
    cell.colSpan = 4;
    row.append(cell);
    rows.push(row);
  }
  get('history').replaceChildren(...rows);
}

function renderSelection() {
  const solved = game.slots[active].solved;
  get('selection').textContent = solved ? 'このお題は解決済みです。'
    : selected ? selected.name : '候補を1人選んでください。';
  get('declare').disabled = solved || !selected;
  for (const button of roster.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.id) === selected?.id));
  }
}

function renderRoster() {
  const slot = game.slots[active];
  const candidates = candidatesFor(game, active);
  get('candidate-title').textContent = slot.solved ? `お題${active + 1}の答え` : `お題${active + 1}の候補`;
  get('candidate-count').textContent = slot.solved ? '解決済み' : `残り候補 ${candidates.length}人`;
  search.closest('.roster-controls').hidden = slot.solved;
  get('declare').closest('.guess-bar').hidden = slot.solved;
  const query = search.value.normalize('NFKC').trim().toLocaleLowerCase('ja');
  const visible = slot.solved ? candidates
    : candidates.filter(student => student.name.normalize('NFKC').toLocaleLowerCase('ja').includes(query));
  if (!visible.some(student => student.id === selected?.id)) selected = null;

  const cards = visible.map(student => {
    const card = element(slot.solved ? 'div' : 'button', 'student');
    card.append(portrait(student), element('span', 'student-name', student.name));
    if (!slot.solved) {
      card.type = 'button';
      card.dataset.id = student.id;
      card.addEventListener('click', () => {
        selected = student;
        renderSelection();
      });
    }
    return card;
  });

  roster.replaceChildren(...(cards.length ? cards : [element('p', 'empty', '該当する候補がいません。')]));
  renderSelection();
}

function chooseSlot(index) {
  active = index;
  selected = null;
  search.value = '';
  renderSlots();
  renderRoster();
  roster.scrollTop = 0;
}

function renderScore() {
  get('question-count').textContent = game.history.length;
  get('miss-count').textContent = game.misses;
  get('solved-count').textContent = `${game.slots.filter(slot => slot.solved).length} / 3`;
  get('result').hidden = !isCleared(game);
  if (!isCleared(game)) return;

  const [rank, comment] = grade(game);
  get('rank').textContent = rank;
  get('result-summary').textContent = `ランク${rank} · 質問 ${game.history.length}回 · ミス ${game.misses}回。 ${comment}`;
}

function announce(message, kind = '') {
  get('feedback').textContent = message;
  get('feedback').dataset.kind = kind;
}

function reset() {
  game = startGame(students);
  chooseSlot(0);
  renderQuestions();
  renderHistory();
  renderScore();
  announce('新しいゲームを始めました。');
}

question.addEventListener('change', () => { get('ask').disabled = !question.value; });
get('ask-form').addEventListener('submit', event => {
  event.preventDefault();
  const entry = ask(game, question.value);
  if (!entry) return;
  renderQuestions();
  renderHistory();
  renderScore();
  renderSlots();
  renderRoster();
  roster.scrollTop = 0;
  get('question').focus();
  const answers = entry.answers.map((answer, index) => `お題${index + 1}は${answer ? 'YES' : 'NO'}`);
  announce(`${entry.question.text} ${answers.join('、')}。`);
});

search.addEventListener('input', () => {
  renderRoster();
  roster.scrollTop = 0;
});

get('declare').addEventListener('click', () => {
  if (!selected) return;
  const name = selected.name;
  const result = declare(game, active, selected.id);
  if (result === null) return;

  selected = null;
  renderScore();
  if (result) {
    renderQuestions();
    chooseSlot(active);
    if (isCleared(game)) {
      get('result-title').tabIndex = -1;
      get('result-title').focus();
    } else {
      get('slots').children[active].focus();
    }
    announce(`正解！ お題${active + 1}は${name}です。`, 'success');
  } else {
    search.value = '';
    renderSlots();
    renderRoster();
    roster.scrollTop = 0;
    get('selection').textContent = '不正解。別の候補を選んでください。';
    search.focus();
    announce(`不正解。お題${active + 1}の候補から${name}を外しました。`, 'error');
  }
});

get('reset').addEventListener('click', () => {
  const hasProgress = game.history.length || game.misses || game.slots.some(slot => slot.solved);
  if (!hasProgress || isCleared(game) || window.confirm('現在の進行をリセットして、新しいゲームを始めますか？')) {
    reset();
  }
});

try {
  const response = await fetch('./data/students.json');
  if (!response.ok) throw new Error('生徒名簿の取得に失敗しました。');
  students = await response.json();
  students.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  get('game').hidden = false;
  get('load').hidden = true;
  get('reset').disabled = false;
  reset();
} catch (error) {
  get('game').hidden = true;
  get('load').hidden = false;
  get('load').textContent = '生徒名簿を読み込めませんでした。ページを再読み込みしてください。';
  console.error(error);
}
