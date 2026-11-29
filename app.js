const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const shortDays = ['SEG', 'TER', 'QUA', 'QUI', 'SEX'];
const dayValues = [12, 32, 53, 76, 100];
const center = { x: 200, y: 205 };
const radius = 145;
const startAngle = 150;
const endAngle = 390;
const historyKey = 'banguelometro:measurements:v1';
const dailyLimitFallbackMessage = 'A IA degenerativa de linguagem sobrenatural também jogou na banguela e atingiu o limite diário. Agora, as respostas são por conta da casa!';
let measurements = loadMeasurements();
let animationFrame = 0;

function pointAt(value, distance) {
  const angle = (startAngle + (endAngle - startAngle) * value / 100) * Math.PI / 180;
  return { x: center.x + Math.cos(angle) * distance, y: center.y + Math.sin(angle) * distance };
}

function arcPath(from, to, distance = radius) {
  const start = pointAt(from, distance);
  const end = pointAt(to, distance);
  const largeArc = to - from > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${distance} ${distance} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function drawGauge(value, impact = false) {
  const prefix = impact ? 'impact-' : '';
  const arcs = document.querySelector(`#${prefix}gauge-arcs`);
  arcs.innerHTML = `<path class="arc-track" d="${arcPath(0, 100)}"/><path id="${prefix}arc-active" class="arc-active" d="${arcPath(0, value)}"/>`;

  const ticks = document.querySelector(`#${prefix}gauge-ticks`);
  ticks.innerHTML = Array.from({ length: 21 }, (_, index) => {
    const amount = index * 5;
    const major = index % 2 === 0;
    const outer = pointAt(amount, 160);
    const inner = pointAt(amount, major ? 143 : 150);
    const hot = amount >= 80;
    return `<line class="tick${major ? ' major' : ''}${hot ? ' hot' : ''}" x1="${inner.x.toFixed(2)}" y1="${inner.y.toFixed(2)}" x2="${outer.x.toFixed(2)}" y2="${outer.y.toFixed(2)}"/>`;
  }).join('');

  const labels = document.querySelector(`#${prefix}gauge-labels`);
  labels.innerHTML = Array.from({ length: 6 }, (_, index) => {
    const amount = index * 20;
    const position = pointAt(amount, 125);
    return `<text class="dial-label${amount >= 80 ? ' hot' : ''}" x="${position.x.toFixed(2)}" y="${(position.y + 4).toFixed(2)}" text-anchor="middle">${amount}</text>`;
  }).join('');

  updateGaugeNeedle(value, impact);
  document.querySelector(`#${prefix}gauge-description`).textContent = impact ? 'Ponteiro individual da missão.' : `O ponteiro está em ${value} por cento do nível de banguela da semana.`;
}

function updateGaugeNeedle(value, impact = false) {
  const prefix = impact ? 'impact-' : '';
  const boundedValue = Math.max(0, Math.min(100, value));
  const tip = pointAt(boundedValue, 106);
  const shadowTip = pointAt(boundedValue, 108);
  const needle = document.querySelector(`#${prefix}needle`);
  document.querySelector(`#${prefix}arc-active`).setAttribute('d', arcPath(0, boundedValue));
  needle.setAttribute('d', `M ${center.x} ${center.y} L ${tip.x.toFixed(2)} ${tip.y.toFixed(2)}`);
  document.querySelector(`#${prefix}needle-shadow`).setAttribute('d', `M ${center.x + 1} ${center.y + 3} L ${shadowTip.x.toFixed(2)} ${(shadowTip.y + 3).toFixed(2)}`);
  needle.classList.toggle('hot', boundedValue >= 80);
  needle.classList.toggle('warm', boundedValue >= 40 && boundedValue < 80);
  document.querySelector(`#${prefix}gauge-value`).textContent = String(Math.round(boundedValue)).padStart(2, '0');
  document.querySelector(`#${prefix}gauge-description`).textContent = `O ponteiro está em ${Math.round(boundedValue)} por cento.`;
}

function normalize(text) {
  return text.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function containsAny(text, terms) {
  return terms.some((term) => text.includes(term));
}

function stableNumber(text) {
  let hash = 7;
  for (const character of text) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return hash;
}

function classifyTaskLocally(task) {
  const text = normalize(task);
  const awayTerms = ['consulta', 'medico', 'dentista', 'sogra', 'mercado', 'banco', 'buscar filho', 'buscar a', 'levar a', 'levar o', 'resolver coisa', 'compromisso pessoal', 'fora do trabalho', 'fora do expediente', 'folga', 'ferias', 'viagem', 'descansar', 'nao trabalhar', 'sair com os amigos', 'passear', 'passeio', 'churrasco', 'happy hour', 'cerveja', 'bar', 'praia', 'piscina', 'video game', 'videogame', 'dormir', 'serie', 'filme', 'festa', 'show', 'futebol', 'academia', 'lavar o carro', 'lavar roupa', 'fazer compras', 'cozinhar', 'arrumar a casa', 'resolver problema pessoal', 'levar a sogra'];
  const workTerms = ['relatorio', 'planilha', 'prazo', 'cliente', 'chamado', 'plantao', 'entrega', 'trabalhar', 'trabalho', 'projeto', 'codigo', 'reuniao', 'email', 'e mail', 'apresentacao', 'meta', 'documentacao', 'deploy', 'sistema', 'orcamento', 'atender', 'atendimento', 'corrigir', 'estudar', 'expediente', 'chefe', 'escritorio', 'tarefa do trabalho', 'demanda profissional', 'producao'];
  const mixedTerms = ['resolver umas coisas', 'coisa para resolver', 'compromisso', 'levar', 'buscar', 'consulta de', 'reuniao de familia'];

  let level;
  let range;
  let explanation;
  if (containsAny(text, awayTerms)) {
    level = 'ALTO'; range = [88, 100]; explanation = 'Missão pessoal fora do trabalho identificada. O expediente perdeu a pessoa para esse compromisso: ponteiro no vermelho.';
  } else if (containsAny(text, workTerms)) {
    level = 'BAIXO'; range = [12, 34]; explanation = 'A frase descreve trabalho ou uma entrega do expediente. Ainda está no batente; giro baixo.';
  } else if (containsAny(text, mixedTerms)) {
    level = 'MÉDIO'; range = [48, 72]; explanation = 'Tem um compromisso na frase, mas não ficou claro se é pessoal ou parte do trabalho. Giro no meio.';
  } else {
    level = 'MÉDIO'; range = [52, 72]; explanation = 'A frase não deixou claro se a missão é do trabalho ou pessoal. Por enquanto, fica no meio da escala.';
  }

  const score = range[0] + stableNumber(text) % (range[1] - range[0] + 1);
  return { level, score, explanation, source: 'local' };
}

async function analyzeTask(task) {
  const endpoint = String(window.BANGUELOMETRO_CONFIG?.classifierApiUrl || '').trim();
  if (!endpoint) return classifyTaskLocally(task);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    if (result?.code === 'AI_DAILY_LIMIT') {
      return { ...classifyTaskLocally(task), fallbackReason: 'daily-limit' };
    }
    throw new Error(result?.error || 'A IA não conseguiu analisar esta missão.');
  }

  const levels = { fora_trabalho: 'ALTO', trabalho: 'BAIXO', incerto: 'MÉDIO' };
  const ranges = { fora_trabalho: [88, 100], trabalho: [12, 34], incerto: [48, 72] };
  const category = result?.category;
  if (!Object.hasOwn(levels, category) || !Number.isInteger(result.score)) {
    throw new Error('A IA devolveu uma resposta fora do formato esperado.');
  }
  const [minimum, maximum] = ranges[category];
  if (result.score < minimum || result.score > maximum || typeof result.explanation !== 'string') {
    throw new Error('A IA devolveu uma classificação inválida.');
  }
  return { ...result, level: levels[category], source: 'ai' };
}

function loadMeasurements() {
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey) || '[]');
    return Array.isArray(saved) ? saved.filter((item) => item && typeof item.person === 'string' && typeof item.task === 'string' && Number.isFinite(item.score)) : [];
  } catch {
    return [];
  }
}

