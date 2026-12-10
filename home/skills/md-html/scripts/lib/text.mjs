// 토큰에서 "읽히는 글자"만 순서대로 뽑는다(글자 투영).
// 프로필 꾸밈 전후의 투영이 같으면 꾸밈이 글자를 잃거나 옮기지 않았다는 뜻이다 — 실행 시 자기 검사와 테스트가 같이 쓴다.
// html_block·html_inline(감싸는 요소·배지 태그)은 글자가 아니므로 세지 않는다.

export function project(tokens) {
	const blocks = []
	for (const t of tokens) {
		if (t.type === 'inline') {
			blocks.push(
				t.children
					.map((c) => (c.type === 'text' || c.type === 'code_inline' ? c.content : c.type === 'softbreak' || c.type === 'hardbreak' ? '\n' : ''))
					.join(''),
			)
		} else if (t.type === 'fence' || t.type === 'code_block') {
			blocks.push(t.content)
		}
	}
	return blocks.join('\n').replace(/\s+/g, ' ').trim()
}

/** 렌더된 HTML에서 글자만 — 테스트용(data-gen 요소와 목차는 뺀다). html: false라 태그를 정규식으로 벗겨도 안전하다 */
export function htmlText(html) {
	return html
		.replace(/<nav[\s\S]*?<\/nav>/g, ' ')
		.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
		.replace(/<(\w+)[^>]*\sdata-gen[^>]*>[\s\S]*?<\/\1>/g, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, '&')
		.replace(/\s+/g, ' ')
		.trim()
}
