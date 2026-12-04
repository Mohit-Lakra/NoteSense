const test = require('node:test');
const assert = require('node:assert/strict');
const { updateSM2 } = require('../server/services/sm2');

test('successful second recall schedules six days', () => {
  assert.equal(updateSM2(5, 2.5, 1, 1).intervalDays, 6);
});
test('missed recall resets repetitions', () => {
  assert.equal(updateSM2(0, 2.5, 4, 16).repetitionNumber, 0);
});
