'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { add, subtract, multiply, divide } = require('./calculator');

test('adds two numbers', () => assert.equal(add(7, -2), 5));
test('subtracts two numbers', () => assert.equal(subtract(2, 7), -5));
test('multiplies two numbers', () => assert.equal(multiply(7, -2), -14));
test('divides two numbers', () => assert.equal(divide(7, 2), 3.5));
test('rejects a zero divisor', () => assert.throws(() => divide(1, 0), RangeError));
