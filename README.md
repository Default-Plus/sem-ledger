# Sem (`sem-ledger`) — 3초 퀵 가계부 PWA

**Live Demo:** https://sem-ledger.vercel.app/  
**Repository:** https://github.com/Default-Plus/sem-ledger

**Next.js (App Router) + TypeScript + Tailwind CSS + Dexie (IndexedDB) + Google Drive API v3** 기반의 Local-First 모던 핀테크 개인 가계부 PWA입니다.  
기본적으로는 로그인 없이 브라우저 IndexedDB에서 0ms로 동작하며, 원할 때 개인 Google Drive 숨김 폴더(`appDataFolder`)를 연결해 멀티 디바이스 간 충돌 없는 자동 병합 동기화를 사용할 수 있습니다.

## 주요 기능

- **3초 자연어 한 줄 입력 파서 (`src/lib/parser.ts`):**
  - `투썸 아아 4500`, `어제 초밥 1.8만`, `+18만5천 급여`, `12/28 넷플릭스 13500`, `#모임 선물 3.5만` 0ms 클라이언트 파싱
  - 최근 빈도 기반 스마트 빠른 입력 칩, 단축키 `/`, 모바일 자동화용 URL 쿼리 프리필(`/?q=투썸+아아+4500`) 지원
- **고정비·정기 구독 자동 반복 (`src/lib/recurring.ts`):**
  - 매월 지정일 자동 기입(말일 클램프 및 결정적 ID 중복 차단), 남은 예정 고정비 기반 하루 권장 가용액 자동 보정
- **커스텀 카테고리 CRUD + 파서 자동 연동:**
  - 지출/수입별 카테고리 추가·수정·삭제(12색 팔레트) 및 자동 매칭 키워드 편집
- **근거 기반 달력 메인 대시보드 & 4종 솔리드 매트 색감 프리셋:**
  - 데스크톱 `1+3` 비대칭 요약(총 지출·카테고리 스펙트럼 바 + 수입·남은 돈·하루 권장)과 `7:5` 스플릿 소비 캘린더/인스펙터(선택일 내역 ↔ 월간 분석 점진적 공개)
  - 모바일 첫 화면 소비 캘린더 + 하단 48dp 고정 엄지 퀵입력 독(Hoober 엄지 영역·피츠의 법칙) 및 무잘림 달력 금액 포맷(`10만`, `6.8만`, `+145만`)
  - 설정에서 즉시 전환 가능한 4종 솔리드 매트 팔레트(`트루 뉴트럴 잉크` · `웜 에스프레소` · `AD3 그라파이트` · `스위스 모노크롬`, 다크/라이트 8조합 · FOUC 방지)
- **월간 재무 리포트 내보내기 (`src/lib/report.ts`):**
  - 원하는 월을 선택해 핵심 KPI·데이터 기반 월간 결산 인사이트 5종(지출 집중도·전월 증감·주말/평일 소비 패턴·순저축률·무지출/최대 지출일)·카테고리 비중·주요 지출 TOP 5·수입원 구성 미리보기
  - **벡터 A4 PDF 보고서(AD3 로고 헤더 · 인라인 SVG 일별 지출 차트 · 카테고리 컬러 바 · 다중 페이지 거래 표)**, **고해상도 요약 카드 PNG(Canvas 1080×1350)**, **월별 리포트 CSV**, **마크다운(`.md` / 복사)** 4종 내보내기 지원
- **Local-First + Google Drive 동기화 (`src/lib/sync/`):**
  - 브라우저 IndexedDB(`sem-ledger-db`) 영구 저장 + 네이티브 PWA 설치(192/512/maskable PNG 아이콘)
  - Google Drive `appDataFolder` (`sem-ledger-sync.json`) 기반 항목별 LWW(Last-Write-Wins) 병합 + 90일 삭제 Tombstone 동기화 + 샘플 데이터 오염 방어 + 3초 디바운스 자동 동기화
  - JSON 백업/복원(병합·덮어쓰기) 및 UTF-8 BOM CSV 엑셀 내보내기
- **자동화 회귀 테스트 (`tests/core.test.ts`):**
  - 외부 테스트 러너 의존성 없이 Node 내장 `node --test` 기반 16개 단위 테스트(파서 동점 규칙·연도 경계·LWW/Tombstone 병합·고정비 말일 클램프·월간 리포트·AES-256-GCM 암호화 쿠키·무잘림 달력 포맷터 검증)

## 실행 방법

```powershell
npm install
npm run dev
```

프로덕션 검증 및 단위 테스트:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
```

## Google Drive 동기화 설정 (선택)

환경변수 없이도 로컬 가계부로 완전히 동작합니다. 멀티 디바이스 **자동 갱신(Refresh Token) 동기화**를 활성화하려면 `.env.local`(또는 Vercel Environment Variables)에 아래 키를 추가하세요.

```env
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-oauth-web-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-oauth-web-client-secret
# 선택: 쿠키 암호화 전용 키(미설정 시 GOOGLE_CLIENT_SECRET에서 SHA-256 파생)
# DRIVE_COOKIE_SECRET=random-32-byte-secret
```

Google Cloud Console 체크리스트:
1. **Google Drive API** 사용 설정
2. **OAuth 동의 화면** 범위(Scope)에 `https://www.googleapis.com/auth/drive.appdata` 포함 (비민감 범위 — 프로덕션 게시 시 Refresh Token 7일 만료 제한 해제)
3. **OAuth 2.0 클라이언트 ID (웹 애플리케이션)**에 아래 주소 등록:
   - **승인된 자바스크립트 원본:** `http://localhost:3000`, `https://sem-ledger.vercel.app`
   - **승인된 리디렉션 URI:** `http://localhost:3000/api/auth/google/callback`, `https://sem-ledger.vercel.app/api/auth/google/callback`
