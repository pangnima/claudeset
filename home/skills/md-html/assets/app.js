// md-html 문서의 화면 동작 — 없어도 내용은 다 보인다(접힌 것 없음, 목차 전체 표시).
;(function () {
	'use strict'

	// 긴 목록(통과 항목·낭독 순서·경고)은 화면에서 접어 둔다. 마크업은 펼친 상태라 스크립트가 꺼져 있거나 인쇄할 때는 다 나온다.
	var folds = [].slice.call(document.querySelectorAll('details.fold'))
	function setFolds(open) {
		folds.forEach(function (d) {
			d.open = open
		})
	}
	setFolds(false)
	window.addEventListener('beforeprint', function () {
		setFolds(true)
	})

	// 주소의 #id가 접힌 곳 안이면 펼친다
	function reveal() {
		var id = decodeURIComponent(location.hash.slice(1))
		var target = id && document.getElementById(id)
		if (!target) return
		for (var el = target; el; el = el.parentElement) {
			if (el.tagName === 'DETAILS') el.open = true
		}
		target.scrollIntoView()
	}
	window.addEventListener('hashchange', reveal)
	reveal()

	var toc = document.querySelector('[data-toc]')
	if (!toc) return

	// 좁은 화면: 목차를 버튼으로 여닫는다
	var list = toc.querySelector('.toc__list')
	var button = document.createElement('button')
	button.type = 'button'
	button.className = 'toc__toggle'
	button.setAttribute('aria-expanded', 'false')
	button.textContent = '목차 열기'
	toc.insertBefore(button, toc.firstChild)
	toc.setAttribute('data-collapsed', '')
	function toggle(open) {
		button.setAttribute('aria-expanded', String(open))
		button.textContent = open ? '목차 닫기' : '목차 열기'
		if (open) toc.removeAttribute('data-collapsed')
		else toc.setAttribute('data-collapsed', '')
	}
	button.addEventListener('click', function () {
		toggle(button.getAttribute('aria-expanded') !== 'true')
	})
	list.addEventListener('click', function (e) {
		if (e.target.closest('a')) toggle(false)
	})

	// 지금 읽는 절을 목차에 표시한다
	var links = [].slice.call(toc.querySelectorAll('a[href^="#"]'))
	var byId = {}
	links.forEach(function (a) {
		byId[decodeURIComponent(a.getAttribute('href').slice(1))] = a
	})
	var headings = Object.keys(byId)
		.map(function (id) {
			return document.getElementById(id)
		})
		.filter(Boolean)
	var current = null
	function mark() {
		var line = window.innerHeight * 0.25
		var found = headings[0]
		for (var i = 0; i < headings.length; i++) {
			// 접힌 곳 안의 제목은 크기가 없다 — 건너뛴다
			if (!headings[i].getClientRects().length) continue
			if (headings[i].getBoundingClientRect().top <= line) found = headings[i]
			else break
		}
		if (found === current) return
		if (current) byId[current.id].removeAttribute('aria-current')
		current = found
		if (current) {
			byId[current.id].setAttribute('aria-current', 'location')
			if (toc.scrollHeight > toc.clientHeight) byId[current.id].scrollIntoView({ block: 'nearest' })
		}
	}
	var queued = false
	window.addEventListener(
		'scroll',
		function () {
			if (queued) return
			queued = true
			requestAnimationFrame(function () {
				queued = false
				mark()
			})
		},
		{ passive: true },
	)
	mark()
})()
