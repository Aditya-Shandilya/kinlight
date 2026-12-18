import test from 'node:test';
import { simulate } from './play.js';

test('full 5-player bot games finish and stay valid', () => simulate(5));
