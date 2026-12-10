// @vitest-environment node
/**
 * package.json overrides happy-dom to ^21 (security fix) although @lexical/headless 0.50
 * declares ^20. Lexical's server-side DOM helper (@lexical/headless/dom, withDOM) only uses
 * the APIs below; this test fails if a happy-dom upgrade breaks them.
 */
import { describe, expect, it } from 'vitest'
import { Window } from 'happy-dom'

describe('happy-dom APIs used by @lexical/headless withDOM', () => {
  it('provides Window, document, DOMParser, MutationObserver, getComputedStyle and close()', async () => {
    const w = new Window()
    expect(w.document).toBeTruthy()
    expect(typeof w.MutationObserver).toBe('function')
    expect(typeof w.getComputedStyle).toBe('function')
    const doc = new w.DOMParser().parseFromString('<p>Xin chào <b>Hà Giang</b></p>', 'text/html')
    expect(doc.querySelector('b')?.textContent).toBe('Hà Giang')
    await w.happyDOM.close()
  })
})
