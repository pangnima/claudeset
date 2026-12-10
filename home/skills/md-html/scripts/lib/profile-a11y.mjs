// 접근성 감사 리포트(a11y-reporter·a11y-html-reporter가 쓰는 형식) 전용 꾸밈.
// 원칙: 글자를 옮기거나 지우지 않는다 — 감싸는 요소, class·data 속성, 글자를 감싸는 span만 더한다.
// 구간은 위치가 아니라 내용(제목 글자, 표 머리 셀, 굵은 머리말)으로 찾고, 알아보지 못하면 그 구간만 그대로 둔다.
// 리포트 형식의 원천: 프로젝트 .claude/agents/a11y-reporter.md의 "리포트 템플릿" 절 — 형식이 바뀌면 이 파일과 test/fixtures를 함께 본다.
import { htmlBlock, htmlInline, textToken, inlineText, escapeHtml } from './parse.mjs'

const SEV = { 치명적: 'critical', 심각: 'serious', 보통: 'moderate', 경미: 'minor', '확인 필요': 'review' }
const STATUS = { 미확인: 'pending', 통과: 'pass', 미달: 'fail', '해당 없음': 'na' }
const SEV_NAMES = '치명적|심각|보통|경미'
const H2_KEYS = ['요약', '우선순위', '상세', '체크리스트', '확인 필요', '통과', '부록', '스크린리더']
const META_LABELS = '기준|모드|기기|대상|dev URL|실행 도구'
const LEADS = { '검사 범위': 'scope', '지난 감사 대비': 'diff', '종합 판정': 'verdict', 스크린리더: 'sr', 경고: 'warn', 문제: 'problem', '영향 사용자': 'impact', '검증 방법': 'verify' }
const FINDING_RE = new RegExp(`^\\[(A11Y-\\d+)\\] (.+) \\((${SEV_NAMES})\\)$`)

/** 이 문서가 접근성 감사 리포트인가 */
export function detect(toc) {
	const h1 = toc.find((h) => h.level === 1)
	if (!h1 || !h1.text.startsWith('웹 접근성 점검 리포트')) return false
	const hits = toc.filter((h) => h.level === 2 && /^\d+\. /.test(h.text) && H2_KEYS.some((k) => h.text.includes(k)))
	return hits.length >= 5
}

function badge(text, kind, extra = '') {
	return [htmlInline(`<span class="badge badge--${kind}${extra}">`), textToken(text), htmlInline('</span>')]
}

function devicesOf(text) {
	const out = []
	if (/\bPC\b/.test(text)) out.push('pc')
	if (/모바일|\bMO\b/.test(text)) out.push('mo')
	if (/iOS/.test(text)) out.push('ios')
	return out
}

/** 표의 머리 셀 글자와 행(셀의 inline 토큰 인덱스) */
function readTable(tokens, start) {
	const heads = []
	const rows = []
	let row = null
	let end = start
	for (let i = start; i < tokens.length; i++) {
		const t = tokens[i]
		if (t.type === 'th_open' && !row) heads.push(inlineText(tokens[i + 1]).trim())
		if (t.type === 'tbody_open') row = []
		if (t.type === 'tr_open' && row) row = { tr: t, cells: [] }
		if (t.type === 'td_open' && row && row.cells) row.cells.push({ open: t, inline: tokens[i + 1], close: tokens[i + 2] })
		if (t.type === 'tr_close' && row && row.cells) rows.push(row)
		if (t.type === 'table_close') {
			end = i
			break
		}
	}
	return { heads, rows, end }
}

function rowHeader(cell) {
	cell.open.tag = 'th'
	cell.close.tag = 'th'
	cell.open.attrSet('scope', 'row')
}

/** 칸의 글자가 통째로 key와 같으면 배지로 감싼다 */
function badgeCell(cell, map, prefix) {
	const kids = cell.inline.children
	if (kids.length !== 1 || kids[0].type !== 'text') return
	const text = kids[0].content.trim()
	if (!(text in map)) return
	cell.inline.children = badge(kids[0].content, `${prefix}${map[text]}`)
}

/** 문단의 굵은 머리말(`**종합 판정**:` 등) */
function leadOf(inline) {
	const k = inline.children
	if (k.length < 3 || k[0].type !== 'strong_open' || k[1].type !== 'text' || k[2].type !== 'strong_close') return null
	return k[1].content.trim()
}