function saveMeasurements() {
  try { localStorage.setItem(historyKey, JSON.stringify(measurements)); } catch { /* O placar continua funcionando durante esta sessão. */ }
}

function animateNeedle(target) {
  cancelAnimationFrame(animationFrame);
  const needleGroup = document.querySelector('#impact-needle-group');
  needleGroup.classList.remove('shake');
  const startValue = Number(document.querySelector('#impact-gauge-value').textContent) || 0;
  const startedAt = performance.now();
  const spinDuration = 900;
  const shakeDuration = 1100;

  function frame(now) {
    const elapsed = now - startedAt;
    if (elapsed < spinDuration) {
      const progress = elapsed / spinDuration;
      const eased = 1 - Math.pow(1 - progress, 4);
      const overshoot = Math.sin(progress * Math.PI) * 8;
      updateGaugeNeedle(startValue + (target - startValue) * eased + overshoot, true);
      animationFrame = requestAnimationFrame(frame);
      return;
    }
    if (elapsed < spinDuration + shakeDuration) {
      needleGroup.classList.add('shake');
      const tremble = Math.sin(elapsed * 0.095) * 2.4 + Math.sin(elapsed * 0.23) * 1.05;
      updateGaugeNeedle(target + tremble, true);
      animationFrame = requestAnimationFrame(frame);
      return;
    }
    needleGroup.classList.remove('shake');
    updateGaugeNeedle(target, true);
  }

  animationFrame = requestAnimationFrame(frame);
}

