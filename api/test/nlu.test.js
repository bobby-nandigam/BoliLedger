// node test/nlu.test.js  — verifies the NLU layer against the spec examples.
const { parse } = require('../src/nlu');
const known = ['Ramesh', 'Sita', 'Anil', 'Lakshmi'];

const cases = [
  ['Ramesh took groceries worth 350 rupees on credit today', 'ADD_CREDIT', 350, 'ramesh'],
  ['Ramesh paid 200 rupees', 'ADD_PAYMENT', 200, 'ramesh'],
  ['How much does Ramesh owe me?', 'QUERY_BALANCE', null, 'ramesh'],
  ['Ramesh ne 300 rupees udhaar liya', 'ADD_CREDIT', 300, 'ramesh'],
  ['Ramesh ki balance entha?', 'QUERY_BALANCE', null, 'ramesh'],
  ['Sita ne 500 ka saman udhaar liya', 'ADD_CREDIT', 500, 'sita'],
  ['Anil paid 150 rupaye', 'ADD_PAYMENT', 150, 'anil'],
  ['Lakshmi ichindi 400 rupees', 'ADD_PAYMENT', 400, 'lakshmi'],
  ['Who has pending payments', 'QUERY_PENDING', null, null],
  ['kaun kaun ka paisa baaki hai', 'QUERY_PENDING', null, null],
  ['that was wrong delete it', 'DELETE_LAST', null, null],
  ['Suresh took teen sau rupees udhaar', 'ADD_CREDIT', 300, 'suresh'],
  ['five hundred rupees Mohan credit', 'ADD_CREDIT', 500, 'mohan'],
  ['Rakesh settled', 'SETTLE', null, 'rakesh'],
  ['Ramesh ne pura de diya', 'SETTLE', null, 'ramesh'],
  ['Sita ka hisaab clear karo', 'SETTLE', null, 'sita'],
  ['Anil settled 150 rupees', 'ADD_PAYMENT', 150, 'anil'],
];

let pass = 0;
for (const [text, intent, amount, name] of cases) {
  const r = parse(text, known);
  const ok = r.intent === intent &&
    (amount === null || r.amount === amount) &&
    (name === null || (r.customerName || '').toLowerCase() === name);
  if (ok) pass++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${text}  ->  ${r.intent} / ${r.amount} / ${r.customerName}`);
}
console.log(`\n${pass}/${cases.length} cases passed`);
process.exit(pass === cases.length ? 0 : 1);