/** 수정 전·후 조각이 하나씩일 때 바뀐 줄 번호(LCS에 들지 않는 줄) */
function changedLines(a, b) {
	const x = a.replace(/\n$/, '').split('\n')
	const y = b.replace(/\n$/, '').split('\n')
	const key = (s) => s.trim()
	const n = x.length
	const m = y.length
	const lcs = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
	for (let i = n - 1; i >= 0; i--) {
		for (let j = m - 1; j >= 0; j--) {
			lcs[i][j] = key(x[i]) === key(y[j]) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
		}
	}
	const left = new Set()
	const right = new Set()
	let i = 0
	let j = 0
	while (i < n && j < m) {
		if (key(x[i]) === key(y[j])) {
			i++
			j++
		} else if (lcs[i + 1][j] >= lcs[i][j + 1]) left.add(i++)
		else right.add(j++)
	}
	while (i < n) left.add(i++)
	while (j < m) right.add(j++)
	return { left, right }
}

/**
 * 토큰을 꾸민다. 돌려주는 tokens는 새 배열이다.
 * toc 항목의 token.meta에 목차가 쓸 정보(sev·fid)를 남긴다.
 */
export function decorate(tokens, toc) {
	const warnings = []
	const wraps = [] // { start, end, open, close } — end는 닫는 태그가 들어갈 자리(그 토큰 앞)
	const wrap = (start, end, open, close) => wraps.push({ start, end, open, close })
	const line = (t) => (t && t.map ? `${t.map[0] + 1}행: ` : '')

	// 항목 ID → 제목 id (2·4절의 링크가 쓴다)
	const findingIds = new Map()
	for (const h of toc) {
		const m = h.level === 3 && FINDING_RE.exec(h.text)
		if (m) findingIds.set(m[1], h.id)
	}

	// 최상위 제목의 자리
	const heads = []
	tokens.forEach((t, i) => {
		if (t.type === 'heading_open' && t.level === 0) heads.push({ i, level: Number(t.tag.slice(1)), text: inlineText(tokens[i + 1]) })
	})
	const nextHead = (from, maxLevel) => {
		const h = heads.find((x) => x.i > from && x.level <= maxLevel)
		return h ? h.i : tokens.length
	}

	let sec = 0 // 지금 H2의 번호
	let sub = '' // 지금 H3의 글자
	let finding = null // 지금 3절 항목
	const findings = []

	for (let i = 0; i < tokens.length; i++) {
		const t = tokens[i]

		if (t.type === 'heading_open' && t.level === 0) {
			const inline = tokens[i + 1]
			const text = inlineText(inline)
			if (t.tag === 'h1') {
				t.attrJoin('class', 'report__title')
				const bq = tokens[i + 3]
				if (bq && bq.type === 'blockquote_open') decorateMeta(tokens, i + 3, bq, warnings, line)
			}
			if (t.tag === 'h2') {
				const m = /^(\d+)\./.exec(text)
				sec = m ? Number(m[1]) : 0
				sub = ''
				finding = null
				t.attrJoin('class', 'report__section')
			}
			if (t.tag === 'h3') {
				sub = text
				finding = null
				if (sec === 3) {
					const m = FINDING_RE.exec(text)
					if (m && decorateFindingTitle(inline, m)) {
						const sev = SEV[m[3]]
						t.attrJoin('class', 'finding__title')
						t.meta = { sev, sevText: m[3], fid: m[1] }
						finding = { index: wraps.length, id: t.attrGet('id'), sev, devices: [] }
						findings.push(finding)
						wrap(i, nextHead(i, 3), '', '</article>')
					} else {
						warnings.push(`${line(t)}3절 항목 제목을 알아보지 못했습니다(꾸밈 없이 둡니다): ${text}`)
					}
				}
				if (sec === 4) t.attrJoin('class', 'file__title')
			}
			if (t.tag === 'h4' && sec === 7 && sub.startsWith('7.3')) {
				t.attrJoin('class', 'fold__title')
				wrap(i, nextHead(i, 4), '<details class="fold fold--screen" open>', '</details>')
				wrap(i, i + 3, '<summary class="fold__summary">', '</summary>')
			}
			continue
		}

		// 굵은 머리말 문단
		if (t.type === 'paragraph_open' && t.level === 0) {
			const lead = leadOf(tokens[i + 1])
			if (lead && lead in LEADS && (sec === 1 || finding)) t.attrJoin('class', `lead lead--${LEADS[lead]}`)

			// 수정 전 → 조각들 → 수정 후 → 조각들
			if (finding && lead === '수정 전') {
				const fences = (from) => {
					let j = from
					while (tokens[j] && tokens[j].type === 'fence') j++
					return j
				}
				const beforeEnd = fences(i + 3)
				const afterPara = tokens[beforeEnd]
				const afterLead = afterPara && afterPara.type === 'paragraph_open' ? leadOf(tokens[beforeEnd + 1]) : null
				const afterEnd = afterLead === '수정 후' ? fences(beforeEnd + 3) : -1
				if (beforeEnd > i + 3 && afterEnd > beforeEnd + 3) {
					t.attrJoin('class', 'fix__label')
					afterPara.attrJoin('class', 'fix__label')
					wrap(i, afterEnd, '<div class="fix">', '</div>')
					wrap(i, beforeEnd, '<div class="fix__pane fix__pane--before">', '</div>')
					wrap(beforeEnd, afterEnd, '<div class="fix__pane fix__pane--after">', '</div>')
					if (beforeEnd - (i + 3) === 1 && afterEnd - (beforeEnd + 3) === 1) {
						const a = tokens[i + 3]
						const b = tokens[beforeEnd + 3]
						const { left, right } = changedLines(a.content, b.content)
						// 전부 바뀌었으면 표시가 뜻이 없다
						const total = (s) => s.replace(/\n$/, '').split('\n').length
						if (left.size < total(a.content) || right.size < total(b.content)) {
							a.meta = { marks: left }
							b.meta = { marks: right }
						}
					}
				}
			}
			continue
		}

		if (t.type === 'table_open' && t.level === 0) {
			const table = readTable(tokens, i)
			const h = table.heads
			const sig = h.join('|')

			if (sec === 1) decorateSummaryTable(tokens, i, t, table, sig)

			if (finding && sig === '항목|값') {
				t.attrJoin('class', 'finding__meta')
				for (const row of table.rows) {
					const [k, v] = row.cells
					if (!k || !v) continue
					rowHeader(k)
					if (inlineText(k.inline).trim() === '기기') finding.devices = devicesOf(inlineText(v.inline))
				}
			}

			if (sec === 5 && h.includes('ID')) {
				t.attrJoin('class', 'review')
				const sevCol = h.findIndex((x) => x.startsWith('심각도'))
				for (const row of table.rows) {
					if (sevCol >= 0 && row.cells[sevCol]) badgeCell(row.cells[sevCol], SEV, '')
					const id = row.cells[0] && inlineText(row.cells[0].inline).trim()
					if (/^A11Y-\d+$/.test(id)) row.tr.attrSet('id', id.toLowerCase())
					if (row.cells[0]) row.cells[0].open.attrJoin('class', 'cell-id')
				}
			}

			if (sec === 8) {
				t.attrJoin('class', h[0] === '화면(URL)' ? 'sr-matrix' : 'sr-checks')
				for (const row of table.rows) {
					row.cells.forEach((cell, c) => {
						if (c > 0) badgeCell(cell, STATUS, 'st-')
					})
					const id = row.cells[0] && inlineText(row.cells[0].inline).trim()
					if (/^SR-\d+$/.test(id)) {
						row.tr.attrSet('id', id.toLowerCase())
						row.cells[0].open.attrJoin('class', 'cell-id')
					}
				}
			}
			i = table.end
			continue
		}

		// 1절 경고 목록, 6절 통과 목록 — 접을 수 있게
		if (t.type === 'bullet_list_open' && t.level === 0) {
			const end = closeOf(tokens, i)
			const count = tokens.slice(i, end).filter((x) => x.type === 'list_item_open' && x.level === 1).length
			const prev = tokens[i - 3]
			const afterWarn = sec === 1 && prev && prev.type === 'paragraph_open' && leadOf(tokens[i - 2]) === '경고'
			if (afterWarn && count > 3) {
				t.attrJoin('class', 'warn-list')
				wrap(i, end + 1, `<details class="fold fold--list" open><summary class="fold__summary" data-gen>경고 ${count}건</summary>`, '</details>')
			}
			if (sec === 6 && count > 3) {
				t.attrJoin('class', 'pass-list')
				wrap(i, end + 1, `<details class="fold fold--list" open><summary class="fold__summary" data-gen>통과 항목 ${count}개</summary>`, '</details>')
			}
			if (sec === 4) decorateChecklist(tokens, i, end, findingIds)
			continue
		}

		if (t.type === 'ordered_list_open' && t.level === 0) {
			if (sec === 2) decoratePriority(tokens, i, closeOf(tokens, i), t, findingIds, warnings, line)
			if (sec === 7 && sub.startsWith('7.3')) t.attrJoin('class', 'reading')
		}

	}
	// article의 여는 태그는 여기서 완성한다(기기는 항목의 표를 읽은 뒤에야 안다)
	for (const f of findings) {
		const dev = f.devices.length ? ` data-devices="${f.devices.join(' ')}"` : ''
		wraps[f.index].open = `<article class="finding finding--${f.sev}" data-sev="${f.sev}"${dev} aria-labelledby="${escapeHtml(f.id)}">`
	}

	return { tokens: applyWraps(tokens, wraps), warnings }
}

