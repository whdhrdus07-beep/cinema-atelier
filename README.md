# 🎬 시네마 아틀리에 (cinema-atelier)

CINEMATIC FILM DIRECTION MASTER LIBRARY 17개 파트(PART 01~16 + 감정 연출 전문편)를 담은 단일 HTML 아틀리에.
파트별 원리 콘텐츠 · 인터랙티브 시뮬레이터 4종 · AI 영상 프롬프트 빌더 · 치트시트 · 내 진도/메모.
기존 아틀리에 공통형(패밀리 바 · `🔄 동기화` · 운영자 모드 · 피드백 · JSON 백업)을 그대로 따른다.

- 라이브(저장소 생성 후): https://whdhrdus07-beep.github.io/cinema-atelier/
- 저장: `localStorage` prefix `cin.`
  - `cin.read.v1` 읽음 표시 `{ "p01:1": 1, ... }`
  - `cin.notes.v1` 레슨 메모 `{ "p01:1": { t, at } }`
  - `cin.prompts.v1` 저장한 프롬프트 배열(최대 30)
  - `cin.sim.v1` 시뮬레이터 마지막 설정, `cin.builder.v1` 빌더 마지막 설정

## 구성

```
index.html                 앱 본체(단일 HTML, CDN 없음). _src/build_index.py 로 조립
data/cinema-index.js       17파트 장·레슨 구조 + 파트 메타(약 116KB)
data/curation.js           학습 경로·치트시트·시뮬레이터 해설·빌더 선택지
data/deep/p01.js … p10e.js 레슨 본문(섹션별) — 파트를 열 때 지연 로드(파트당 176~374KB)
_src/                      소스: head.html(CSS) · body.html(마크업) · app.js(로직) · build_index.py
_src/blocks/               gifticon-atelier 에서 가져온 공용 위젯(운영자 가드 CSS · 동기화/피드백 푸터)
tools/                     PDF → 텍스트 → 구조 → 본문 → 데이터 빌드 파이프라인 + Playwright E2E
pdfs/                      원본 PDF 17개 (저장소에 올리지 않음 · .gitignore)
_tmp/                      중간 산출물(lines/*.json, structure.json, lessons_deep.json, shots/) · .gitignore
```

## 탭 5개

1. **📚 파트 도서관** — 17개 파트 카드(챕터 9/15장 · 레슨 81/75 · 진행률), 파트 뷰(챕터 아코디언 → 레슨 81개),
   레슨 상세 모달(섹션 카드 · 프롬프트 섹션 강조 + `🤖 빌더로` · 읽음 토글 · 메모 · 이전/다음 · ←/→ 키),
   제목 검색, 필터(전체/핵심 16/감정 연출/읽은 레슨)
2. **🎛️ 시뮬레이터** — 4종
   - 🔭 렌즈 화각·심도(PART 04): 초점거리 14~200mm · 센서 4종 · 프레임 모드 3:2/16:9/9:16 · 거리 · 조리개 · 배경 거리
     → 수평/수직 화각, 화면 크기, 과초점 거리·심도 범위(근사), 착란원 %, 35mm 환산, 프레임/상면도 SVG
     (초점거리만 바꾸면 "인물 대비 배경 문 크기 비율"은 그대로 — 원근은 위치가 바꾼다)
   - 💡 3점 조명(PART 07): 키 좌우 각도·높이·필 세기·림·배경 밝기 → 버터플라이/루프/렘브란트/스플릿/플랫 판정,
     키:필 비·스톱, 얼굴 음영 SVG + 키·필·림 위에서 본 배치도, 프리셋 6종
   - 🎥 180도 축(PART 10): 카메라 위치 각도 0~359°·거리 → 반평면 판정, 화면 좌우 순서(A·B 반전), 축 넘김 경고,
     30° 규칙(기준 컷 저장), 위에서 본 도해 + 카메라 화면 미리보기
   - 🖼️ 구도 그리드(PART 02): 16:9/9:16, 그리드(삼분할·중앙·황금비·대각선·없음), 수평선, 시선 방향, 주제 드래그
     → 주제 위치·상단 여백·리드룸·교차점 거리·피드백 문장
3. **🤖 AI 프롬프트 빌더** — 화면비·길이·샷 크기·앵글·무브먼트·렌즈·조명·색/분위기·장면·행동·LOCK·NEGATIVE 칩
   → 영문 `AI SHOT PROMPT` 블록 생성 + 한국어 요약 + 복사 + 저장(최대 30개).
   `📥 교재 레슨의 AI 프롬프트 불러오기`(파트 → 레슨 → 그 레슨의 AI 프롬프트 섹션을 붙여서 완성)
4. **🗺️ 로드맵 · 치트시트** — 추천 학습 경로 6단계(파트 링크), 치트시트 8장
   (연출 의사결정 7계층 · 촬영 물리 4구분 · 20점 루브릭 · G0~G7 게이트 · 연속성 4계약 · 사운드 5스템 · 표준 레슨 7단계 · 반복 생성 금지 규칙/기본 장면 세트)
