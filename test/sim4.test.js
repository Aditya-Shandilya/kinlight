import test from 'node:test';
import { simulate } from './play.js';

test('full 4-player bot games finish and stay valid', () => simulate(4));