/** 여는 토큰과 짝인 닫는 토큰의 자리 */
function closeOf(tokens, open) {
	const level = tokens[open].level
	const type = tokens[open].type.replace('_open', '_close')
	for (let i = open + 1; i < tokens.length; i++) {
		if (tokens[i].type === type && tokens[i].level === level) return i
	}
	return tokens.length - 1
}

/** H1 아래 메타 인용문을 라벨별 조각으로 */
function decorateMeta(tokens, at, bq, warnings, line) {
	const inline = tokens[at + 2]
	if (!inline || inline.type !== 'inline') return
	const kids = inline.children
	if (kids.length !== 1 || kids[0].type !== 'text' || !kids[0].content.startsWith('기준:')) return
	const src = kids[0].content
	const sep = ' · '
	const parts = src.split(new RegExp(`${sep}(?=(?:${META_LABELS}):)`))
	if (parts.join(sep) !== src || parts.some((p) => !new RegExp(`^(?:${META_LABELS}):`).test(p))) {
		warnings.push(`${line(bq)}머리 인용문의 라벨을 알아보지 못했습니다(꾸밈 없이 둡니다)`)
		return
	}
	const out = []
	parts.forEach((part, n) => {
		const cut = part.indexOf(':') + 1
		if (n > 0) out.push(htmlInline('<span class="meta__sep">'), textToken(sep), htmlInline('</span>'))
		out.push(
			htmlInline('<span class="meta__item"><span class="meta__label">'),
			textToken(part.slice(0, cut)),
			htmlInline('</span><span class="meta__value">'),
			textToken(part.slice(cut)),
			htmlInline('</span></span>'),
		)
	})
	inline.children = out
	bq.attrJoin('class', 'meta')
}

