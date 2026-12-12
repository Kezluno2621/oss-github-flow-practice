'use strict';

const calculator = require('../js/calculator');

const operations = new Map(Object.entries(calculator));

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function calculate(input) {
  const { operation, a, b } = input ?? {};
  const evaluate = operations.get(operation);
  if (!evaluate) {
    throw new ApiError(400, 'INVALID_OPERATION', 'Choose add, subtract, multiply or divide.');
  }
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    throw new ApiError(400, 'INVALID_OPERANDS', 'Both operands must be finite numbers.');
  }
  if (operation === 'divide' && b === 0) {
    throw new ApiError(422, 'DIVIDE_BY_ZERO', 'Cannot divide by zero.');
  }
  return finiteResult(operation, evaluate(a, b));
}

function finiteResult(operation, result) {
  if (!Number.isFinite(result)) {
    throw new ApiError(422, 'RESULT_OUT_OF_RANGE', 'The result is outside the supported range.');
  }
  return { operation, result };
}

module.exports = { ApiError, calculate, finiteResult };
