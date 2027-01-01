import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const script = readFileSync('dist/bilibili-filter.user.js', 'utf8')
const meta = readFileSync('dist/bilibili-filter.meta.js', 'utf8').trimEnd()
const download = 'https://github.com/ruantu/bilibili-filter/releases/latest/download'

assert.match(version, /^\d+\.\d+\.\d+$/)
if (process.env.GITHUB_REF_TYPE === 'tag') {
    assert.equal(process.env.GITHUB_REF_NAME, `v${version}`)
}

assert.ok(meta.startsWith('// ==UserScript==') && meta.endsWith('// ==/UserScript=='))
assert.ok(script.startsWith(meta))
assert.doesNotMatch(meta, /^\/\/ @require\s/m)
const fields = new Map(Array.from(meta.matchAll(/^\/\/ @([\w-]+)[ \t]+(.+)$/gm), ([, key, value]) => [key, value]))
assert.equal(fields.get('name'), 'bilibili 过滤大师')
assert.equal(fields.get('version'), version)
assert.equal(fields.get('run-at'), 'document-start')
assert.equal(fields.get('match'), '*://*.bilibili.com/*')
assert.equal(fields.get('downloadURL'), `${download}/bilibili-filter.user.js`)
assert.equal(fields.get('updateURL'), `${download}/bilibili-filter.meta.js`)
assert.ok(script.includes('GM_registerMenuCommand'))
assert.ok(script.includes(readFileSync('LICENSE', 'utf8').trim()))
new Script(script)
