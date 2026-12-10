// 본문 HTML을 한 파일짜리 문서로 감싼다 — CSS·JS를 인라인하고 CSP로 외부 요청을 막는다.
// 출력에는 생성 시각·경로를 넣지 않는다(같은 md → 같은 바이트).
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { escapeHtml } from './parse.mjs'

const asset = (name) => readFileSync(new URL(`../../assets/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n').trim()
const hash = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`

/** 이 도구가 만든 파일인지 알아보는 표식(덮어쓰기 보호가 본다) */
export const MARK = 'data-md-html'

function tocHtml(toc, profile) {
	const items = toc.filter((h) => h.level === 2 || h.level === 3)
	if (items.length < 2) return ''
	const li = items
		.map((h) => {
			const meta = h.token.meta || {}
			const sev = meta.sev ? ` toc__link--${meta.sev}` : ''
			const tag = meta.sev ? `<span class="toc__sev toc__sev--${meta.sev}">${escapeHtml(meta.sevText)}</span>` : ''
			// 항목 제목 끝의 "(심각)"은 배지로 따로 보이므로 목차 글자에서는 뺀다
			const text = meta.sev ? h.text.replace(/ \([^()]+\)$/, '') : h.text
			return `<li class="toc__item toc__item--${h.level}"><a class="toc__link${sev}" href="#${escapeHtml(h.id)}"><span class="toc__text">${escapeHtml(text)}</span>${tag}</a></li>`
		})
		.join('\n')
	const label = profile === 'a11y' ? '리포트 목차' : '목차'
	return `<nav class="toc" aria-label="${label}" data-toc>
<p class="toc__title">${label}</p>
<ol class="toc__list">
${li}
</ol>
</nav>`
}

export function buildDocument({ body, toc, profile }) {
	const css = [asset('base.css'), profile === 'a11y' ? asset('a11y.css') : ''].filter(Boolean).join('\n')
	const js = asset('app.js')
	const h1 = toc.find((h) => h.level === 1)
	const title = h1 ? h1.text : '문서'
	const nav = tocHtml(toc, profile)
	const csp = `default-src 'none'; style-src ${hash(css)}; script-src ${hash(js)}; base-uri 'none'; form-action 'none'`
	return `<!doctype html>
<html lang="ko" ${MARK}="${profile}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>${escapeHtml(title)}</title>
<style>${css}</style>
</head>
<body class="page page--${profile}${nav ? '' : ' page--no-toc'}">
<a class="skip" href="#content">본문 바로가기</a>
<div class="layout">
${nav}
<main class="content" id="content" tabindex="-1">
${body.trim()}
</main>
</div>
<script>${js}</script>
</body>
</html>
`
}
