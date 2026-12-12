import { match } from 'path-to-regexp'

// Register the same route handlers as Express, then invoke them on a local request.
export function Router() {
  const routes = []
  const guards = []
  const router = {
    routes,
    param(name, handle) {
      guards.push((req, res, next) => {
        if (req.params[name] === undefined) return next()
        return handle(req, res, next, req.params[name])
      })
    },
    use(path, child) {
      if (path.routes) return router.use('', path)
      if (typeof path === 'function') {
        guards.push(path)
        return
      }
      for (const route of child.routes) {
        add(route.method, (path + route.path).replace(/\/$/, '') || '/', route.handlers)
      }
    },
  }
  function add(method, path, handlers) {
    for (const pattern of [path].flat()) {
      routes.push({
        method,
        path: pattern,
        match: match(pattern),
        handlers: [...guards, ...handlers],
      })
    }
  }
  for (const method of ['get', 'put', 'post', 'patch', 'delete']) {
    router[method] = (path, ...handlers) => add(method.toUpperCase(), path, handlers)
  }
  return router
}

export async function dispatch(router, url, options, session) {
  for (const route of router.routes) {
    if (route.method !== (options.method || 'GET')) continue
    const matched = route.match(url.pathname)
    if (!matched) continue
    const req = {
      headers: { authorization: session.token ? 'Bearer ' + session.token : undefined },
      params: matched.params,
      query: Object.fromEntries(url.searchParams),
      body: options.body ? JSON.parse(options.body) : {},
      get: (name) => new Headers(options.headers).get(name) ?? undefined,
    }
    let status = 200,
      type = 'text/plain',
      response
    const res = {
      locals: {},
      cookie(_name, value) {
        session.token = value
        return this
      },
      clearCookie() {
        session.token = ''
        return this
      },
      status(n) {
        status = n
        return this
      },
      json(value) {
        response = Response.json(value, { status })
        return this
      },
      sendStatus(n) {
        response = new Response(null, { status: n })
        return this
      },
      attachment() {
        return this
      },
      type(value) {
        type = value
        return this
      },
      send(value) {
        response = new Response(value, { status, headers: { 'Content-Type': type } })
        return this
      },
    }
    for (const handle of route.handlers) {
      let advance = false
      await handle(req, res, () => {
        advance = true
      })
      if (!advance) break
    }
    if (!response) throw Error('The demo request did not return a response.')
    return response
  }
  return Response.json({ error: { message: 'This demo page was not found.' } }, { status: 404 })
}
