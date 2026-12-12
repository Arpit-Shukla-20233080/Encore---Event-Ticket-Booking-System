import initSqlJs from 'sql.js'
import wasm from 'sql.js/dist/sql-wasm.wasm?url'

const runtime = initSqlJs({ locateFile: () => wasm })

export async function openDemoStore(bytes) {
  const { Database } = await runtime
  const db = new Database(bytes)
  db.run('PRAGMA foreign_keys=ON')
  return {
    close: () => db.close(),
    export: () => db.export(),
    exec: (sql) => db.run(sql),
    prepare(sql) {
      function rows(args, first) {
        const statement = db.prepare(sql)
        try {
          statement.bind(args)
          if (first) return statement.step() ? statement.getAsObject() : undefined
          const results = []
          while (statement.step()) results.push(statement.getAsObject())
          return results
        } finally {
          statement.free()
        }
      }
      return {
        get: (...args) => rows(args, true),
        all: (...args) => rows(args, false),
        run(...args) {
          db.run(sql, args)
          return { changes: db.getRowsModified() }
        },
      }
    },
  }
}
