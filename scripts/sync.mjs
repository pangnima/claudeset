#!/usr/bin/env node
// Claude Code 전역 설정 동기화 — 이 저장소의 home/ 과 ~/.claude 사이를 복사한다.
//
//   node scripts/sync.mjs export        ~/.claude → home/ (이 PC에서 고친 것을 저장소로)
//   node scripts/sync.mjs install       home/ → ~/.claude (다른 PC에 깔기, 덮어쓸 파일은 백업)
//   node scripts/sync.mjs mcp-export    ~/.claude.json 의 MCP 서버 → mcp-servers.json (비밀값은 <SET-ME>)
//   node scripts/sync.mjs mcp-install   mcp-servers.local.json(없으면 mcp-servers.json) → ~/.claude.json
//
// 옵션: --dry-run(바꾸지 않고 보여 주기), --force(mcp-install에서 이미 있는 서버도 덮어쓰기)

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 관리 대상 — ~/.claude 안의 상대 경로. 새로 만든 커맨드·스킬 폴더가 생기면 여기에 더한다.
const MANAGED = [
	'CLAUDE.md',
	'settings.json',
	'commands',
	'agents',
	'skills/md-html',
	'a11y',
]
// 복사하지 않는 이름(어느 깊이든)
const SKIP = new Set(['node_modules', '.DS_Store', 'Thumbs.db'])
const SECRET = '<SET-ME>'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const homeDir = path.join(repo, 'home')
const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')
const claudeJson = path.join(os.homedir(), '.claude.json')

const [cmd, ...rest] = process.argv.slice(2)
const dryRun = rest.includes('--dry-run')
const force = rest.includes('--force')
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)

const log = (...a) => console.log(dryRun ? '[dry-run]' : '', ...a)

function listFiles(root) {
	if (!fs.existsSync(root)) return []
	if (fs.statSync(root).isFile()) return ['']
	const out = []
	for (const ent of fs.readdirSync(root, { withFileTypes: true })) {
		if (SKIP.has(ent.name)) continue
		const sub = path.join(root, ent.name)
		if (ent.isDirectory()) for (const f of listFiles(sub)) out.push(path.join(ent.name, f))
		else out.push(ent.name)
	}
	return out
}

function sameFile(a, b) {
	if (!fs.existsSync(a) || !fs.existsSync(b)) return false
	return fs.readFileSync(a).equals(fs.readFileSync(b))
}

function copyFile(src, dst) {
	if (dryRun) return
	fs.mkdirSync(path.dirname(dst), { recursive: true })
	fs.copyFileSync(src, dst)
}

function exportFiles() {
	let changed = 0
	for (const rel of MANAGED) {
		const src = path.join(claudeDir, rel)
		const dst = path.join(homeDir, rel)
		if (!fs.existsSync(src)) {
			console.warn(`건너뜀(없음): ~/.claude/${rel}`)
			continue
		}
		const srcFiles = new Set(listFiles(src))
		// 저장소에만 남은 파일은 지운다(~/.claude에서 지운 것)
		for (const f of listFiles(dst)) {
			if (!srcFiles.has(f)) {
				log('삭제', path.join('home', rel, f))
				if (!dryRun) fs.rmSync(path.join(dst, f))
				changed++
			}
		}
		for (const f of srcFiles) {
			const s = path.join(src, f)
			const d = path.join(dst, f)
			if (sameFile(s, d)) continue
			log('복사', path.join('home', rel, f))
			copyFile(s, d)
			changed++
		}
	}
	console.log(changed ? `${changed}개 바뀜 — git diff로 확인 후 커밋하세요.` : '바뀐 것 없음')
}