/** `### [A11Y-002] 제목 (심각)` — ID와 심각도를 span으로 감싼다 */
function decorateFindingTitle(inline, m) {
	const kids = inline.children
	const first = kids[0]
	const last = kids[kids.length - 1]
	const idText = `[${m[1]}]`
	const tail = ` (${m[3]})`
	if (!first || first.type !== 'text' || !first.content.startsWith(idText)) return false
	if (!last || last.type !== 'text' || !last.content.endsWith(tail)) return false
	const sevParts = [
		textToken(' '),
		htmlInline(`<span class="badge badge--${SEV[m[3]]} finding__sev"><span class="paren">`),
		textToken('('),
		htmlInline('</span>'),
		textToken(m[3]),
		htmlInline('<span class="paren">'),
		textToken(')'),
		htmlInline('</span></span>'),
	]
	const idParts = [htmlInline('<span class="finding__id">'), textToken(idText), htmlInline('</span>')]
	if (first === last) {
		const mid = first.content.slice(idText.length, first.content.length - tail.length)
		inline.children = [...idParts, htmlInline('<span class="finding__name">'), textToken(mid), htmlInline('</span>'), ...sevParts]
		return true
	}
	const head = [...idParts, textToken(first.content.slice(idText.length))]
	const end = [textToken(last.content.slice(0, last.content.length - tail.length)), ...sevParts]
	inline.children = [...head, ...kids.slice(1, -1), ...end]
	return true
}

/** 1절의 집계 표 */
function decorateSummaryTable(tokens, at, t, table, sig) {
	const h = table.heads
	const kind =
		sig === '심각도|건수'
			? 'severity'
			: sig === '원칙|건수'
				? 'principle'
				: h[0] === '기기'
					? 'device'
					: h[0] === '파일'
						? 'file'
						: h[0] === '원칙' && h.includes('통과')
							? 'coverage'
							: sig === '구분|건수|항목'
								? 'diff'
								: null
	if (!kind) return
	t.attrJoin('class', `sum sum--${kind}`)
	const colKind = h.map((name) => (name in SEV ? `sev-${SEV[name]}` : name in STATUS ? `st-${STATUS[name]}` : name === '미달' ? 'st-fail' : null))
	for (const row of table.rows) {
		const first = row.cells[0]
		if (!first) continue
		const name = inlineText(first.inline).trim()
		if (kind !== 'diff') rowHeader(first)
		if (kind === 'severity' && name in SEV) {
			row.tr.attrJoin('class', `sum__row sum__row--${SEV[name]}`)
			row.tr.attrSet('data-sev', SEV[name])
		}
		if (kind === 'diff') row.tr.attrJoin('class', 'sum__row')
		row.cells.forEach((cell, c) => {
			if (c === 0) return
			const value = inlineText(cell.inline).trim()
			if (colKind[c]) cell.open.attrJoin('class', `cell cell--${colKind[c]}`)
			if (value === '0') cell.open.attrJoin('class', 'is-zero')
		})
	}
	// 카드로 그리는 표는 display가 바뀌어도 표로 읽히게 역할을 적어 둔다
	if (kind === 'severity' || kind === 'principle') {
		for (let i = at; i <= table.end; i++) {
			const x = tokens[i]
			const role = { table_open: 'table', thead_open: 'rowgroup', tbody_open: 'rowgroup', tr_open: 'row', td_open: 'cell' }[x.type]
			if (role) x.attrSet('role', role)
			if (x.type === 'th_open') x.attrSet('role', x.attrGet('scope') === 'row' ? 'rowheader' : 'columnheader')
			if (x.type === 'td_open' && x.tag === 'th') x.attrSet('role', 'rowheader')
		}
	}
}

