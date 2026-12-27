// What an AI support vendor that bills per resolved conversation costs in a year.

const money = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function annualCost({ volume, rate, price }) {
  return volume * (rate / 100) * price * 12;
}

const FIELDS = [
  { id: 'volume', label: 'Conversations a month', value: 100000, min: 0, max: 100000000, step: 'any', error: 'Enter a number from 0 to 100,000,000.' },
  { id: 'rate', label: 'Billed as resolved (%)', value: 60, min: 0, max: 100, step: 'any', error: 'Enter a percentage from 0 to 100.' },
  { id: 'price', label: 'Price for each ($)', value: 1, min: 0, max: 1000, step: 'any', error: 'Enter a price from $0 to $1,000.' },
];

export const calculatorHtml = () => `
  <section class="calc" aria-labelledby="calc-title">
    <h3 id="calc-title">Estimate the cost of AI customer support</h3>
    <p>For vendors that charge for each conversation they resolve. These are example numbers, so replace them with the ones in your quote.</p>
    <div class="calc-fields">
      ${FIELDS.map((f) => `<div class="field"><label for="calc-${f.id}">${f.label}</label><input id="calc-${f.id}" type="number" inputmode="decimal" value="${f.value}" min="${f.min}" max="${f.max}" step="${f.step}" aria-describedby="calc-${f.id}-error"><p class="field-error" id="calc-${f.id}-error" role="alert"></p></div>`).join('')}
    </div>
    <dl class="calc-out" aria-live="polite">
      <div><dt>Annual vendor charges</dt><dd id="calc-now"></dd></div>
      <div><dt>If your volume doubles</dt><dd id="calc-double"></dd></div>
      <div><dt>Paid for nothing, if 1 in 10 was an abandoned chat</dt><dd id="calc-lost"></dd></div>
    </dl>
    <p class="note">Vendor charges only. Add implementation, seats and the people who will still oversee it.</p>
  </section>`;

export function wireCalculator(root, onUse = () => {}) {
  const input = (id) => root.querySelector(`#calc-${id}`);
  const show = (id, text) => (root.querySelector(`#calc-${id}`).textContent = text);
  // A number that can't be right gets a message and no total. Quietly fixing it
  // would print a bill for a figure the reader never typed.
  const draw = () => {
    const v = {};
    let ok = true;
    for (const f of FIELDS) {
      const el = input(f.id);
      const n = el.value.trim() === '' ? NaN : Number(el.value);
      const good = n >= f.min && n <= f.max;
      el.setAttribute('aria-invalid', String(!good));
      const error = good ? '' : f.error;
      if (root.querySelector(`#calc-${f.id}-error`).textContent !== error) show(`${f.id}-error`, error);
      v[f.id] = n;
      ok &&= good;
    }
    const year = annualCost(v);
    show('now', ok ? money(year) : '—');
    show('double', ok ? money(year * 2) : '—');
    show('lost', ok ? money(year * 0.1) : '—');
  };
  let used = false;
  root.addEventListener('input', (e) => {
    if (!e.target.closest('.calc')) return;
    draw();
    if (!used) onUse();
    used = true;
  });
  draw();
}
