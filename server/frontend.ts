import express, { type Express } from 'express'
import { resolve } from 'node:path'

export function mountFrontend(app: Express, dist: string) {
  app.use('/assets', express.static(resolve(dist, 'assets'), { immutable: true, maxAge: '1y' }))
  app.use(express.static(dist, { index: false }))
  app.get('/{*path}', (req, res) => {
    if (req.accepts('html') && !req.path.split('/').pop()?.includes('.')) {
      res.sendFile('index.html', { root: dist })
    } else {
      res.sendStatus(404)
    }
  })
}
