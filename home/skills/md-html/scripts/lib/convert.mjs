// md 글자 → HTML 문서 글자. 파일 입출력이 없어 테스트가 그대로 부른다.
import { buildDocument } from './document.mjs'
import { finishTables, parseDoc, render } from './parse.mjs'
import { decorate, detect } from './profile-a11y.mjs'
import { project } from './text.mjs'

/**
 * @param {string} source md 원문
 * @param {{ profile?: 'auto' | 'a11y' | 'doc' }} options
 */
export function convert(source, { profile = 'auto' } = {}) {
	const src = source.replace(/^﻿/, '').replace(/\r\n/g, '\n')
	let doc = parseDoc(src)
	const warnings = [...doc.warnings]
	let used = 'doc'

	const isReport = detect(doc.toc)
	if (profile === 'a11y' && !isReport) warnings.push('접근성 감사 리포트의 제목 구성이 아닙니다 — 일반 문서 스타일로 만듭니다')
	if (profile !== 'doc' && isReport) {
		const before = project(doc.tokens)
		const decorated = decorate(doc.tokens, doc.toc)
		if (project(decorated.tokens) === before) {
			doc.tokens = decorated.tokens
			warnings.push(...decorated.warnings)
			used = 'a11y'
		} else {
			// 꾸밈이 글자를 바꿨다 — 버리고 처음부터 일반 문서로 만든다
			warnings.push('리포트 꾸밈이 본문 글자를 바꿔 버렸습니다 — 꾸밈 없이 일반 문서 스타일로 만듭니다(md-html의 profile-a11y.mjs를 확인하세요)')
			doc = parseDoc(src)
		}
	}

	const tokens = finishTables(doc.tokens)
	const body = render(tokens, doc.env)
	const html = buildDocument({ body, toc: doc.toc, profile: used })
	return { html, body, profile: used, warnings, headings: doc.toc.length }
}
