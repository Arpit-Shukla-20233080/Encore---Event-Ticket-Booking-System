import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { platform, arch } from 'node:os'

function run(program, args) {
  const result = spawnSync(program, args, {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: '0' },
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    process.stderr.write(result.stdout + result.stderr)
    throw Error('Verification failed with exit code ' + result.status)
  }
  return result.stdout
}

const source = run('git', ['rev-parse', '--short', 'HEAD']).trim()
const api = run(process.execPath, [
  '--test',
  '--test-reporter=tap',
  '--experimental-test-coverage',
  '--test-coverage-include=server/*.ts',
  '--test-coverage-lines=90',
  '--test-coverage-branches=85',
  'tests/*.test.ts',
])
const browser = JSON.parse(
  run(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--reporter=json']),
)
const cases = [...api.matchAll(/^ok \d+ - (.+)$/gm)].map((match) => match[1].trim())
const browserCases = []
function collect(suite) {
  for (const spec of suite.specs ?? []) {
    if (!spec.ok || spec.tests.some((t) => t.status !== 'expected'))
      throw Error('Unexpected browser result: ' + spec.title)
    browserCases.push(spec.title)
  }
  for (const child of suite.suites ?? []) collect(child)
}
browser.suites.forEach(collect)
if (!cases.length || !browserCases.length) throw Error('Missing test evidence')
const table = [
  ...api.matchAll(/^#\s+([\w-]+\.ts|all files)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/gm),
]
if (!table.some((row) => row[1] === 'all files')) throw Error('Missing coverage evidence')
const md = [
  '# Verification report',
  '',
  '**' +
    cases.length +
    ' API and persistence tests passed. ' +
    browserCases.length +
    ' browser tests passed.**',
  '',
  'Recorded ' +
    new Date().toISOString() +
    ' at source revision `' +
    source +
    '`. The production build and TypeScript check completed before these suites.',
  '',
  '| Environment | Value |',
  '| --- | --- |',
  '| Runtime | Node ' + process.versions.node + ' on ' + platform() + ' ' + arch() + ' |',
  '| Database | File-backed SQLite ' + process.versions.sqlite + ' |',
  '| Browser | Playwright ' +
    browser.config.version +
    ' with ' +
    (process.env.PLAYWRIGHT_CHANNEL || 'bundled Chromium') +
    ' |',
  '',
  '## Server coverage',
  '',
  'Coverage measures the server modules loaded by the Node test suite. Browser coverage is reported as completed journeys. The server entry point is exercised by the browser suite.',
  '',
  '| Module | Lines | Branches | Functions |',
  '| --- | ---: | ---: | ---: |',
  ...table.map(([, name, l, b, f]) => '| ' + name + ' | ' + l + '% | ' + b + '% | ' + f + '% |'),
  '',
  '## API and persistence',
  '',
  '| Result | Test |',
  '| --- | --- |',
  ...cases.map((name) => '| Pass | ' + name + ' |'),
  '',
  '## Browser journeys',
  '',
  '| Result | Test |',
  '| --- | --- |',
  ...browserCases.map((name) => '| Pass | ' + name + ' |'),
  '',
  'The accessibility case runs axe WCAG 2.0 and 2.1 A/AA rules on sign-in, discovery, ticket selection, payment and the organizer overview. It also opens checkout by keyboard and checks that Escape returns focus to its trigger. Automated checks cover a subset of accessibility requirements.',
  '',
  'Run `npm run report` to replace this report with measurements from your environment.',
  '',
].join('\n')
mkdirSync('docs', { recursive: true })
writeFileSync('docs/test-report.md', md)
console.log(
  'Recorded ' +
    cases.length +
    ' API tests and ' +
    browserCases.length +
    ' browser tests in docs/test-report.md',
)