/** 2절 `1. [A11Y-002] 제목 (심각 · 작음) — 위치` */
function decoratePriority(tokens, start, end, list, findingIds, warnings, line) {
	const re = new RegExp(`^\\[(A11Y-\\d+)\\] (.+) \\((${SEV_NAMES}) · ([^)]+)\\) — (.+)$`)
	let ok = 0
	for (let i = start; i < end; i++) {
		if (tokens[i].type !== 'inline' || tokens[i].level !== 3) continue
		const inline = tokens[i]
		const kids = inline.children
		const m = kids.length === 1 && kids[0].type === 'text' ? re.exec(kids[0].content) : null
		if (!m) {
			warnings.push(`${line(inline)}2절 항목을 알아보지 못했습니다(꾸밈 없이 둡니다)`)
			continue
		}
		const [, id, title, sev, effort, loc] = m
		const href = findingIds.get(id)
		inline.children = [
			htmlInline(href ? `<a class="ref" href="#${escapeHtml(href)}">` : '<span class="ref">'),
			textToken(`[${id}]`),
			htmlInline(href ? '</a>' : '</span>'),
			textToken(' '),
			htmlInline('<span class="prio__name">'),
			textToken(title),
			htmlInline('</span>'),
			textToken(' '),
			htmlInline('<span class="prio__tags"><span class="paren">'),
			textToken('('),
			htmlInline('</span>'),
			...badge(sev, SEV[sev]),
			htmlInline('<span class="paren">'),
			textToken(' · '),
			htmlInline('</span><span class="prio__effort">'),
			textToken(effort),
			htmlInline('</span><span class="paren">'),
			textToken(')'),
			htmlInline('</span></span><span class="paren">'),
			textToken(' — '),
			htmlInline('</span><span class="loc">'),
			textToken(loc),
			htmlInline('</span>'),
		]
		ok++
	}
	if (ok) list.attrJoin('class', 'prio')
}

/** 4절 체크리스트 — 항목 ID를 3절로 잇는다 */
function decorateChecklist(tokens, start, end, findingIds) {
	for (let i = start; i < end; i++) {
		if (tokens[i].type !== 'inline') continue
		const kids = tokens[i].children
		const at = kids.findIndex((c) => c.type === 'text')
		if (at < 0) continue
		const m = /^(A11Y-\d+)(?=\s)/.exec(kids[at].content)
		const href = m && findingIds.get(m[1])
		if (!href) continue
		const rest = kids[at].content.slice(m[1].length)
		kids.splice(at, 1, htmlInline(`<a class="ref" href="#${escapeHtml(href)}">`), textToken(m[1]), htmlInline('</a>'), textToken(rest))
	}
}

/** 감싸는 태그를 끼운 새 토큰 배열 — 같은 자리에서는 닫는 태그(안쪽부터)가 먼저, 여는 태그(바깥부터)가 나중 */
function applyWraps(tokens, wraps) {
	const opens = new Map()
	const closes = new Map()
	for (const w of wraps) {
		if (!opens.has(w.start)) opens.set(w.start, [])
		if (!closes.has(w.end)) closes.set(w.end, [])
		opens.get(w.start).push(w)
		closes.get(w.end).push(w)
	}
	const size = (w) => w.end - w.start
	const out = []
	for (let i = 0; i <= tokens.length; i++) {
		for (const w of (closes.get(i) || []).sort((a, b) => size(a) - size(b))) out.push(htmlBlock(w.close))
		for (const w of (opens.get(i) || []).sort((a, b) => size(b) - size(a))) out.push(htmlBlock(w.open))
		if (i < tokens.length) out.push(tokens[i])
	}
	return out
}
