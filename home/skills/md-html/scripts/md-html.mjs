#!/usr/bin/env node
// 마크다운 → CSS·JS가 인라인된 HTML 한 파일.
// 사용: node md-html.mjs [파일.md] [--out=경로] [--profile=auto|a11y|doc] [--strict] [--force]
//   파일을 생략하면 현재 폴더의 docs/a11y/*-a11y-report*.md 중 이름순 마지막을 고른다.
//   --out      출력 경로(기본: 입력과 같은 폴더, 같은 이름 .html)
//   --profile  auto(기본 — 접근성 감사 리포트면 전용 꾸밈) | a11y | doc(문서 스타일만)
//   --strict   경고가 하나라도 있으면 종료 코드 2
//   --force    이 도구가 만들지 않은 .html도 덮어쓴다
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { convert } from './lib/convert.mjs'
import { MARK } from './lib/document.mjs'

const args = process.argv.slice(2)
const flags = Object.fromEntries(
	args
		.filter((a) => a.startsWith('--'))
		.map((a) => {
			const [k, ...v] = a.slice(2).split('=')
			return [k, v.length ? v.join('=') : true]
		}),
)
const files = args.filter((a) => !a.startsWith('--'))

function fail(message) {
	console.error(`md-html: ${message}`)
	process.exit(1)
}

function latestReport() {
	const dir = resolve('docs/a11y')
	if (!existsSync(dir)) return null
	const found = readdirSync(dir)
		.filter((f) => /-a11y-report.*\.md$/.test(f))
		.sort()
	return found.length ? join(dir, found[found.length - 1]) : null
}

if (files.length > 1) fail('파일은 하나만 받습니다.')
const profile = flags.profile === undefined ? 'auto' : flags.profile
if (!['auto', 'a11y', 'doc'].includes(profile)) fail('--profile은 auto, a11y, doc 중 하나입니다.')

const input = files[0] ? resolve(files[0]) : latestReport()
if (!input) fail('변환할 파일을 적어 주세요(현재 폴더에 docs/a11y/*-a11y-report*.md가 없습니다).')
if (!existsSync(input)) fail(`파일이 없습니다: ${input}`)
if (extname(input).toLowerCase() !== '.md') fail('마크다운(.md) 파일만 받습니다.')

const output = typeof flags.out === 'string' ? resolve(flags.out) : join(dirname(input), `${basename(input, extname(input))}.html`)
if (existsSync(output) && !flags.force && !readFileSync(output, 'utf8').slice(0, 400).includes(MARK)) {
	fail(`이미 있는 파일이고 md-html이 만든 것이 아닙니다: ${output}\n덮어쓰려면 --force를 붙이세요.`)
}

const result = convert(readFileSync(input, 'utf8'), { profile })
writeFileSync(output, result.html, 'utf8')

console.log(`만든 파일: ${output}`)
console.log(`스타일: ${result.profile === 'a11y' ? '접근성 리포트' : '일반 문서'} · 제목 ${result.headings}개 · ${Math.round(Buffer.byteLength(result.html) / 1024)}KB`)
if (result.warnings.length) {
	console.log(`경고 ${result.warnings.length}건:`)
	for (const w of result.warnings) console.log(`  - ${w}`)
	if (flags.strict) process.exit(2)
}
