const publishedBase = 'https://r92u.github.io/pcbuilder/';

async function readSnapshot(url, fetcher, timeout) {
  const response = await fetcher(url, {cache: 'no-cache', signal: AbortSignal.timeout(timeout)});
  if (!response.ok) throw new Error('Price data unavailable');
  const data = await response.json();
  if (data?.schemaVersion !== 1 || !data.items || typeof data.items !== 'object' || Array.isArray(data.items)) {
    throw new Error('Invalid price data');
  }
  return data;
}

export async function fetchPriceData(file, fetcher = fetch, hostname = globalThis.location?.hostname) {
  // Pages publishes both snapshots after every successful price refresh.
  if (hostname === 'pcmaker-olnw.onrender.com' || hostname === 'pcmaker-test.onrender.com') {
    try {
      return await readSnapshot(publishedBase + file, fetcher, 4000);
    } catch {
      // The bundled snapshot is available if the published feed cannot be read.
    }
  }
  return readSnapshot('./' + file, fetcher, 8000);
}
