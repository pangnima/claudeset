#!/usr/bin/env node
// 접근성 감사용 정적 서버 — Node 내장 모듈만 쓴다.
//   node serve.mjs --root <폴더> [--port 4310]
// - 127.0.0.1에만 연다(같은 네트워크의 다른 PC에서 못 본다). Host 헤더도 loopback만 받는다.
// - Content-Type에 charset을 붙이지 않는다 — EUC-KR 페이지가 자기 <meta charset>대로 해석되게.
// - /__a11y__/ping        이 서버가 맞는지, 어느 폴더를 내보내는지 확인하는 주소
// - /__a11y__/axe-core/*  같은 폴더의 vendor/axe-core (로컬 axe-core)
// - 포트가 쓰이고 있으면 +9까지 올려 가며 연다. 열린 주소는 첫 줄에 찍는다.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const opt = (name, def) => {
	const i = args.indexOf(`--${name}`)
	return i >= 0 && args[i + 1] ? args[i + 1] : def
}
const ROOT = path.resolve(opt('root', process.cwd()))
const PORT_FROM = Number(opt('port', 4310))
const PORT_TO = PORT_FROM + 9
const VENDOR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'vendor')
const PREFIX = '/__a11y__/'

const MIME = {
	'.html': 'text/html',
	'.htm': 'text/html',
	'.css': 'text/css',
	'.js': 'text/javascript',
	'.mjs': 'text/javascript',
	'.json': 'application/json',
	'.map': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.gif': 'image/gif',
	'.webp': 'image/webp',
	'.avif': 'image/avif',
	'.ico': 'image/x-icon',
	'.bmp': 'image/bmp',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
	'.otf': 'font/otf',
	'.eot': 'application/vnd.ms-fontobject',
	'.txt': 'text/plain',
	'.xml': 'application/xml',
	'.pdf': 'application/pdf',
	'.mp4': 'video/mp4',
	'.webm': 'video/webm',
	'.mp3': 'audio/mpeg',
	'.wav': 'audio/wav',
}

if (!fs.existsSync(ROOT) || !fs.statSync(ROOT).isDirectory()) {
	console.error(`a11y-serve: 폴더가 아닙니다 — ${ROOT}`)
	process.exit(1)
}

/** base 아래의 경로만 돌려준다. 벗어나면 null */
function under(base, rel) {
	if (rel.includes('\0') || rel.includes('\\') || rel.includes(':')) return null
	const file = path.resolve(base, `.${path.sep}${rel}`)
	const back = path.relative(base, file)
	if (back.startsWith('..') || path.isAbsolute(back)) return null
	return file
}

function send(res, status, body, type = 'text/plain') {
	res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' })
	res.end(body)
}

let port = PORT_FROM

const server = http.createServer((req, res) => {
	const host = String(req.headers.host || '').replace(/:\d+$/, '')
	if (host !== '127.0.0.1' && host !== 'localhost') return send(res, 403, 'forbidden host')
	if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed')

	let pathname
	try {
		pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
	} catch {
		return send(res, 400, 'bad request')
	}

	if (pathname === `${PREFIX}ping`) {
		return send(res, 200, JSON.stringify({ name: 'a11y-serve', root: ROOT, port, pid: process.pid }), 'application/json')
	}

	const file = pathname.startsWith(PREFIX) ? under(VENDOR, pathname.slice(PREFIX.length)) : under(ROOT, pathname.replace(/^\/+/, ''))
	if (!file) return send(res, 403, 'forbidden')

	fs.stat(file, (err, st) => {
		let target = file
		if (!err && st.isDirectory()) {
			target = path.join(file, 'index.html')
			if (!fs.existsSync(target)) return send(res, 404, 'not found')
		} else if (err) {
			return send(res, 404, 'not found')
		}
		const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream'
		res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' })
		if (req.method === 'HEAD') return res.end()
		fs.createReadStream(target)
			.on('error', () => res.destroy())
			.pipe(res)
	})
})

server.on('error', (e) => {
	if (e.code === 'EADDRINUSE' && port < PORT_TO) {
		port += 1
		server.listen(port, '127.0.0.1')
		return
	}
	console.error(`a11y-serve: ${e.message}`)
	process.exit(1)
})

server.on('listening', () => {
	console.log(`a11y-serve http://127.0.0.1:${port} root=${ROOT} pid=${process.pid}`)
})

server.listen(port, '127.0.0.1')
