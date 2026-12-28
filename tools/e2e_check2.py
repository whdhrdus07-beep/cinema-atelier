#!/usr/bin/env python3
"""시네마 아틀리에 2차 점검: 운영자 모드 전환·동기화 모달·JSON 백업 훅·추가 화면 캡처."""
import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
SHOTS = os.path.join(ROOT, '_tmp', 'shots')
os.makedirs(SHOTS, exist_ok=True)
results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + ((' · ' + str(detail)) if detail else ''))


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 1280, 'height': 900})
        # 운영자 모드로 시작 (한 번 인증을 거친 브라우저처럼)
        ctx.add_init_script("try{ localStorage.setItem('hwani_owner_mode','1'); localStorage.setItem('hwani_owner_unlocked','1'); }catch(e){}")
        pg = ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror:' + str(e)))
        pg.on('console', lambda m: errs.append('console.error:' + m.text) if m.type == 'error' else None)
        pg.goto(URL)
        pg.wait_for_timeout(700)

        check('운영자 모드 html 클래스', pg.evaluate("document.documentElement.classList.contains('hwani-owner')"))
        check('운영자 배지 표시', pg.locator('#hwaniOwnerBadge').is_visible(), pg.locator('#hwaniOwnerBadge').inner_text())
        check('운영자 전용 패밀리 링크 표시', pg.locator('.famrow a[data-owner-only]:not([hidden])').first.is_visible())
        check('운영자 통계 표시', pg.locator('.top-note .owner-only').is_visible())

        # 동기화 모달 — 운영자 섹션 보임
        pg.locator('#atelierSyncBtn').click()
        pg.wait_for_timeout(250)
        owner_visible = pg.evaluate("(() => { var el = document.querySelector('.as-owner-only'); return !!(el && el.offsetParent !== null); })()")
        check('운영자: 운영자 동기화 섹션 보임', owner_visible)
        check('방문자 동기화 섹션도 보임', pg.locator('.as-gs').is_visible())
        pg.screenshot(path=os.path.join(SHOTS, '15_sync_modal_owner.png'))
        # JSON 백업 버튼은 모달에서 함수 호출
        check('JSON 백업 함수 연결', pg.evaluate("typeof window.cinExportJson === 'function' && typeof window.cinImportJson === 'function'"))
        pg.locator('#asClose').click()
        pg.wait_for_timeout(200)

        # 배지 토글 → 운영자 모드 OFF
        pg.locator('#hwaniOwnerBadge').click()
        pg.wait_for_timeout(300)
        check('배지 토글 → 운영자 모드 OFF', pg.evaluate("localStorage.getItem('hwani_owner_mode') === '0' && !document.documentElement.classList.contains('hwani-owner')"))
        check('OFF: 운영자 전용 링크 숨김', not pg.locator('.famrow a[data-owner-only]').first.is_visible())
        pg.locator('#hwaniOwnerBadge').click()
        pg.wait_for_timeout(300)
        check('다시 켜짐', pg.evaluate("localStorage.getItem('hwani_owner_mode') === '1' && document.documentElement.classList.contains('hwani-owner')"))

        # 추가 화면 캡처: 기본 렌즈(50mm) · 조명 루프 · 축 270° · 빌더 상단
        pg.locator('#tab-sim').click()
        pg.wait_for_timeout(250)
        # 렌즈 기본값으로 리셋
        pg.locator('#lensPresets button[data-mm="50"]').click()
        pg.locator('#lensAperture').evaluate("el => { el.value = 2.8; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, '16_sim_lens_50mm.png'))
        pg.locator('#simTabs .subtab[data-sim="light"]').click()
        pg.locator('#lightPresets button', has_text='루프').click()
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, '17_sim_light_loop.png'))
        pg.locator('#simTabs .subtab[data-sim="axis"]').click()
        pg.locator('#axisAngle').evaluate("el => { el.value = 270; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, '18_sim_axis_270.png'))
        pg.locator('#tab-builder').click()
        pg.wait_for_timeout(300)
        pg.locator('#bScene').scroll_into_view_if_needed()
        pg.wait_for_timeout(150)
        pg.screenshot(path=os.path.join(SHOTS, '19_builder_fixed.png'))

        # 레슨 모달: 새 줄바꿈 반영 확인 (p01 L01 섹션 05·06)
        pg.locator('#tab-library').click()
        pg.wait_for_timeout(200)
        pg.locator('.part-card[data-part="p01"]').click()
        pg.wait_for_timeout(200)
        pg.locator('#pvChapters .lesson-btn').first.click()
        pg.wait_for_selector('#lmBody .sec-block', timeout=5000)
        t5 = pg.locator('#lmBody .sec-block').nth(4).inner_text()
        t6 = pg.locator('#lmBody .sec-block').nth(5).inner_text()
        check('섹션 05 체크포인트 줄바꿈', '1. 도입' in t5 and '<br' not in t5, t5.replace('\n', ' | ')[:90])
        check('섹션 06 프롬프트 줄바꿈', 'LOCK:' in t6 and 'ACTION:' in t6 and t6.count('\n') >= 3, str(t6.count('\n')))
        pg.screenshot(path=os.path.join(SHOTS, '20_lesson_modal_newlines.png'))
        pg.locator('#lmClose').click()

        check('콘솔·페이지 에러 없음', len(errs) == 0, errs[:3])
        b.close()

    fails = [r for r in results if not r[1]]
    print('\n==== RESULT: %d/%d PASS, FAILURES %d ====' % (len(results) - len(fails), len(results), len(fails)))
    for f in fails:
        print('FAILED:', f[0], '·', f[2])


if __name__ == '__main__':
    main()
