// Rester connecté (ADR-099) : un 401 sur un appel renouvelle la session une fois, puis refait l'appel
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appel } from '../../public/js/bf-session.js';

const reponse = (status, corps) => ({ ok: status < 400, status, json: async () => corps });

test('jeton expiré : session-me renouvelle, l\'appel est refait et réussit', async () => {
  const vus = [];
  let expire = true;
  globalThis.fetch = async (url) => {
    vus.push(url.replace('/.netlify/functions/', ''));
    if (url.includes('session-me')) { expire = false; return reponse(200, { token: 't', user: {} }); }
    return expire ? reponse(401, { error: { message: 'Non connecté' } }) : reponse(200, { ok: 1 });
  };
  assert.deepEqual(await appel('leads', { query: '?vue=mes' }), { ok: 1 });
  assert.deepEqual(vus, ['leads?vue=mes', 'session-me', 'leads?vue=mes']);
});

test('refresh expiré aussi : une seule tentative, l\'erreur 401 remonte', async () => {
  const vus = [];
  globalThis.fetch = async (url) => { vus.push(url); return reponse(401, { error: { message: 'Session expirée' } }); };
  await assert.rejects(appel('leads'), (e) => e.status === 401);
  assert.equal(vus.length, 2);
});

test('les fonctions session-* ne déclenchent pas de renouvellement', async () => {
  const vus = [];
  globalThis.fetch = async (url) => { vus.push(url); return reponse(401, {}); };
  await assert.rejects(appel('session-login', { method: 'POST', body: {} }));
  assert.equal(vus.length, 1);
});
