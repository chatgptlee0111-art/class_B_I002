import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {firebaseConfig} from '../js/firebase-config.mjs';

test('Firebase Web 設定與 Console 專案及 CLI 目標一致', async () => {
  assert.equal(firebaseConfig.projectId, 'porjectb');
  assert.equal(firebaseConfig.authDomain, 'porjectb.firebaseapp.com');
  assert.equal(firebaseConfig.appId, '1:661536207330:web:8b3283cbeb35e3a0acc9bb');
  const cli = JSON.parse(await readFile(new URL('../.firebaserc', import.meta.url), 'utf8'));
  assert.equal(cli.projects.default, firebaseConfig.projectId);
});