function renderPeopleBoard() {
  const board = document.querySelector('#people-board');
  const clearButton = document.querySelector('#clear-history');
  board.replaceChildren();
  clearButton.hidden = measurements.length === 0;
  if (measurements.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-board';
    empty.textContent = 'As medições feitas neste navegador aparecem aqui.';
    board.append(empty);
    return;
  }

  const profiles = new Map();
  for (const measurement of measurements) {
    const key = normalize(measurement.person);
    const profile = profiles.get(key) || { person: measurement.person, scores: [], latest: measurement };
    profile.scores.push(measurement.score);
    if (new Date(measurement.createdAt) > new Date(profile.latest.createdAt)) profile.latest = measurement;
    profiles.set(key, profile);
  }

  for (const profile of profiles.values()) {
    const average = Math.round(profile.scores.reduce((sum, score) => sum + score, 0) / profile.scores.length);
    const card = document.createElement('article');
    card.className = 'person-card';
    const top = document.createElement('div'); top.className = 'person-card-top';
    const person = document.createElement('strong'); person.textContent = profile.person;
    const score = document.createElement('span'); score.className = `person-score${average >= 80 ? ' high' : average < 40 ? ' low' : ''}`; score.textContent = `${average}%`;
    top.append(person, score);
    const mission = document.createElement('p'); mission.className = 'person-mission'; mission.textContent = profile.latest.task;
    const meta = document.createElement('div'); meta.className = 'person-meta';
    const count = document.createElement('span'); count.textContent = `${profile.scores.length} ${profile.scores.length === 1 ? 'medição' : 'medições'}`;
    const usual = document.createElement('span'); usual.textContent = `média ${average}%`;
    meta.append(count, usual);
    card.append(top, mission, meta);
    board.append(card);
  }
}

function showDailyLimitSplash() {
  const overlay = document.querySelector('#ai-limit-overlay');
  const dismiss = document.querySelector('#ai-limit-dismiss');
  overlay.hidden = false;
  document.body.classList.add('impact-open');

  return new Promise((resolve) => {
    const close = () => {
      overlay.hidden = true;
      document.body.classList.remove('impact-open');
      document.body.style.overflow = '';
      dismiss.removeEventListener('click', close);
      resolve();
    };

    dismiss.addEventListener('click', close, { once: true });
    dismiss.focus();
  });
}

