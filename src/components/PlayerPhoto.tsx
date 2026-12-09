import { useEffect, useState } from 'react';

/**
 * A player's photo: the lead image of their English Wikipedia article
 * (Wikimedia Commons, freely licensed), falling back to their Chess.com
 * avatar, then to initials. URLs are cached in localStorage.
 */
const KEY = 'ot.photos.v1';
const mem: Record<string, string> = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
})();
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(mem));
  } catch {
    /* ignore */
  }
};
const inflight = new Map<string, Promise<string>>();

async function lookup(wiki?: string, handle?: string): Promise<string> {
  if (wiki) {
    try {
      const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${wiki}`);
      if (r.ok) {
        const j = (await r.json()) as { thumbnail?: { source: string } };
        if (j.thumbnail?.source) return j.thumbnail.source;
      }
    } catch {
      /* fall through */
    }
  }
  if (handle) {
    try {
      const r = await fetch(`https://api.chess.com/pub/player/${handle}`);
      if (r.ok) {
        const j = (await r.json()) as { avatar?: string };
        if (j.avatar) return j.avatar;
      }
    } catch {
      /* fall through */
    }
  }
  return '';
}

export function PlayerPhoto({ name, wiki, handle, size = 48 }: { name: string; wiki?: string; handle?: string; size?: number }) {
  const key = wiki ?? handle ?? name;
  const [url, setUrl] = useState<string | undefined>(mem[key]);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (mem[key] !== undefined) return;
    let alive = true;
    let p = inflight.get(key);
    if (!p) {
      p = lookup(wiki, handle);
      inflight.set(key, p);
    }
    p.then((u) => {
      mem[key] = u;
      save();
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [key, wiki, handle]);
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('');
  return (
    <span className="player-photo" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {url && !broken ? <img src={url} alt={name} loading="lazy" onError={() => setBroken(true)} referrerPolicy="no-referrer" /> : initials}
    </span>
  );
}