5. **📝 내 진도 · 메모** — 읽은 레슨/메모/저장 프롬프트 통계, 파트별 진행 바, 메모 목록(클릭 → 레슨 열기)

## 데이터 파이프라인 (PDF 17개 → 앱 데이터)

```
python3 tools/extract_text.py     # pdfs/*.pdf → _tmp/lines/*.json (rawdict 글자 간격으로 공백 복원)
python3 tools/parse_structure.py  # → _tmp/structure.json (17파트 · 9/15장 · 81/75레슨 제목)
python3 tools/parse_lessons.py    # → _tmp/lessons_deep.json (레슨 페이지를 01~09 / 명명 섹션으로 분리)
python3 tools/build_data.py       # → data/cinema-index.js + data/deep/*.js (섹션 제목 공통 접두사 승격, 줄바꿈 보존)
python3 _src/build_index.py       # _src/{head,body,app} + _src/blocks → index.html
```

- 원본 PDF 판형이 파트마다 조금씩 달라(번호 01~07/01~09 · 영문 헤더 · 이름 라벨(P08·P16) · 감정 연출 ED-xx-yy 15장×5프로토콜)
  파서에 파트별 규칙이 들어 있다.
- 결과: **17파트 = 16×81 + 75 = 1,371레슨**, 전 레슨 본문 섹션 파싱 완료(2026-12-28 1차).
- 원문의 문장 중 일부 한글 단어가 PDF 줄바꿈에서 공백이 섞여 있다(예: "상위 흐 름이다"). 원문 텍스트 그대로 보존했다.

## 검증 (로컬 · headless Chromium / Playwright)

```
LD_LIBRARY_PATH=/workspace/.aptwork/jslibs/usr/lib/x86_64-linux-gnu python3 tools/e2e_check.py   # 65/65 PASS
LD_LIBRARY_PATH=/workspace/.aptwork/jslibs/usr/lib/x86_64-linux-gnu python3 tools/e2e_check2.py  # 13/13 PASS
```

- `e2e_check.py`: 파트 카드 17 · 파트 뷰 9장/81레슨 · 레슨 모달(섹션 로드·읽음·메모·다음 레슨) · 감정 연출 ED-01-01(15장·6섹션) ·
  검색/필터 · 시뮬레이터 4종(값 변화·SVG 렌더) · 빌더(출력·교재 프롬프트 첨부·저장) · 로드맵/치트시트 · 내 진도/메모 ·
  게스트 동기화 모달(운영자 섹션 숨김) · 콘솔/페이지 에러 0 · 모바일(390px) 가로 넘침 없음
- `e2e_check2.py`: 운영자 모드(`?owner=1`/배지 토글) · 운영자 동기화 섹션 표시 · JSON 백업 훅 · 줄바꿈 렌더 · 추가 스크린샷
- 스크린샷: `_tmp/shots/` (01_library ~ 21_modal_newlines_v2)

## 배포 (저장소 `whdhrdus07-beep/cinema-atelier` 가 생기면)

```bash
cd work/cinema-atelier
git remote add origin https://github.com/whdhrdus07-beep/cinema-atelier.git   # 없을 때만
git push -u origin main
git push origin gh-pages
# GitHub Pages 가 gh-pages / (root) 로 자동 활성화됨 → https://whdhrdus07-beep.github.io/cinema-atelier/
```

- Pages 는 기존 아틀리에처럼 `gh-pages` 브랜치 루트를 소스로 쓴다(저장소 생성 시 자동 활성화 확인 필요).
- `.nojekyll` 포함.

## 남은 작업 (다음에 이어서)

- 아틀리에 패밀리 바에 `🎬 시네마 아틀리에` 링크를 기존 11개 사이트에 일괄 반영(이번 범위 밖)
- PDF 원문의 단어 중간 공백("흐 름이다") 후처리 · 섹션 제목 없는 파트(P13~15 자동 접두사) 수동 다듬기
- 감정 연출 편(ED-xx-yy) 75프로토콜의 소제목(p10e 일부 섹션 heading 비어 있음) 보완
- 시뮬레이터 추가 후보: PART 03 카메라 무빙 경로(팬/틸트/돌리/트래킹/줌 차이), PART 14 사운드 스템 믹서(J/L 컷 타임라인),
  PART 12 BPM 컷 리듬, PART 04 원근 압축 비교(같은 크기로 다른 거리)
- 구글 시트 `아틀리에_공용동기화` 의 `cinema-atelier` site_key · master-family 연결 실기 확인(방문자 코드 발급/불러오기,
  운영자 PIN 동기화) — 서버(`atelier-sync.gs`)는 수정 불필요
- 파트별 "핵심 원리 요약 카드"(파트당 3~5장) 수동 작성 · 레슨 검색을 본문까지 확장(파트별 지연 로드 인덱스)
