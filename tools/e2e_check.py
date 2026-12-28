#!/usr/bin/env python3
"""시네마 아틀리에 로컬 E2E 점검 (Playwright + headless Chromium).
실행: LD_LIBRARY_PATH=/workspace/.aptwork/jslibs/usr/lib/x86_64-linux-gnu python3 tools/e2e_check.py
"""
import os
import json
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
        pg = ctx.new_page()
        errs = []
        pg.on('console', lambda m: errs.append('console:' + m.type + ':' + m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('pageerror:' + str(e)))
        pg.goto(URL)
        pg.wait_for_timeout(500)

        # 1) 첫 화면
        check('17개 파트 카드', pg.locator('.part-card').count() == 17, pg.locator('.part-card').count())
        check('5개 탭', pg.locator('.tab').count() == 5)
        pg.screenshot(path=os.path.join(SHOTS, '01_library.png'))

        # 2) 파트 열기 → 9장 · 81레슨
        pg.locator('.part-card[data-part="p01"]').click()
        pg.wait_for_timeout(200)
        check('파트 뷰 표시', pg.locator('#partView').is_visible())
        check('p01 장 9개', pg.locator('#pvChapters details.chap').count() == 9, pg.locator('#pvChapters details.chap').count())
        pg.evaluate("document.querySelectorAll('#pvChapters details.chap').forEach(function(d){ d.open = true; })")
        check('p01 레슨 버튼 81개', pg.locator('#pvChapters .lesson-btn').count() == 81, pg.locator('#pvChapters .lesson-btn').count())
        pg.screenshot(path=os.path.join(SHOTS, '02_part_p01.png'))

        # 3) 레슨 모달 + 본문 로드
        pg.locator('#pvChapters .lesson-btn').first.click()
        pg.wait_for_selector('#lmBody .sec-block', timeout=5000)
        check('레슨 모달 열림', pg.locator('#lessonModal').is_visible())
        check('p01 L01 제목', '쇼트·씬·시퀀스의 위계' in pg.locator('#lmTitle').inner_text(), pg.locator('#lmTitle').inner_text())
        check('p01 L01 섹션 7개', pg.locator('#lmBody .sec-block').count() == 7, pg.locator('#lmBody .sec-block').count())
        check('프롬프트 섹션 표시', pg.locator('#lmBody .sec-block.is-prompt').count() >= 1, pg.locator('#lmBody .sec-block.is-prompt').count())
        pg.screenshot(path=os.path.join(SHOTS, '03_lesson_modal.png'))

        # 읽음 표시
        pg.locator('#lmRead').click()
        pg.wait_for_timeout(150)
        check('읽음 버튼 토글', '읽음' in pg.locator('#lmRead').inner_text())
        check('localStorage cin.read.v1 저장', pg.evaluate("!!localStorage.getItem('cin.read.v1') && Object.keys(JSON.parse(localStorage.getItem('cin.read.v1'))).length === 1"))
        # 메모 저장
        pg.fill('#lmNote', '테스트 메모: 쇼트=연속 촬영 단위, 씬=시간·장소, 시퀀스=상위 흐름')
        pg.wait_for_timeout(600)
        check('메모 저장', pg.evaluate("JSON.parse(localStorage.getItem('cin.notes.v1'))['p01:1'] && JSON.parse(localStorage.getItem('cin.notes.v1'))['p01:1'].t.length > 0"))
        # 다음 레슨 이동
        pg.locator('#lmNext').click()
        pg.wait_for_selector('#lmBody .sec-block', timeout=5000)
        check('다음 레슨 이동', '프레임의 선택과 생략' in pg.locator('#lmTitle').inner_text(), pg.locator('#lmTitle').inner_text())
        # 닫기
        pg.locator('#lmClose').click()
        pg.wait_for_timeout(150)
        check('모달 닫힘', not pg.locator('#lessonModal').is_visible())
        check('p01 진도 1/81', '1 / 81' in pg.locator('#pvProgText').inner_text(), pg.locator('#pvProgText').inner_text())
        check('읽음 레슨 버튼 표시', pg.locator('#pvChapters .lesson-btn.read').count() == 1)

        # 4) 감정 연출 파트(p10e) 열기
        pg.locator('#pvBack').click()
        pg.wait_for_timeout(150)
        pg.locator('.part-card[data-part="p10e"]').click()
        pg.wait_for_timeout(200)
        check('p10e 장 15개', pg.locator('#pvChapters details.chap').count() == 15, pg.locator('#pvChapters details.chap').count())
        pg.locator('#pvChapters .lesson-btn').first.click()
        pg.wait_for_selector('#lmBody .sec-block', timeout=5000)
        check('ED-01-01 코드/제목', 'ED-01-01' in pg.locator('#lmMeta').inner_text() and '주관적 관찰자의 선택' in pg.locator('#lmTitle').inner_text(), pg.locator('#lmMeta').inner_text())
        check('ED-01-01 섹션 6개', pg.locator('#lmBody .sec-block').count() == 6, pg.locator('#lmBody .sec-block').count())
        pg.locator('#lmClose').click()
        pg.locator('#pvBack').click()

        # 5) 검색 & 필터
        pg.fill('#libSearch', '180')
        pg.wait_for_timeout(200)
        check('검색 180 결과 있음', pg.locator('#searchResults .sr-item').count() > 3, pg.locator('#searchResults .sr-item').count())
        pg.fill('#libSearch', '렌즈')
        pg.wait_for_timeout(200)
        check('검색 렌즈 결과 있음', pg.locator('#searchResults .sr-item').count() > 3, pg.locator('#searchResults .sr-item').count())
        pg.locator('#libSearchClear').click()
        pg.wait_for_timeout(150)
        check('검색 지우면 파트 그리드 복귀', pg.locator('#partGrid').is_visible() and pg.locator('.part-card').count() == 17)
        pg.locator('#libFilters .chip[data-filter="core"]').click()
        pg.wait_for_timeout(150)
        check('핵심 16 필터', pg.locator('.part-card').count() == 16, pg.locator('.part-card').count())
        pg.locator('#libFilters .chip[data-filter="special"]').click()
        pg.wait_for_timeout(150)
        check('감정 연출 필터', pg.locator('.part-card').count() == 1 and pg.locator('.part-card[data-part="p10e"]').count() == 1)
        pg.locator('#libFilters .chip[data-filter="read"]').click()
        pg.wait_for_timeout(150)
        check('읽은 레슨 목록', pg.locator('#searchResults .sr-item').count() == 1, pg.locator('#searchResults .sr-item').count())
        pg.locator('#libFilters .chip[data-filter="all"]').click()
        pg.wait_for_timeout(150)

        # 6) 시뮬레이터 — 렌즈
        pg.locator('#tab-sim').click()
        pg.wait_for_timeout(200)
        check('시뮬 탭 표시', pg.locator('#panel-sim').is_visible())
        fov0 = pg.locator('#lensOut').inner_text()
        check('렌즈 출력 있음', '수평 화각' in fov0 and '심도' in fov0, fov0[:80].replace('\n', ' '))
        check('렌즈 SVG 렌더', pg.evaluate("document.querySelectorAll('#lensFrame *').length > 10 && document.querySelectorAll('#lensTop *').length > 5"))
        pg.locator('#lensPresets button[data-mm="24"]').click()
        pg.wait_for_timeout(150)
        fov24 = pg.locator('#lensOut').inner_text()
        check('24mm 프리셋 → 화각 변화', '73.7°' in fov24 or '73.' in fov24, fov24.replace('\n', ' ')[:90])
        # 인물:배경 비율은 초점거리와 무관
        r1 = pg.locator('#lensOut .outcard').last.inner_text()
        pg.locator('#lensPresets button[data-mm="135"]').click()
        pg.wait_for_timeout(150)
        r2 = pg.locator('#lensOut .outcard').last.inner_text()
        check('초점거리 바꿔도 인물:배경 비율 유지', r1.split('×')[1][:4] == r2.split('×')[1][:4], r1.split('×')[1][:6] + ' vs ' + r2.split('×')[1][:6])
        # 조리개 → 심도 변화
        dof_before = pg.locator('#lensOut .outcard.wide').inner_text()
        pg.locator('#lensAperture').evaluate("el => { el.value = 16; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        pg.wait_for_timeout(150)
        dof_after = pg.locator('#lensOut .outcard.wide').inner_text()
        check('조리개 f/16 → 심도 표시 갱신', dof_before != dof_after and '총 심도' in dof_after, dof_before.replace('\n',' ')[:50] + ' → ' + dof_after.replace('\n',' ')[:50])
        pg.screenshot(path=os.path.join(SHOTS, '04_sim_lens.png'))

        # 7) 조명 시뮬
        pg.locator('#simTabs .subtab[data-sim="light"]').click()
        pg.wait_for_timeout(150)
        check('조명 시뮬 표시', pg.locator('#sim-light').is_visible())
        pg.locator('#lightPresets button', has_text='스플릿').click()
        pg.wait_for_timeout(150)
        o_split = pg.locator('#lightOut').inner_text()
        check('스플릿 패턴 판정', '스플릿' in o_split, o_split[:60].replace('\n', ' '))
        pg.locator('#lightPresets button', has_text='렘브란트').click()
        pg.wait_for_timeout(150)
        o_rem = pg.locator('#lightOut').inner_text()
        check('렘브란트 패턴 판정', '렘브란트' in o_rem)
        pg.locator('#lightPresets button', has_text='버터플라이').click()
        pg.wait_for_timeout(150)
        check('버터플라이 패턴 판정', '버터플라이' in pg.locator('#lightOut').inner_text())
        check('조명 SVG 렌더', pg.evaluate("document.querySelectorAll('#lightFace *').length > 15 && document.querySelectorAll('#lightTop *').length > 6"))
        pg.screenshot(path=os.path.join(SHOTS, '05_sim_light.png'))

        # 8) 180도 축 시뮬
        pg.locator('#simTabs .subtab[data-sim="axis"]').click()
        pg.wait_for_timeout(150)
        o270 = pg.locator('#axisOut').inner_text()
        check('270° 기본 반평면 유지', '아래쪽 반평면' in o270 and '유지' in o270, o270[:90].replace('\n', ' '))
        check('270° 화면 왼쪽 A', '왼쪽 A' in o270)
        pg.locator('#axisAngle').evaluate("el => { el.value = 90; el.dispatchEvent(new Event('input', {bubbles:true})); }")
        pg.wait_for_timeout(150)
        o90 = pg.locator('#axisOut').inner_text()
        check('90° 축 넘김 경고', '위쪽 반평면' in o90 and '좌우 반전' in o90, o90[:100].replace('\n', ' '))
        check('축 SVG 렌더', pg.evaluate("document.querySelectorAll('#axisTop *').length > 12 && document.querySelectorAll('#axisScreen *').length > 6"))
        pg.screenshot(path=os.path.join(SHOTS, '06_sim_axis.png'))

        # 9) 구도 시뮬
        pg.locator('#simTabs .subtab[data-sim="frame"]').click()
        pg.wait_for_timeout(150)
        check('구도 시뮬 표시', pg.locator('#sim-frame').is_visible())
        o_frame = pg.locator('#frameOut').inner_text()
        check('구도 피드백 있음', '주제 위치' in o_frame and '삼분할' in o_frame, o_frame[:80].replace('\n', ' '))
        pg.select_option('#frameMode', '9:16')
        pg.wait_for_timeout(150)
        check('9:16 전환 viewBox', '0 0 270 480' == pg.locator('#frameSvg').get_attribute('viewBox'))
        pg.select_option('#frameMode', '16:9')
        pg.select_option('#frameGaze', 'left')
        pg.wait_for_timeout(150)
        pg.screenshot(path=os.path.join(SHOTS, '07_sim_frame.png'))

        # 10) 프롬프트 빌더
        pg.locator('#tab-builder').click()
        pg.wait_for_timeout(250)
        check('빌더 탭 표시', pg.locator('#panel-builder').is_visible())
        check('빌더 선택지 채워짐', pg.locator('#bShot option').count() >= 9 and pg.locator('#bLight option').count() >= 10, pg.locator('#bShot option').count())
        pg.fill('#bScene', '퇴근 직전 빈 사무실, 책상 위 봉투를 발견하는 직원')
        pg.fill('#bAction', '직원이 봉투를 집어 들고 잠시 멈춘 뒤 창 쪽을 본다')
        pg.select_option('#bShot', '미디엄 클로즈업')
        pg.select_option('#bMove', '돌리 인')
        pg.wait_for_timeout(400)
        out = pg.locator('#bOutput').inner_text()
        check('빌더 출력에 장면·샷 반영', 'MEDIUM CLOSE-UP' in out.upper() and '봉투' in out and 'dolly in' in out, out[:140].replace('\n', ' | '))
        check('LOCK·NEGATIVE 포함', 'LOCK:' in out and 'NEGATIVE:' in out)
        # 교재 레슨 프롬프트 불러오기
        pg.select_option('#bPart', 'p01')
        pg.wait_for_timeout(100)
        pg.select_option('#bLesson', '1')
        pg.locator('#bLoadLesson').click()
        pg.wait_for_timeout(700)
        check('교재 프롬프트 표시', pg.locator('#bLessonPrompt').is_visible() and 'LOCK' in pg.locator('#bLessonPrompt').inner_text(), pg.locator('#bLessonPrompt').inner_text()[:70].replace('\n', ' '))
        out2 = pg.locator('#bOutput').inner_text()
        check('빌더 결과에 교재 프롬프트 첨부', '[교재 레슨 프롬프트 · PART 01' in out2)
        pg.locator('#bSave').click()
        pg.wait_for_timeout(150)
        check('저장한 프롬프트 1개', pg.locator('#bSaved .saved-item').count() == 1)
        check('localStorage cin.prompts.v1', pg.evaluate("JSON.parse(localStorage.getItem('cin.prompts.v1')||'[]').length === 1"))
        pg.screenshot(path=os.path.join(SHOTS, '08_builder.png'))

        # 11) 로드맵 · 치트시트
        pg.locator('#tab-roadmap').click()
        pg.wait_for_timeout(200)
        check('학습 경로 6개', pg.locator('#pathGrid .path-card').count() == 6, pg.locator('#pathGrid .path-card').count())
        check('치트시트 8개', pg.locator('#cheatGrid .cheat').count() == 8, pg.locator('#cheatGrid .cheat').count())
        pg.screenshot(path=os.path.join(SHOTS, '09_roadmap.png'))
        # 경로 → 파트 열기
        pg.locator('#pathGrid .pc-link').first.click()
        pg.wait_for_timeout(250)
        check('경로 클릭 → 파트 뷰', pg.locator('#panel-library').is_visible() and pg.locator('#partView').is_visible() and 'PART 01' in pg.locator('#pvHead').inner_text())
        pg.locator('#pvBack').click()

        # 12) 내 진도 · 메모
        pg.locator('#tab-my').click()
        pg.wait_for_timeout(200)
        check('내 진도 통계', pg.locator('#myStats .stat').count() == 4)
        check('내 메모 1개 표시', pg.locator('#myNotes .note-item').count() == 1, pg.locator('#myNotes .note-item').count())
        check('내 메모 내용', '테스트 메모' in pg.locator('#myNotes .note-item').inner_text())
        pg.screenshot(path=os.path.join(SHOTS, '10_my.png'))
        # 메모 클릭 → 레슨 열기
        pg.locator('#myNotes .note-item').click()
        pg.wait_for_selector('#lmBody .sec-block', timeout=5000)
        check('메모 클릭 → 레슨 모달', pg.locator('#lessonModal').is_visible() and '쇼트·씬' in pg.locator('#lmTitle').inner_text())
        pg.locator('#lmClose').click()

        # 13) 공용 위젯 (동기화 · 운영자 모드)
        check('🔄 동기화 버튼 존재', pg.locator('#atelierSyncBtn').count() == 1)
        check('운영자 가드 로드', pg.evaluate("typeof window.cinExportJson === 'function' && typeof window.cinImportJson === 'function'"))
        pg.wait_for_timeout(300)
        pg.locator('#atelierSyncBtn').click()
        pg.wait_for_timeout(250)
        check('동기화 모달 열림', pg.locator('#atelierSyncModal.open').count() == 1)
        check('게스트: 방문자 동기화 보임', pg.locator('.as-gs').is_visible())
        owner_visible = pg.evaluate("(() => { var el = document.querySelector('.as-owner-only'); return !!(el && el.offsetParent !== null); })()")
        check('게스트: 운영자 동기화 숨김', not owner_visible, owner_visible)
        pg.screenshot(path=os.path.join(SHOTS, '11_sync_modal_guest.png'))
        pg.locator('#asClose').click()

        # 14) 콘솔 에러 없음
        check('콘솔·페이지 에러 없음', len(errs) == 0, errs[:3])

        # 15) 모바일 뷰포트 스크린샷
        mob = ctx.new_page()
        mob.set_viewport_size({'width': 390, 'height': 844})
        mob.goto(URL)
        mob.wait_for_timeout(400)
        mob.screenshot(path=os.path.join(SHOTS, '12_mobile_library.png'))
        mob.locator('.part-card[data-part="p04"]').click()
        mob.wait_for_timeout(200)
        mob.screenshot(path=os.path.join(SHOTS, '13_mobile_part.png'))
        mob.locator('#tab-sim').click()
        mob.wait_for_timeout(300)
        mob.screenshot(path=os.path.join(SHOTS, '14_mobile_sim.png'))
        overflow = mob.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check('모바일 가로 넘침 없음', overflow <= 1, overflow)
        mob.close()
        b.close()

    fails = [r for r in results if not r[1]]
    print('\n==== RESULT: %d/%d PASS, FAILURES %d ====' % (len(results) - len(fails), len(results), len(fails)))
    for f in fails:
        print('FAILED:', f[0], '·', f[2])


if __name__ == '__main__':
    main()
