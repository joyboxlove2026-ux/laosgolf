/**
 * Minimal Express-compatible router for Cloudflare Workers.
 *
 * It supports just what this app uses: app.use / get / post / patch / delete,
 * ":param" routes, req.body / params / query / headers, and res.status().json(),
 * res.setHeader(), res.send(). Async handlers (and rejected promises) are handled.
 */
export interface MiniRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  query: Record<string, string | string[]>;
  params: Record<string, string>;
  body: any;
  [key: string]: any;
}

export interface MiniResponse {
  sent: boolean;
  status(code: number): MiniResponse;
  setHeader(name: string, value: string): MiniResponse;
  json(data: unknown): MiniResponse;
  send(data: string): MiniResponse;
}

export type NextFunction = () => void;
export type Handler = (req: any, res: any, next: NextFunction) => unknown;

interface Layer {
  method: string | null; // null = any method
  regex: RegExp;
  keys: string[];
  handlers: Handler[];
}

function compilePath(path: string, prefix: boolean): { regex: RegExp; keys: string[] } {
  const keys: string[] = [];
  const pattern = path
    .split('/')
    .map((seg) => {
      if (seg.startsWith(':')) {
        keys.push(seg.slice(1));
        return '([^/]+)';
      }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return { regex: new RegExp(`^${pattern}${prefix ? '(?:/|$)' : '/?$'}`), keys };
}

export function createApp() {
  const layers: Layer[] = [];

  const add = (method: string | null, path: string, handlers: Handler[], prefix = false) => {
    const { regex, keys } = compilePath(path, prefix);
    layers.push({ method, regex, keys, handlers });
  };

  const app = {
    use(pathOrHandler: string | Handler, ...handlers: Handler[]) {
      if (typeof pathOrHandler === 'string') add(null, pathOrHandler, handlers, true);
      else add(null, '', [pathOrHandler, ...handlers], true);
      return app;
    },
    get: (path: string, ...h: Handler[]) => (add('GET', path, h), app),
    post: (path: string, ...h: Handler[]) => (add('POST', path, h), app),
    patch: (path: string, ...h: Handler[]) => (add('PATCH', path, h), app),
    put: (path: string, ...h: Handler[]) => (add('PUT', path, h), app),
    delete: (path: string, ...h: Handler[]) => (add('DELETE', path, h), app),

    async handle(request: Request): Promise<Response> {
      const url = new URL(request.url);
      const headers: Record<string, string> = {};
      request.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));

      const query: Record<string, string | string[]> = {};
      url.searchParams.forEach((v, k) => {
        const cur = query[k];
        query[k] = cur === undefined ? v : Array.isArray(cur) ? [...cur, v] : [cur, v];
      });

      let body: any = {};
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        const text = await request.text();
        if (text) {
          if (text.length > 1_000_000) {
            return Response.json({ error: '요청 본문이 너무 큽니다.' }, { status: 413 });
          }
          try {
            body = JSON.parse(text);
          } catch {
            return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 });
          }
        }
      }

      const req: MiniRequest = { method: request.method, path: url.pathname, headers, query, params: {}, body };

      const outHeaders = new Headers();
      let statusCode = 200;
      let payload: BodyInit | null = null;
      let resolveDone!: () => void;
      const done = new Promise<void>((r) => (resolveDone = r));

      const res: MiniResponse = {
        sent: false,
        status(code) { statusCode = code; return res; },
        setHeader(name, value) {
          if (name.toLowerCase() === 'set-cookie') outHeaders.append(name, value);
          else outHeaders.set(name, value);
          return res;
        },
        json(data) {
          if (!res.sent) {
            outHeaders.set('Content-Type', 'application/json; charset=utf-8');
            payload = JSON.stringify(data);
            res.sent = true;
            resolveDone();
          }
          return res;
        },
        send(data) {
          if (!res.sent) {
            payload = data;
            res.sent = true;
            resolveDone();
          }
          return res;
        },
      };

      // Build the handler chain for this request (each handler remembers its route params).
      const chain: Array<{ fn: Handler; params: Record<string, string> }> = [];
      for (const layer of layers) {
        if (layer.method && layer.method !== request.method) continue;
        const m = layer.regex.exec(url.pathname);
        if (!m) continue;
        const params: Record<string, string> = {};
        layer.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
        for (const fn of layer.handlers) chain.push({ fn, params });
      }

      let index = 0;
      const next = async (): Promise<void> => {
        const entry = chain[index++];
        if (!entry) {
          res.status(404).json({ error: 'Not found' });
          return;
        }
        req.params = entry.params;
        let nextCalled = false;
        try {
          await entry.fn(req, res, () => {
            nextCalled = true;
            void next();
          });
          if (!nextCalled && !res.sent) {
            res.status(500).json({ error: '서버 오류가 발생했습니다.' });
          }
        } catch (err) {
          console.error('Unhandled route error:', err);
          res.status(500).json({ error: '서버 오류가 발생했습니다.' });
        }
      };

      void next();
      await done;
      return new Response(payload, { status: statusCode, headers: outHeaders });
    },
  };

  return app;
}
