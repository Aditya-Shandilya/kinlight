import test from 'node:test';
import { simulate } from './play.js';

test('full 6-player bot games finish and stay valid', () => simulate(6));
