#!/usr/bin/env node
// 접근성 감사 정의의 두 판이 공유 부분에서 어긋나지 않았는지 본다.
//   node check-sync.mjs <astroTemplate 폴더> [--html-agents <폴더>]
//
//   Astro판(원본)  <astroTemplate>/.claude/agents/a11y-reviewer.md · a11y-reporter.md
//   HTML판(파생)   ~/.claude/agents/a11y-html-reviewer.md · a11y-html-reporter.md
//
// 견주는 것
//   reviewer  스크립트 코드 블록(제목으로 짝지음) · KWCAG 매핑표 · 심각도 표 · 출력 스키마 예시의 키 구조
//   reporter  입력 계약의 스키마 줄 · 표기 맵 · 리포트 템플릿의 절 제목
// 다른 곳이 있으면 어디가 다른지 보여 주고 종료 코드 1로 끝난다. 의도된 차이는 아래 목록에 둔다.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** 판마다 다르게 두기로 한 블록(내용 비교를 하지 않는다) */
const DIFFERENT_BY_DESIGN = ['소스 위치 조회 스크립트']
/** HTML판에만 있는 블록 */
const HTML_ONLY = ['검사 제외 적용 스크립트']
/** 블록 안에서 판마다 달라도 되는 줄 */
const LINE_ALLOW = { 'axe 실행 스크립트': (line) => /^\s*const LOCAL = /.test(line) }

const args = process.argv.slice(2)
const flag = (name, def) => {
	const i = args.indexOf(`--${name}`)
	return i >= 0 && args[i + 1] ? args[i + 1] : def
}
const astroRoot = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--html-agents')
if (!astroRoot) {
	console.error('사용법: node check-sync.mjs <astroTemplate 폴더> [--html-agents <폴더>]')
	process.exit(2)
}
const htmlAgents = flag('html-agents', path.join(os.homedir(), '.claude', 'agents'))

const read = (file) => {
	if (!fs.existsSync(file)) {
		console.error(`파일 없음: ${file}`)
		process.exit(2)
	}
	return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
}
// 이름만 다른 것은 같은 것으로 본다
const unify = (text) => text.replaceAll('a11y-html-reviewer', 'a11y-reviewer').replaceAll('a11y-html-reporter', 'a11y-reporter').replaceAll('/a11y:audit-html', '/a11y:audit')

let problems = 0
const ok = (label) => console.log(`  같음    ${label}`)
const note = (label, why) => console.log(`  의도    ${label} — ${why}`)
const bad = (label, why, detail = []) => {
	problems += 1
	console.log(`  다름    ${label} — ${why}`)
	for (const line of detail) console.log(`            ${line}`)
}

