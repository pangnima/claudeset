#!/usr/bin/env node
// 검증용 — 만든 HTML에 axe-core를 돌려 위반을 출력한다(산출물은 건드리지 않는다).
// 사용: node axe-run.mjs <파일.html> --axe=<axe.min.js 경로> [--chrome=<chrome 실행 파일>] [--width=1280]
// 산출물의 CSP가 스크립트 주입을 막으므로, CSP 메타를 뺀 임시 사본에 axe를 넣어 헤드리스 Chrome으로 연다.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const opt = (name, fallback) => {
	const hit = args.find((a) => a.startsWith(`--${name}=`))
	return hit ? hit.slice(name.length + 3) : fallback
}
const file = args.find((a) => !a.startsWith('--'))
const axePath = opt('axe')
const chrome = opt('chrome', process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome')
const width = opt('width', '1280')
if (!file || !axePath) {
	console.error('사용: node axe-run.mjs <파일.html> --axe=<axe.min.js 경로> [--chrome=] [--width=1280]')
	process.exit(2)
}

const runner = `
axe.run(document, { resultTypes: ['violations', 'incomplete'] }).then(function (r) {
	var pick = function (list) {
		return list.map(function (v) {
			return { id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map(function (n) { return n.target.join(' ') + ' :: ' + (n.failureSummary || '').replace(/\\s+/g, ' ').slice(0, 160) }) }
		})
	}
	var pre = document.createElement('pre')
	pre.id = 'axe-result'
	pre.textContent = JSON.stringify({ violations: pick(r.violations), incomplete: pick(r.incomplete), passes: r.passes.length })
	document.body.appendChild(pre)
})`

const html = readFileSync(resolve(file), 'utf8')
	.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
	.replace('</body>', () => `<script>${readFileSync(resolve(axePath), 'utf8')}</script><script>${runner}</script></body>`)
const dir = mkdtempSync(join(tmpdir(), 'md-html-axe-'))
const copy = join(dir, 'page.html')
writeFileSync(copy, html)

const run = spawnSync(
	chrome,
	['--headless=new', '--disable-gpu', `--window-size=${width},900`, '--virtual-time-budget=20000', '--dump-dom', pathToFileURL(copy).href],
	{ encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
)
rmSync(dir, { recursive: true, force: true })
if (run.error) {
	console.error(`Chrome을 실행하지 못했습니다: ${run.error.message}`)
	process.exit(2)
}
const found = /<pre id="axe-result">([\s\S]*?)<\/pre>/.exec(run.stdout)
if (!found) {
	console.error('axe 결과를 읽지 못했습니다(실행 시간이 모자랐을 수 있습니다).')
	process.exit(2)
}
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const result = JSON.parse(decode(found[1]))
const show = (title, list) => {
	console.log(`${title}: ${list.length}`)
	for (const v of list) {
		console.log(`  [${v.impact || '-'}] ${v.id} — ${v.help} (${v.nodes.length}곳)`)
		for (const n of v.nodes.slice(0, 5)) console.log(`      ${n}`)
	}
}
console.log(`axe: 통과 규칙 ${result.passes}개 · 화면 너비 ${width}`)
show('위반', result.violations)
show('확인 필요', result.incomplete)
process.exit(result.violations.length ? 1 : 0)