async function measure(person, task, result) {
  const normalizedName = normalize(person);
  const previous = measurements.filter((item) => normalize(item.person) === normalizedName);
  const previousScore = previous.length ? previous[0].score : null;
  const reading = { person, task, score: result.score, level: result.level, createdAt: new Date().toISOString() };
  measurements.unshift(reading);
  measurements = measurements.slice(0, 100);
  saveMeasurements();
  renderPeopleBoard();

  const stateLabel = result.level === 'ALTO' ? 'FUGA DO EXPEDIENTE' : result.level === 'BAIXO' ? 'MISSÃO DE TRABALHO' : 'MISSÃO AMBÍGUA';
  document.querySelector('#result-state').textContent = `${stateLabel} · ${person.toLocaleUpperCase('pt-BR')}`;
  const level = document.querySelector('#result-level');
  level.textContent = `${result.level} · ${result.score}%`;
  level.className = `result-level ${normalize(result.level)}`;
  document.querySelector('#result-description').textContent = result.explanation;
  const comparison = document.querySelector('#person-comparison');
  if (previousScore === null) {
    comparison.textContent = `Primeira medição de ${person}. As próximas missões ficam no histórico individual.`;
  } else {
    const difference = result.score - previousScore;
    const comparisonText = difference === 0 ? 'igual ao' : `${Math.abs(difference)} pontos ${difference > 0 ? 'acima do' : 'abaixo do'}`;
    comparison.textContent = `A missão anterior de ${person} marcou ${previousScore}%. Esta ficou ${comparisonText} resultado anterior.`;
  }

  if (result.fallbackReason === 'daily-limit') await showDailyLimitSplash();
  openImpact(result.level, person, task, result);
  animateNeedle(result.score);
}

function openImpact(level, person, task, result) {
  const overlay = document.querySelector('#impact-overlay');
  const card = document.querySelector('#impact-card');
  document.querySelector('#impact-kicker').textContent = level === 'ALTO' ? 'FUGA DO EXPEDIENTE' : level === 'BAIXO' ? 'AINDA NO BATENTE' : 'MISSÃO AMBÍGUA';
  document.querySelector('#impact-title').textContent = level === 'ALTO' ? `${person} saiu do expediente` : level === 'BAIXO' ? `${person} segue trabalhando` : `${person} deixou dúvida`;
  document.querySelector('#impact-task').textContent = `MISSÃO: ${task}`;
  document.querySelector('#impact-verdict').textContent = `${level} · ${result.score}% — ${result.explanation}`;
  card.classList.toggle('impact-high', level === 'ALTO');
  card.classList.toggle('impact-low', level === 'BAIXO');
  card.classList.remove('impact-active');
  void card.offsetWidth;
  card.classList.add('impact-active');
  overlay.hidden = false;
  document.body.classList.add('impact-open');
  document.body.style.overflow = 'hidden';
  document.querySelector('#impact-dismiss').hidden = false;
  document.querySelector('#impact-dismiss').focus();
}