/** ```js 블록을 제목 → 코드로. 제목은 첫 주석 줄(" — " 앞까지), 없으면 바로 위 제목 줄 */
function blocks(md) {
	const out = new Map()
	const lines = md.split('\n')
	let heading = ''
	for (let i = 0; i < lines.length; i++) {
		const h = lines[i].match(/^#{2,4}\s+(.*)$/)
		if (h) heading = h[1].trim()
		if (lines[i] !== '```js') continue
		const start = i + 1
		let end = start
		while (end < lines.length && lines[end] !== '```') end += 1
		const body = lines.slice(start, end)
		const title = body[0] && body[0].startsWith('// ') ? body[0].slice(3).split(' — ')[0].trim() : heading
		const key = title.replace(/\(정적 HTML\)$/, '').trim()
		out.set(key, body)
		i = end
	}
	return out
}

/** 처음 달라지는 줄을 앞뒤와 함께 */
function firstDiff(a, b) {
	const n = Math.max(a.length, b.length)
	for (let i = 0; i < n; i++) {
		if (a[i] !== b[i]) {
			const cut = (s) => (s === undefined ? '(없음)' : s.trim().slice(0, 110))
			return [`${i + 1}번째 줄`, `Astro: ${cut(a[i])}`, `HTML : ${cut(b[i])}`]
		}
	}
	return []
}

/** from 제목 줄부터 다음 같은 수준 이상의 제목 전까지 */
function section(md, title) {
	const lines = md.split('\n')
	const at = lines.findIndex((l) => /^#{2,4}\s/.test(l) && l.replace(/^#+\s+/, '').startsWith(title))
	if (at < 0) return null
	const level = lines[at].match(/^#+/)[0].length
	let end = at + 1
	while (end < lines.length && !(/^#{2,4}\s/.test(lines[end]) && lines[end].match(/^#+/)[0].length <= level)) end += 1
	return lines.slice(at + 1, end)
}
const tableRows = (lines) => (lines || []).filter((l) => l.trimStart().startsWith('|'))

/** JSON 예시의 키 구조(값은 보지 않는다). 배열은 첫 원소의 구조 */
function shape(value, prefix = '', out = []) {
	if (Array.isArray(value)) {
		if (value.length && typeof value[0] === 'object' && value[0] !== null) shape(value[0], `${prefix}[]`, out)
	} else if (value && typeof value === 'object') {
		for (const key of Object.keys(value)) {
			// URL·프로필 이름처럼 예시마다 다른 키는 구조가 아니다
			const dynamic = /^https?:|^(pc|mo|ios) https?:|^\d+\.\d+\.\d+$/.test(key)
			const name = dynamic ? '<키>' : key
			if (!out.includes(`${prefix}.${name}`)) out.push(`${prefix}.${name}`)
			shape(value[key], `${prefix}.${name}`, out)
		}
	}
	return out
}
function schemaExample(md) {
	const m = md.match(/## 출력 스키마[\s\S]*?```json\n([\s\S]*?)\n```/)
	if (!m) return null
	try {
		return shape(JSON.parse(m[1])).sort()
	} catch (e) {
		return `JSON 예시를 읽지 못함: ${e.message}`
	}
}

// ── reviewer
console.log('reviewer')
const aRev = unify(read(path.join(astroRoot, '.claude', 'agents', 'a11y-reviewer.md')))
const hRev = unify(read(path.join(htmlAgents, 'a11y-html-reviewer.md')))
const aBlocks = blocks(aRev)
const hBlocks = blocks(hRev)
for (const [key, a] of aBlocks) {
	const label = `스크립트 "${key}"`
	const h = hBlocks.get(key)
	if (!h) {
		bad(label, 'HTML판에 없음')
		continue
	}
	if (DIFFERENT_BY_DESIGN.includes(key)) {
		note(label, '판마다 다르게 둔다')
		continue
	}
	const allow = LINE_ALLOW[key]
	const strip = (lines) => (allow ? lines.filter((l) => !allow(l)) : lines)
	const d = firstDiff(strip(a), strip(h))
	if (d.length) bad(label, '내용이 다름', d)
	else if (allow && a.join('\n') !== h.join('\n')) note(label, '허용한 줄만 다름')
	else ok(label)
}
for (const key of hBlocks.keys()) {
	if (aBlocks.has(key)) continue
	if (HTML_ONLY.includes(key)) note(`스크립트 "${key}"`, 'HTML판에만 있다')
	else bad(`스크립트 "${key}"`, 'Astro판에 없음(HTML판에만 있는 블록이면 HTML_ONLY에 더한다)')
}
for (const title of ['매핑표 — KWCAG 2.2 33항목 전부', '심각도 기준']) {
	const a = tableRows(section(aRev, title))
	const h = tableRows(section(hRev, title))
	if (!a.length || !h.length) bad(`표 "${title}"`, '절을 찾지 못함')
	else {
		const d = firstDiff(a, h)
		if (d.length) bad(`표 "${title}"`, '내용이 다름', d)
		else ok(`표 "${title}" (${a.length}줄)`)
	}
}
{
	const a = schemaExample(aRev)
	const h = schemaExample(hRev)
	if (!Array.isArray(a) || !Array.isArray(h)) bad('출력 스키마 예시', String(Array.isArray(a) ? h : a))
	else {
		const onlyA = a.filter((k) => !h.includes(k))
		const onlyH = h.filter((k) => !a.includes(k))
		if (onlyA.length || onlyH.length) bad('출력 스키마 예시의 키 구조', '키가 다름', [...onlyA.map((k) => `Astro에만: ${k}`), ...onlyH.map((k) => `HTML에만 : ${k}`)])
		else ok(`출력 스키마 예시의 키 구조 (${a.length}개)`)
	}
	const ver = (md) => (md.match(/"schemaVersion": (\d+)/) || [])[1]
	if (ver(aRev) !== ver(hRev)) bad('schemaVersion', `Astro ${ver(aRev)} · HTML ${ver(hRev)}`)
	else ok(`schemaVersion ${ver(aRev)}`)
}

// ── reporter
console.log('reporter')
const aRep = unify(read(path.join(astroRoot, '.claude', 'agents', 'a11y-reporter.md')))
const hRep = unify(read(path.join(htmlAgents, 'a11y-html-reporter.md')))
{
	const contract = (md) => (section(md, '입력 계약') || []).filter((l) => /^\s+- `(meta|summary|findings\[\])`|^- `screenReader`|schemaVersion/.test(l))
	const d = firstDiff(contract(aRep), contract(hRep))
	if (!contract(aRep).length) bad('입력 계약', '절을 찾지 못함')
	else if (d.length) bad('입력 계약의 스키마 줄', '내용이 다름', d)
	else ok(`입력 계약의 스키마 줄 (${contract(aRep).length}줄)`)

	const map = (md) => tableRows(section(md, '작성 규칙')).filter((l) => /`/.test(l) || /JSON 값/.test(l))
	const d2 = firstDiff(map(aRep), map(hRep))
	if (!map(aRep).length) bad('표기 맵', '표를 찾지 못함')
	else if (d2.length) bad('표기 맵', '내용이 다름', d2)
	else ok(`표기 맵 (${map(aRep).length}줄)`)

	// 템플릿 안의 절 제목(네 개짜리 펜스 안)
	const headings = (md) => {
		const m = md.match(/````markdown\n([\s\S]*?)\n````/)
		return m ? m[1].split('\n').filter((l) => /^#{2,3} \d/.test(l)) : []
	}
	const d3 = firstDiff(headings(aRep), headings(hRep))
	if (!headings(aRep).length) bad('리포트 템플릿', '템플릿 블록을 찾지 못함')
	else if (d3.length) bad('리포트 템플릿의 절 제목', '내용이 다름', d3)
	else ok(`리포트 템플릿의 절 제목 (${headings(aRep).length}개)`)
}

console.log(problems ? `\n어긋난 곳 ${problems}건 — Astro판을 기준으로 HTML판을 맞춘다(README의 동기화 절차).` : '\n두 판이 맞습니다.')
process.exit(problems ? 1 : 0)
