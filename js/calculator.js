// Estimate only the usage component of a customer support contract.
const money = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const FIELDS = [
  { id: 'volume', label: 'Conversations a month', value: '', max: 100000000, step: 1, error: 'Enter a whole number from 0 to 100,000,000.' },
  { id: 'rate', label: 'Billed as resolved (%)', value: 60, max: 100, step: 0.01, error: 'Enter 0 to 100, with up to two decimal places.' },
  { id: 'price', label: 'Price per resolution ($)', value: 1, max: 1000, step: 0.01, error: 'Enter $0 to $1,000, with up to two decimal places.' },
];

function valid(field, n) {
  return Number.isFinite(n) && n >= 0 && n <= field.max &&
    (field.step === 1 ? Number.isInteger(n) : n === Number(n.toFixed(2)));
}

export function annualCost(values) {
  if (!FIELDS.every((field) => valid(field, values[field.id]))) return null;
  const { volume, rate, price } = values;
  return volume * (rate / 100) * price * 12;
}

// What the reader worked out, for their own brief, or null until there is a total.
// It never leaves the page: no link and no analytics event carries it.
export function readEstimate(calc) {
  if (!calc) return null;
  const values = Object.fromEntries(FIELDS.map((f) => [f.id, calc.querySelector(`#calc-${f.id}`).valueAsNumber]));
  const year = annualCost(values);
  if (year === null) return null;
  const examples = FIELDS.filter((f) => f.value !== '' && f.value === values[f.id]).map((f) => f.id);
  return { ...values, year: money(year), double: money(year * 2), each: money(values.price), examples };
}

export const calculatorHtml = () => `
  <section class="calc" aria-labelledby="calc-title">
    <h3 id="calc-title">Estimate annual AI customer support costs</h3>
    <p>For vendors that charge for each conversation they count as resolved. Add your own volume. The rate and price are examples, so replace them with the ones in your quote.</p>
    <div class="calc-fields">
      ${FIELDS.map((f) => `<div class="field"><label for="calc-${f.id}">${f.label}</label><input id="calc-${f.id}" type="number" inputmode="${f.step === 1 ? 'numeric' : 'decimal'}" value="${f.value}" min="0" max="${f.max}" step="${f.step}" aria-describedby="calc-${f.id}-error" required><span id="calc-${f.id}-error" class="calc-error" hidden>${f.error}</span></div>`).join('')}
    </div>
    <p id="calc-message" role="status"></p>
    <dl class="calc-out" aria-live="polite">
      <div><dt>Annual usage charges</dt><dd id="calc-now"></dd></div>
      <div><dt>If your volume doubles</dt><dd id="calc-double"></dd></div>
      <div><dt>Potential overcharge if 1 in 10 billed chats was abandoned</dt><dd id="calc-lost"></dd></div>
    </dl>
    <p class="note">Usage only. Budget separately for setup, seats and the people who will oversee the service. Your estimate goes into the buying brief you export.</p>
  </section>`;

export function wireCalculator(root, onUse = () => {}, onInvalid = () => {}, calc = root) {
  // The volume starts empty: a made-up one would show a frightening bill.
  let started = false;
  const field = (id) => calc.querySelector(`#calc-${id}`);
  const draw = () => {
    const values = {};
    for (const f of FIELDS) {
      const input = field(f.id);
      const n = input.valueAsNumber;
      const ok = input.validity.valid && valid(f, n);
      const waiting = !ok && f.id === 'volume' && !started;
      field(f.id + '-error').hidden = ok || waiting;
      input.setAttribute('aria-invalid', String(!ok && !waiting));
      values[f.id] = ok ? n : null;
    }
    const year = annualCost(values);
    const out = calc.querySelector('.calc-out');
    out.hidden = year === null;
    field('message').textContent = !out.hidden ? '' : values.volume === null && !started ? 'Add how many conversations you handle in a month to see the bill.' : 'Estimate paused. Check the highlighted fields.';
    for (const [id, factor] of [['now', 1], ['double', 2], ['lost', 0.1]]) {
      field(id).textContent = out.hidden ? '' : money(year * factor);
    }
    field('message').classList?.toggle('waiting', values.volume === null && !started);
    return !out.hidden;
  };
  root.addEventListener('input', (e) => {
    if (!e.target.matches('.calc input')) return;
    if (e.target === field('volume')) started = true;
    // The common bridge deduplicates per eligible measurement period.
    // A pre-consent edit must not consume the first eligible edit.
    if (draw()) onUse();
  });
  // Don't count the blank instant between deleting and replacing a number.
  function check(e) {
    if (!e.target.matches('.calc input') || draw()) return;
    if (e.target.getAttribute('aria-invalid') === 'true') onInvalid();
  }
  root.addEventListener('change', check);
  root.addEventListener('focusout', check);
  draw();
}
