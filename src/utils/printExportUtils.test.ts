import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPrintOutcome } from './printExportUtils';

test('classifyPrintOutcome detects silently blocked print inside sandboxed embedded iframe', () => {
  assert.equal(
    classifyPrintOutcome({
      threw: false,
      sawBeforePrint: false,
      sawAfterPrint: false,
      elapsedMs: 12,
      isEmbeddedFrame: true,
    }),
    'blocked'
  );
});

test('classifyPrintOutcome treats thrown print error as blocked', () => {
  assert.equal(
    classifyPrintOutcome({
      threw: true,
      sawBeforePrint: false,
      sawAfterPrint: false,
      elapsedMs: 5,
      isEmbeddedFrame: false,
    }),
    'blocked'
  );
});

test('classifyPrintOutcome recognizes successful print when beforeprint or afterprint fires even in embedded frame', () => {
  assert.equal(
    classifyPrintOutcome({
      threw: false,
      sawBeforePrint: true,
      sawAfterPrint: false,
      elapsedMs: 20,
      isEmbeddedFrame: true,
    }),
    'printed'
  );
  assert.equal(
    classifyPrintOutcome({
      threw: false,
      sawBeforePrint: false,
      sawAfterPrint: true,
      elapsedMs: 15,
      isEmbeddedFrame: true,
    }),
    'printed'
  );
});

test('classifyPrintOutcome treats normal top-level browser print as printed', () => {
  assert.equal(
    classifyPrintOutcome({
      threw: false,
      sawBeforePrint: false,
      sawAfterPrint: false,
      elapsedMs: 8,
      isEmbeddedFrame: false,
    }),
    'printed'
  );
});
