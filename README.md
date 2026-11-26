# Sem (`sem-ledger`) — 3초 퀵 가계부 PWA

**Live Demo:** https://sem-ledger.vercel.app/  
**Repository:** https://github.com/Default-Plus/sem-ledger

**Next.js (App Router) + TypeScript + Tailwind CSS + Dexie (IndexedDB)** 기반의 Local-First 모던 핀테크 개인 가계부입니다.  
별도의 DB 서버나 `.env` 설정 없이 즉시 실행 및 Vercel 배포가 가능하며, `StorageAdapter` 인터페이스를 통해 추후 Google Drive API 또는 Supabase 동기화로 확장할 수 있습니다.

## 주요 기능

- **3초 자연어 한 줄 입력 파서 (`src/lib/parser.ts`):**
  - `투썸 아아 4500` → 지출 · 4,500원 · 카페·간식 · 오늘
  - `어제 초밥 1.8만` → 지출 · 18,000원 · 식비 · 어제
  - `+18.5만 급여` → 수입 · 185,000원 · 알바·급여 · 오늘
  - `11/24 넷플릭스 13500` → 지출 · 13,500원 · 구독·툴 · 11/24
  - `#모임 선물 3.5만` → 해시태그로 카테고리 직접 지정
  - 단축키 `/`로 어디서나 즉시 입력창 포커스
- **모던 핀테크 대시보드 (다크/라이트 모드):**
  - 월 지출(전월 대비 증감률), 월 수입(수지율), 순현금흐름, 월 예산 및 하루 권장 가용액 KPI 카드
  - 클릭 필터링 가능한 일별 지출 막대 차트(평균선 포함) & 카테고리별 도넛 차트
  - **토스형 월간 소비 캘린더:** 날짜별 수입(`+`)·지출(`-`) 한눈에 확인, 무지출 데이 집계, 날짜 선택 시 일별 내역 패널 및 해당 날짜 바로 기록
  - 날짜별 그룹 거래 내역, 검색/유형 필터, 수정 모달, 삭제 실행 취소(Undo) 토스트
- **Local-First & 백업:**
  - 브라우저 IndexedDB(`sem-ledger-db`) 영구 저장, 오프라인 PWA 지원 (`public/manifest.json`, `public/sw.js`)
  - JSON 전체 백업/복원(병합·덮어쓰기) 및 UTF-8 BOM CSV 엑셀 내보내기

## 실행 방법

```powershell
npm install
npm run dev
```

프로덕션 검증:

```powershell
npm run typecheck
npm run lint
npm run build
```

## 스토리지 확장 구조 (`src/lib/storage/`)

모든 데이터 접근은 `StorageAdapter` (`src/types/ledger.ts`)를 경유합니다.  
현재는 브라우저 로컬 IndexedDB(`IndexedDBAdapter`)로 동작하며, 멀티 디바이스 동기화 확장 시 UI 코드를 수정하지 않고 어댑터만 교체할 수 있습니다.

## 개선 방향성 (Roadmap)

1. **멀티 디바이스 클라우드 동기화 (`StorageAdapter` 확장):** Google Drive API(`appDataFolder`) 또는 Supabase 어댑터 연동으로 PC ↔ 모바일 실시간 동기화
2. **고정비·정기 구독 자동 반영:** 통신비·정기권·구독료 등 매월 반복 지출의 자동 기입 및 예산 가용액 사전 반영
3. **모바일 원탭 입력 자동화:** 안드로이드 루틴/단축어와 URL 쿼리 파라미터 연동을 통한 결제 직후 빠른 기록 흐름 고도화
