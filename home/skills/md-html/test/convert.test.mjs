// 변환의 불변식 — 모양(CSS)은 보지 않는다. 구조와 글자만 본다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { convert } from '../scripts/lib/convert.mjs'
import { htmlText } from '../scripts/lib/text.mjs'

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
const count = (s, re) => (s.match(re) || []).length
const REPORTS = ['report-2026-12.md', 'report-2026-10.md', 'synthetic-report.md']

test('같은 입력은 같은 출력을 낸다', () => {
	for (const name of [...REPORTS, 'doc.md']) {
		const src = fixture(name)
		assert.equal(convert(src).html, convert(src).html, name)
	}
})

test('CRLF·BOM이 있어도 출력이 같다', () => {
	const src = fixture('doc.md')
	assert.equal(convert('﻿' + src.replace(/\n/g, '\r\n')).html, convert(src).html)
})

test('출력은 자립형이다 — 외부 자원과 생성 정보가 없다', () => {
	for (const name of [...REPORTS, 'doc.md']) {
		const { html } = convert(fixture(name))
		assert.equal(count(html, /<link\b|<script[^>]+src=|@import|url\(|<img\b|<iframe\b|srcset=/g), 0, name)
		assert.equal(count(html, /\sstyle="/g), 0, `${name}: 인라인 style 속성`)
		assert.doesNotMatch(html, /name="generator"/, name)
		assert.match(html, /Content-Security-Policy/, name)
		assert.doesNotMatch(html, /\r/, name)
	}
})

test('일반 문서 — 줄바꿈·기호·표·작업 목록·제목 id', () => {
	const { html, body, profile, warnings } = convert(fixture('doc.md'))
	assert.equal(profile, 'doc')
	// 표 칸의 <br>만 줄바꿈이 되고, 백틱 안의 것은 글자로 남는다
	assert.match(body, /첫 줄<br>\s*둘째 줄/)
	assert.match(body, /<code>코드 &lt;br&gt; 그대로<\/code>/)
	assert.match(body, /a &lt; b/)
	assert.match(body, /첫 문단 &amp; 기호/)
	assert.match(body, /나 \| 다/)
	assert.match(body, /<code>a \| b<\/code>/)
	assert.equal(count(body, /type="checkbox"/g), 2)
	assert.equal(count(body, /type="checkbox"[^>]*\schecked/g), 1)
	assert.equal(count(body, /<th[^>]*\sscope="col"/g), 3)
	assert.match(body, /<th[^>]*class="align-right"/)
	assert.match(body, /role="group"[^>]*tabindex="0"|tabindex="0"[^>]*role="group"/)
	// 같은 제목 둘은 id가 달라야 한다
	const ids = [...html.matchAll(/<h[1-6][^>]*\sid="([^"]+)"/g)].map((m) => m[1])
	assert.equal(new Set(ids).size, ids.length)
	// 그림은 싣지 않고 글자와 경고로 남긴다
	assert.ok(warnings.some((w) => /그림|이미지/.test(w)), warnings.join(' / '))
	assert.match(htmlText(body), /그림/)
})

test('리포트 — 꾸며도 글자는 그대로다', () => {
	for (const name of REPORTS) {
		const src = fixture(name)
		const plain = convert(src, { profile: 'doc' })
		const report = convert(src)
		assert.equal(report.profile, 'a11y', name)
		// 감싸는 태그 자리에 생기는 공백은 차이로 치지 않는다
		const squash = (s) => s.replace(/\s+/g, '')
		assert.equal(squash(htmlText(report.body)), squash(htmlText(plain.body)), name)
	}
})

test('리포트 — 항목·비교 패널·확인 항목 개수가 원문과 맞는다', () => {
	for (const name of REPORTS) {
		const src = fixture(name)
		const { body } = convert(src)
		const findings = count(src, /^### \[A11Y-\d+\]/gm)
		assert.ok(findings > 0, name)
		assert.equal(count(body, /<article class="finding/g), findings, `${name}: 항목 카드`)
		assert.equal(count(body, /<div class="fix"/g), count(src, /^\*\*수정 전\*\*/gm), `${name}: 수정 전·후`)
		for (const id of new Set(src.match(/\b(?:A11Y|SR)-\d+\b/g))) assert.ok(body.includes(id), `${name}: ${id}`)
		assert.equal(count(body, /<article/g), count(body, /<\/article>/g), name)
		assert.equal(count(body, /<details/g), count(body, /<\/details>/g), name)
		assert.equal(count(body, /<div/g), count(body, /<\/div>/g), name)
	}
})

test('리포트 — 경고는 훼손된 줄만 가리킨다', () => {
	assert.deepEqual(convert(fixture('report-2026-12.md')).warnings, [])
	assert.deepEqual(convert(fixture('synthetic-report.md')).warnings, [])
	// 10월 리포트는 prettier가 `__`를 `**`로 바꾼 두 줄이 있다
	const october = convert(fixture('report-2026-10.md')).warnings
	assert.equal(october.length, 2, october.join(' / '))
	assert.match(october[0], /180행/)
	assert.match(october[1], /214행/)
})

test('리포트가 아니면 꾸미지 않는다', () => {
	assert.equal(convert('# 웹 접근성 점검 리포트\n\n## 1. 요약 대시보드\n\n본문').profile, 'doc')
	assert.equal(convert(fixture('doc.md'), { profile: 'a11y' }).profile, 'doc')
})
