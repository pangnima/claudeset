// markdown-it 설정과, 프로필과 무관하게 모든 문서에 하는 토큰 변환.
// 원칙: 토큰의 순서와 글자는 그대로 두고 감싸는 토큰·속성만 더한다(text.mjs의 투영이 변환 전후에 같아야 한다).
import MarkdownIt from '../../vendor/markdown-it/markdown-it.esm.min.mjs'

// html: false — md 안의 HTML은 글자로 내보낸다(전달물에 임의 마크업·스크립트가 들어가지 않게).
// linkify·typographer를 끄는 이유: 꾸밈 없는 URL과 `[...locale]`의 `...`가 바뀌지 않게.
export const md = new MarkdownIt({ html: false, linkify: false, typographer: false, breaks: false })

export const escapeHtml = md.utils.escapeHtml

let TokenClass = null

/** 새 토큰을 만든다(생성자는 처음 파싱한 토큰에서 얻는다) */
function token(type, tag, nesting) {
	return new TokenClass(type, tag, nesting)
}

/** 블록 자리에 끼우는 HTML 조각 */
export function htmlBlock(html) {
	const t = token('html_block', '', 0)
	t.content = `${html}\n`
	t.block = true
	return t
}

/** 인라인 자리에 끼우는 HTML 조각 */
export function htmlInline(html) {
	const t = token('html_inline', '', 0)
	t.content = html
	return t
}

export function textToken(content) {
	const t = token('text', '', 0)
	t.content = content
	return t
}

/** 인라인 토큰의 글자만(코드 포함) */
export function inlineText(inline) {
	if (!inline || !inline.children) return ''
	return inline.children
		.map((c) => (c.type === 'text' || c.type === 'code_inline' ? c.content : c.type === 'softbreak' || c.type === 'hardbreak' ? ' ' : ''))
		.join('')
}

/** `<br>` 글자를 줄바꿈 토큰으로 — text 토큰만 본다(백틱 안은 code_inline이라 그대로 남는다) */
function splitBreaks(tokens) {
	const re = /<br\s*\/?>/gi
	for (const t of tokens) {
		if (t.type !== 'inline') continue
		const out = []
		for (const c of t.children) {
			if (c.type !== 'text' || !re.test(c.content)) {
				out.push(c)
				continue
			}
			re.lastIndex = 0
			const parts = c.content.split(re)
			parts.forEach((part, i) => {
				if (i > 0) out.push(token('hardbreak', 'br', 0))
				if (part) out.push(textToken(part))
			})
		}
		t.children = out
	}
}

/** `- [ ]`·`- [x]` 항목을 비활성 체크박스로 */
function taskLists(tokens) {
	const lists = []
	for (let i = 0; i < tokens.length; i++) {
		const t = tokens[i]
		if (t.type === 'bullet_list_open' || t.type === 'ordered_list_open') lists.push(t)
		else if (t.type === 'bullet_list_close' || t.type === 'ordered_list_close') lists.pop()
		if (t.type !== 'list_item_open') continue
		const inline = tokens[i + 2]
		if (!inline || tokens[i + 1].type !== 'paragraph_open' || inline.type !== 'inline') continue
		const first = inline.children[0]
		if (!first || first.type !== 'text') continue
		const m = /^\[([ xX])\] /.exec(first.content)
		if (!m) continue
		first.content = first.content.slice(m[0].length)
		const checked = m[1] === ' ' ? '' : ' checked'
		inline.children.unshift(htmlInline(`<label class="task__label"><input class="task__box" type="checkbox" disabled${checked}> `))
		inline.children.push(htmlInline('</label>'))
		t.attrJoin('class', 'task')
		const list = lists[lists.length - 1]
		if (list && !/\btask-list\b/.test(list.attrGet('class') || '')) list.attrJoin('class', 'task-list')
	}
}

/** 이미지는 외부 요청이 되므로 그리지 않고 글자로 남긴다 */
function images(tokens, warnings) {
	for (const t of tokens) {
		if (t.type !== 'inline') continue
		t.children = t.children.map((c) => {
			if (c.type !== 'image') return c
			warnings.push(`${lineOf(t)}이미지는 넣지 않습니다(파일 하나로 전달) — 대체 글자와 주소만 남깁니다: ${c.attrGet('src')}`)
			return textToken(`[그림: ${c.content}] ${c.attrGet('src')}`)
		})
	}
}

/** 굵게 표시가 글자로 남은 곳(예: 클래스명의 __가 **로 바뀐 줄) */
function strayMarkers(tokens, warnings) {
	for (const t of tokens) {
		if (t.type !== 'inline') continue
		if (t.children.some((c) => c.type === 'text' && c.content.includes('**'))) {
			warnings.push(`${lineOf(t)}굵게 표시(**)가 글자로 남았습니다 — 원문을 확인하세요`)
		}
		// 단어 안에서 열리고 닫힌 굵게: `.a**b·.c**d`처럼 클래스명이 훼손된 흔적
		t.children.forEach((c, i) => {
			if (c.type !== 'strong_open') return
			const before = t.children[i - 1]
			if (before && before.type === 'text' && /[\w.-]$/.test(before.content)) {
				warnings.push(`${lineOf(t)}단어 중간에서 굵게가 시작됩니다 — 원문의 __가 **로 바뀐 것일 수 있습니다`)
			}
		})
	}
}

