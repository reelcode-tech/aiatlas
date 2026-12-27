// "What could this contract cost you?": usage pricing, worked through.

const money = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function annualCost({ volume, rate, price }) {
  return volume * (rate / 100) * price * 12;
}

const FIELDS = [
  { id: 'volume', label: 'Conversations a month', value: 100000, min: 0, max: 100000000, step: 1000 },
  { id: 'rate', label: 'Billed as resolved (%)', value: 60, min: 0, max: 100, step: 1 },
  { id: 'price', label: 'Price for each ($)', value: 1, min: 0, max: 1000, step: 0.01 },
];

export const calculatorHtml = () => `
  <section class="calc" aria-labelledby="calc-title">
    <h3 id="calc-title">Work out the annual bill</h3>
    <p>These are example numbers. Replace them with the ones in your quote.</p>
    <div class="calc-fields">
      ${FIELDS.map((f) => `<div class="field"><label for="calc-${f.id}">${f.label}</label><input id="calc-${f.id}" type="number" inputmode="decimal" value="${f.value}" min="${f.min}" max="${f.max}" step="${f.step}"></div>`).join('')}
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
  const draw = () => {
    const v = Object.fromEntries(FIELDS.map((f) => [f.id, Math.min(f.max, Math.max(f.min, Number(input(f.id).value) || 0))]));
    const year = annualCost(v);
    root.querySelector('#calc-now').textContent = money(year);
    root.querySelector('#calc-double').textContent = money(year * 2);
    root.querySelector('#calc-lost').textContent = money(year * 0.1);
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
