import test from 'node:test';
import assert from 'node:assert/strict';
import { routeCue, routeTo } from './navigation.js';

test('the first right turn is announced while approaching the first gate',() => {
  const first=[-17,-19], second=[-17,19];
  const approach=routeTo(-41,-21.1,first);
  const continuation=routeTo(...first,second).slice(1);
  const cue=routeCue(approach,{heading:Math.PI/2},continuation);
  assert.deepEqual(cue,{icon:'↱',message:'Right turn in 24 m'});
});

test('the guide turns the player around when they drive past a turn',() => {
  const route=routeTo(-8,-19,[-17,19]);
  assert.deepEqual(routeCue(route,{heading:Math.PI/2}),{icon:'↶',message:'Turn around'});
});
