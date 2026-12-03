const assert = require('node:assert/strict');
const { run, storage } = require('./harness.cjs');

const code = '26111101';
const redeem = value => run('redeemRewardCode(' + JSON.stringify(value) + ')');
const balance = () => run('s.gems');
const startingGems = balance();

assert.doesNotMatch(run('settingsPane()'), /rewardCode/);
assert.match(run('convenientMenu()'), /openMenu\('rewardCode'\)/);
assert.match(run('rewardCodePane()'), /inputmode="text"/);
assert.match(redeem(''), /입력/);
assert.match(redeem('00abc'), /8자리/);
assert.match(redeem('00ABCD01'), /등록되지/);
assert.match(redeem('00000000'), /등록되지/);
assert.equal(balance(), startingGems);

run('const storeNormally = localStorage.setItem; localStorage.setItem = () => { throw Error("full"); };');
assert.match(redeem(code), /저장에 실패/);
assert.equal(balance(), startingGems);
assert.equal(storage.size, 0);
run('localStorage.setItem = storeNormally');

// A code sends a gift to the mailbox; taking the mail pays it once.
const mailed = redeem('２６１１-１１０１');
assert.equal(mailed.mailed, true);assert.equal(mailed.rewards.gems, 100);
assert.equal(balance(), startingGems);
assert.ok(run("mailboxEntries('pending').some(m=>m.id==='coupon:folzun-first-gift')"));
assert.match(redeem(code), /이미/);
assert.equal(run("claimMailById('coupon:folzun-first-gift')"), true);
assert.equal(balance(), startingGems + 100);
assert.equal(run("claimMailById('coupon:folzun-first-gift')"), false);
assert.match(redeem(code), /이미/);
run('s=migrate(JSON.parse(localStorage.getItem(saveTarget())))');
assert.match(redeem(code), /이미/);
assert.equal(run("mailState('coupon:folzun-first-gift').claimed"), true);
assert.equal(balance(), startingGems + 100);
// The test code: letters allowed, any case.
const gold = run('s.gold');
assert.equal(redeem('t1e0-s2t9').mailed, true);
assert.equal(run("claimMailById('coupon:test-t1e0s2t9')"), true);
assert.equal(run('s.gold'), gold + 1000000);assert.equal(balance(), startingGems + 10100);
console.log('Reward code validation, rollback, retry, duplicate, and reload passed.');