function closeImpact() {
  document.querySelector('#impact-overlay').hidden = true;
  document.body.classList.remove('impact-open');
  document.body.style.overflow = '';
  document.querySelector('#measurement-result').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function getWeekState(date) {
  const day = date.getDay();
  if (day === 0 || day === 6) {
    return { value: 4, weekend: true, dayIndex: -1, caption: 'FIM DE SEMANA: MOTOR EM PONTO MORTO', mood: day === 6 ? 'Sábado: tanque cheio e motor desligado.' : 'Domingo: aproveitando enquanto a semana não liga.' };
  }

  const dayIndex = day - 1;
  const fractionOfDay = (date.getHours() * 60 + date.getMinutes()) / 1440;
  const value = dayIndex === 4 ? 100 : Math.round(dayValues[dayIndex] + fractionOfDay * 5);
  const moods = [
    'Segunda: ainda dá para ouvir o motor baixinho.',
    'Terça: o expediente já começou a pesar.',
    'Quarta: metade da semana, metade da paciência.',
    'Quinta: o ponteiro já está chegando no vermelho.',
    'Sexta: pé embaixo, conta-giros no limite.',
  ];
  return { value, weekend: false, dayIndex, caption: `${shortDays[dayIndex]}: ${['AQUECENDO O MOTOR', 'PEGANDO NO TRAMPO', 'MEIO TANQUE DE PACIÊNCIA', 'CHEGANDO NO VERMELHO', 'NO LIMITE'][dayIndex]}`, mood: moods[dayIndex] };
}

function render(date = new Date()) {
  const state = getWeekState(date);
  const weekday = weekdays[date.getDay()];
  document.querySelector('#today-name').textContent = weekday.replace(/(^|\s|-)(\p{L})/gu, (_, before, letter) => before + letter.toLocaleUpperCase('pt-BR'));
  document.querySelector('#today-date').textContent = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(date).replace('.', '').toUpperCase();
  document.querySelector('#mood-line').textContent = state.mood;
  document.querySelector('#gauge-caption').textContent = state.caption;
  document.querySelector('#week-status').textContent = state.weekend ? 'MODO FIM DE SEMANA' : 'SEMANA EM ANDAMENTO';
  document.querySelector('#today-icon').textContent = state.weekend ? '☾' : '◷';
  drawGauge(state.value);

  const track = document.querySelector('#week-track');
  track.innerHTML = shortDays.map((label, index) => {
    const isCurrent = !state.weekend && state.dayIndex === index;
    const isPast = !state.weekend && index < state.dayIndex;
    const shownValue = isPast ? dayValues[index] : (isCurrent ? state.value : dayValues[index]);
    const status = isCurrent ? 'HOJE' : (isPast ? 'FOI' : '');
    return `<article class="day-card${isCurrent ? ' current' : ''}${index === 4 ? ' friday' : ''}"${isCurrent ? ' aria-current="date"' : ''}>
      <div class="day-top"><span>${label}</span><small>${status}</small></div>
      <div class="day-track"><div class="day-fill" style="--fill:${dayValues[index]}%"></div></div>
      <span class="day-value">${String(shownValue).padStart(2, '0')}%</span>
    </article>`;
  }).join('');
}

render();
drawGauge(0, true);
renderPeopleBoard();
const classifierStatus = document.querySelector('#classifier-status');
const classifierEndpoint = String(window.BANGUELOMETRO_CONFIG?.classifierApiUrl || '').trim();
classifierStatus.textContent = classifierEndpoint
  ? 'IA conectada: as missões serão analisadas pelo Worker.'
  : 'Worker ainda não configurado: usando as regras locais de demonstração.';

document.querySelector('#measurement-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const person = String(data.get('person') || '').trim().replace(/\s+/g, ' ');
  const task = String(data.get('task') || '').trim().replace(/\s+/g, ' ');
  if (!person || !task) return;

  const form = event.currentTarget;
  const button = form.querySelector('.measure-button');
  const buttonLabel = button.innerHTML;
  form.setAttribute('aria-busy', 'true');
  button.disabled = true;
  button.textContent = classifierEndpoint ? 'ANALISANDO MISSÃO…' : 'MEDINDO…';
  classifierStatus.classList.remove('error');
  classifierStatus.classList.remove('fallback');
  classifierStatus.textContent = classifierEndpoint ? 'A IA está avaliando se a missão tirou a pessoa do expediente…' : 'Classificando com as regras locais…';

  try {
    const result = await analyzeTask(task);
    if (result.fallbackReason === 'daily-limit') {
      classifierStatus.classList.add('fallback');
      classifierStatus.textContent = dailyLimitFallbackMessage;
    } else {
      classifierStatus.textContent = result.source === 'ai' ? 'Análise feita pela IA no Cloudflare Worker.' : 'Resultado demonstrativo pelas regras locais; conecte o Worker para ativar a IA.';
    }
    await measure(person, task, result);
  } catch (error) {
    classifierStatus.classList.add('error');
    classifierStatus.textContent = error.message || 'Não foi possível analisar a missão. Tente novamente.';
  } finally {
    form.removeAttribute('aria-busy');
    button.disabled = false;
    button.innerHTML = buttonLabel;
  }
});
document.querySelector('#clear-history').addEventListener('click', () => {
  cancelAnimationFrame(animationFrame);
  document.querySelector('#impact-needle-group').classList.remove('shake');
  measurements = [];
  saveMeasurements();
  renderPeopleBoard();
  document.querySelector('#result-state').textContent = 'PRONTO PARA MEDIR';
  document.querySelector('#result-level').textContent = 'O veredito aparece aqui';
  document.querySelector('#result-level').className = 'result-level';
  document.querySelector('#result-description').textContent = 'Ponha uma missão na roda e veja onde o ponteiro vai parar.';
  document.querySelector('#person-comparison').textContent = '';
  render();
});
document.querySelector('#impact-dismiss').addEventListener('click', closeImpact);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !document.querySelector('#impact-overlay').hidden) closeImpact();
});
setInterval(() => render(), 60_000);