function installFiles() {
	const backupDir = path.join(claudeDir, 'backups', `claude-config-${stamp}`)
	let changed = 0
	let backedUp = 0
	for (const rel of MANAGED) {
		const src = path.join(homeDir, rel)
		if (!fs.existsSync(src)) continue
		for (const f of listFiles(src)) {
			const s = path.join(src, f)
			const d = path.join(claudeDir, rel, f)
			if (sameFile(s, d)) continue
			if (fs.existsSync(d)) {
				log('백업', path.join(rel, f))
				copyFile(d, path.join(backupDir, rel, f))
				backedUp++
			}
			log('설치', path.join(rel, f))
			copyFile(s, d)
			changed++
		}
	}
	console.log(changed ? `${changed}개 설치` : '바뀐 것 없음')
	if (backedUp) console.log(`덮어쓴 파일 ${backedUp}개는 ${backupDir} 에 백업했습니다.`)
	console.log('~/.claude 에만 있던 파일은 지우지 않습니다.')
}

// 값에 비밀이 들어갈 만한 자리를 <SET-ME>로 바꾼다
function redactServer(server) {
	const s = structuredClone(server)
	for (const key of ['env', 'headers']) {
		if (s[key]) for (const k of Object.keys(s[key])) s[key][k] = SECRET
	}
	if (Array.isArray(s.args)) {
		s.args = s.args.map((a, i) => {
			const prev = String(s.args[i - 1] ?? '')
			if (/^--?[\w-]*(token|key|secret|password)[\w-]*$/i.test(prev)) return SECRET
			if (/^(sbp_|sk-|ghp_|github_pat_|figd_)/.test(a)) return SECRET
			return String(a).replace(/((?:token|key|secret|password)[\w-]*=)[^&\s]+/gi, `$1${SECRET}`)
		})
	}
	if (typeof s.url === 'string') {
		s.url = s.url.replace(/((?:token|key|secret|password)[\w-]*=)[^&]+/gi, `$1${SECRET}`)
	}
	return s
}

function mcpExport() {
	const j = JSON.parse(fs.readFileSync(claudeJson, 'utf8'))
	const servers = j.mcpServers || {}
	const out = {}
	for (const [name, server] of Object.entries(servers)) out[name] = redactServer(server)
	const file = path.join(repo, 'mcp-servers.json')
	if (!dryRun) fs.writeFileSync(file, JSON.stringify(out, null, '\t') + '\n')
	log(`MCP 서버 ${Object.keys(out).length}개 → mcp-servers.json (비밀값은 ${SECRET})`)
}

function mcpInstall() {
	const local = path.join(repo, 'mcp-servers.local.json')
	const shared = path.join(repo, 'mcp-servers.json')
	const file = fs.existsSync(local) ? local : shared
	const servers = JSON.parse(fs.readFileSync(file, 'utf8'))
	const j = fs.existsSync(claudeJson) ? JSON.parse(fs.readFileSync(claudeJson, 'utf8')) : {}
	j.mcpServers ||= {}
	let added = 0
	for (const [name, server] of Object.entries(servers)) {
		if (JSON.stringify(server).includes(SECRET)) {
			console.warn(`건너뜀: ${name} — ${SECRET} 자리를 채운 mcp-servers.local.json 이 필요합니다.`)
			continue
		}
		if (j.mcpServers[name] && !force) {
			console.log(`이미 있음: ${name} (덮어쓰려면 --force)`)
			continue
		}
		log('등록', name)
		j.mcpServers[name] = server
		added++
	}
	if (added && !dryRun) {
		if (fs.existsSync(claudeJson)) fs.copyFileSync(claudeJson, `${claudeJson}.bak-${stamp}`)
		fs.writeFileSync(claudeJson, JSON.stringify(j, null, 2))
		console.log(`~/.claude.json 백업: ${claudeJson}.bak-${stamp}`)
	}
	console.log(`${added}개 등록 (${path.basename(file)} 기준)`)
}

const commands = {
	export: exportFiles,
	install: installFiles,
	'mcp-export': mcpExport,
	'mcp-install': mcpInstall,
}
if (!commands[cmd]) {
	console.log('사용법: node scripts/sync.mjs <export|install|mcp-export|mcp-install> [--dry-run] [--force]')
	process.exit(cmd ? 1 : 0)
}
commands[cmd]()
