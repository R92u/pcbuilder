import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchPriceData} from '../dist/price-feed.js';

const renderHosts = ['pcmaker-olnw.onrender.com', 'pcmaker-test.onrender.com'];
const snapshot = {schemaVersion: 1, items: {ru: {}}};
const validResponse = () => ({ok: true, json: async () => snapshot});

for (const [file, host] of [['live-prices.json', renderHosts[0]], ['price-history.json', renderHosts[1]]]) {
  test(`Render uses the published ${file} on its first request`, async () => {
    const urls = [];
    const data = await fetchPriceData(file, async url => {
      urls.push(url);
      return validResponse();
    }, host);
    assert.deepEqual(urls, [`https://r92u.github.io/pcbuilder/${file}`]);
    assert.deepEqual(data, snapshot);
  });
}

test('Render falls back to local prices after a network error or invalid response', async () => {
  for (const fail of [
    () => { throw new Error('offline'); },
    () => ({ok: false}),
    () => ({ok: true, json: async () => ({items: []})}),
  ]) {
    const urls = [];
    const data = await fetchPriceData('live-prices.json', async url => {
      urls.push(url);
      return url.startsWith('./') ? validResponse() : fail();
    }, renderHosts[0]);
    assert.equal(urls.length, 2);
    assert.equal(urls[1], './live-prices.json');
    assert.deepEqual(data, snapshot);
  }
});

test('Pages and local builds use their own files', async () => {
  for (const host of ['r92u.github.io', 'localhost']) {
    await fetchPriceData('price-history.json', async url => {
      assert.equal(url, './price-history.json');
      return validResponse();
    }, host);
  }
});
