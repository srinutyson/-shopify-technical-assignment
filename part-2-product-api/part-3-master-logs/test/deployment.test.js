import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSimulatedDeployment } from '../src/deploymentValidation.js';

test('normalizes a valid simulated deployment payload', () => {
  const result = normalizeSimulatedDeployment({
    commitSha: 'A1B2C3D',
    branch: 'feature/theme-update',
    environment: 'Development',
    targetTheme: 'BeanCraft Dawn Theme'
  });

  assert.deepEqual(result, {
    commitSha: 'a1b2c3d',
    branch: 'feature/theme-update',
    environment: 'development',
    targetTheme: 'BeanCraft Dawn Theme'
  });
});

test('rejects a commit SHA that is not hexadecimal or is too short', () => {
  assert.throws(() => normalizeSimulatedDeployment({
    commitSha: 'xyz',
    branch: 'main',
    environment: 'development',
    targetTheme: 'BeanCraft Dawn Theme'
  }), /commitSha must be/);
});

test('rejects an unsupported deployment environment', () => {
  assert.throws(() => normalizeSimulatedDeployment({
    commitSha: 'a1b2c3d',
    branch: 'main',
    environment: 'qa',
    targetTheme: 'BeanCraft Dawn Theme'
  }), /environment must be/);
});

test('rejects unsafe branch characters', () => {
  assert.throws(() => normalizeSimulatedDeployment({
    commitSha: 'a1b2c3d',
    branch: 'main && whoami',
    environment: 'development',
    targetTheme: 'BeanCraft Dawn Theme'
  }), /branch may contain only/);
});