function lineOf(t) {
	return t.map ? `${t.map[0] + 1}행: ` : ''
}

/** GitHub와 비슷한 제목 id(한글 유지) */
function slug(text) {
	const s = text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s-]/gu, '')
		.replace(/\s+/g, '-')
	return s || 'section'
}

/** 제목에 id를 달고 목차 항목을 돌려준다 */
function headingIds(tokens) {
	const used = new Map()
	const toc = []
	for (let i = 0; i < tokens.length; i++) {
		const t = tokens[i]
		if (t.type !== 'heading_open') continue
		const text = inlineText(tokens[i + 1])
		const base = slug(text)
		const n = (used.get(base) || 0) + 1
		used.set(base, n)
		const id = n === 1 ? base : `${base}-${n}`
		t.attrSet('id', id)
		toc.push({ level: Number(t.tag.slice(1)), id, text, token: t })
	}
	return toc
}

/**
 * 표를 가로 스크롤 상자로 감싸고 머리 셀에 scope를 단다 — 프로필 꾸밈 뒤에 부른다.
 * 숫자만 든 칸은 오른쪽 정렬용 class를 받는다.
 */
export function finishTables(tokens) {
	const out = []
	let inHead = false
	for (let i = 0; i < tokens.length; i++) {
		const t = tokens[i]
		if (t.type === 'table_open') {
			const heads = []
			for (let j = i + 1; tokens[j].type !== 'thead_close'; j++) {
				if (tokens[j].type === 'th_open') heads.push(inlineText(tokens[j + 1]))
			}
			const label = `표: ${heads.join(', ')}`
			out.push(htmlBlock(`<div class="table-wrap" role="group" aria-label="${escapeHtml(label)}" tabindex="0">`))
			out.push(t)
			continue
		}
		if (t.type === 'table_close') {
			out.push(t)
			out.push(htmlBlock('</div>'))
			continue
		}
		if (t.type === 'thead_open') inHead = true
		if (t.type === 'thead_close') inHead = false
		if (t.type === 'th_open' && inHead && !t.attrGet('scope')) t.attrSet('scope', 'col')
		// 정렬(|--:|)은 인라인 style이 아니라 class로 — CSP가 style 속성을 막는다
		if (t.type === 'th_open' || t.type === 'td_open') {
			const at = t.attrIndex('style')
			if (at >= 0) {
				const align = /text-align:(left|center|right)/.exec(t.attrs[at][1])
				t.attrs.splice(at, 1)
				if (align) t.attrJoin('class', 'align-' + align[1])
			}
		}
		if (t.type === 'td_open' && /^[\d,.]+$/.test(inlineText(tokens[i + 1]).trim())) t.attrJoin('class', 'num')
		out.push(t)
	}
	return out
}

// 코드 블록 — 언어 이름은 장식(글자 투영에 들지 않는다). meta.marks가 있으면 그 줄에 표시를 단다.
md.renderer.rules.fence = (tokens, idx) => {
	const t = tokens[idx]
	const lang = t.info.trim().split(/\s+/)[0]
	const marks = t.meta && t.meta.marks
	const lines = t.content.replace(/\n$/, '').split('\n')
	const body = marks
		? lines.map((line, n) => `<span class="code__line${marks.has(n) ? ' code__line--changed' : ''}">${escapeHtml(line)}</span>`).join('\n')
		: escapeHtml(lines.join('\n'))
	const cap = lang ? `<figcaption class="code__lang" data-gen>${escapeHtml(lang)}</figcaption>` : ''
	return `<figure class="code">${cap}<pre class="code__pre" tabindex="0"><code>${body}\n</code></pre></figure>\n`
}

/** md 글자를 토큰으로 — 일반 변환까지 마친 상태 */
export function parseDoc(src) {
	const env = {}
	const tokens = md.parse(src, env)
	if (tokens.length) TokenClass = tokens[0].constructor
	const warnings = []
	// markdown-it은 강조 앞뒤에 빈 text 토큰을 남긴다 — 자식의 첫 토큰을 보는 규칙들이 헛돌지 않게 지운다
	let last = 0
	for (const t of tokens) {
		// 표 칸의 inline에는 줄 번호가 없다 — 경고에 쓸 수 있게 가장 가까운 앞 블록의 것을 물려준다
		if (t.map) last = t.map[0]
		else if (t.type === 'inline') t.map = [last, last + 1]
		if (t.type === 'inline') t.children = t.children.filter((c) => c.type !== 'text' || c.content !== '')
	}
	splitBreaks(tokens)
	taskLists(tokens)
	images(tokens, warnings)
	strayMarkers(tokens, warnings)
	const toc = headingIds(tokens)
	return { tokens, env, toc, warnings }
}

export function render(tokens, env) {
	return md.renderer.render(tokens, md.options, env)
}
