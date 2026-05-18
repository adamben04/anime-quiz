addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request));
});

async function handleRequest(request) {
  const url = new URL(request.url);
  const target = url.searchParams.get('url');
  if (!target) {
    return new Response(JSON.stringify({ error: 'missing url parameter `url`' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const resp = await fetch(target, {
      headers: { 'User-Agent': 'AnimeMusicArena/1.0 (+https://example.com)' },
      cf: { cacheTtl: 60 }
    });

    if (!resp.ok) return new Response('Upstream fetch failed', { status: 502 });
    const text = await resp.text();

    // Try to extract JSON-LD playlist blocks first
    const ldMatches = [...text.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    let items = [];
    for (const m of ldMatches) {
      try {
        const data = JSON.parse(m[1]);
        if (Array.isArray(data)) items = items.concat(data);
        else items.push(data);
      } catch (e) {
        // ignore
      }
    }

    // Fallback: simple / lightweight regex extraction for trackName + artistName
    if (items.length === 0) {
      const fallback = [...text.matchAll(/"trackName"\s*:\s*"([^\"]+)"[\s\S]{0,180}?"artistName"\s*:\s*"([^\"]+)"/gi)];
      items = fallback.map(m => ({ trackName: m[1], artistName: m[2] }));
    }

    const songs = items.flatMap(node => {
      if (!node) return [];
      if (node.trackName && node.artistName) return [{ title: node.trackName, artist: node.artistName }];
      if (node.name && node.byArtist && node.byArtist.name) return [{ title: node.name, artist: node.byArtist.name }];
      return [];
    });

    return new Response(JSON.stringify({ songs }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
