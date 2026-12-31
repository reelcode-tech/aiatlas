// The invitation to bring Liat a proposal, in the words of the purchase at hand.
// The comparison, the finder, the contracts guide and the printed brief share it.

// What a contract has to settle besides the price, whatever is being bought.
export const BEYOND_PRICE = [
  ['Your data', 'Ask where it will be stored, who can see it, and whether the vendor can use it to train its AI.'],
  ['Its mistakes', 'Ask how often it gets things wrong and who checks its work. Settle who pays when a mistake costs you money.'],
  ['Your way out', 'Settle the renewal price, the notice period and how you’ll get your data back if you leave.'],
];

// For a purchase the Atlas doesn't cover. Nothing here is about a particular vendor.
export const ANY_CONTRACT = [
  'Get the billing unit in writing. You might pay for each user, applicant, document or task. Ask what counts as one, and who does the counting.',
  'Price the add-ons and the setup work now. Ask what the second year will cost, not only the first.',
];

// What Liat looks at. The first line depends on what is being bought.
export const examines = (examine = '') => [
  examine || 'What each price leaves out at your volume',
  'Whether the results they promise would hold at a company like yours',
  'What a pilot has to prove before you commit',
];

// Readers met an unnamed "me", so the invitation says who is offering.
// Both lines, and the steps, repeat what liatbenzur.com already says. Never add a fee.
export const WHO = 'I’m Liat Ben-Zur, a former Microsoft CVP and board director.';
export const WHO_FULL = 'I’m Liat Ben-Zur. I led a multibillion-dollar business at Microsoft and I serve on company boards. I’ve faced these decisions in both jobs.';
export const nextSteps = (many = false) => `Send me a short message. I’ll reply within two business days. Then we’ll spend 30 minutes on the ${many ? 'proposals themselves' : 'proposal itself'}.`;

export const LEAVE_WITH =
  'The assumptions most likely to change your decision, and the questions to put to the vendor before you sign.';
