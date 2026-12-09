# Cloudflare Workers + D1 배포

백엔드는 Express/`node:sqlite`에서 **Cloudflare Workers + D1**로 이전되었습니다.

- `src/worker/index.ts` — Worker 진입점(API 라우트). `/api/*`만 처리하고 나머지는 정적 파일(`dist/`)을 서빙
- `src/worker/miniExpress.ts` — Express 스타일 핸들러를 Workers에서 쓰기 위한 작은 라우터
- `src/server/db.ts` — D1 접근 계층 (테이블 자동 생성 + 첫 요청 시 데모 데이터 시드, 세션은 D1 `sessions` 테이블)
- `wrangler.jsonc` — Workers 설정

## 로컬 실행

```powershell
npm install --legacy-peer-deps
npm run dev          # vite build 후 wrangler dev (로컬 D1, http://localhost:8787)
```

화면 수정 시 HMR이 필요하면 터미널 2개: `npx wrangler dev` + `npm run dev:ui` (vite가 /api를 8787로 프록시)

## 최초 배포 (직접 로그인 필요)

```powershell
npx wrangler login
npx wrangler d1 create laosgolf-db
```

출력된 `database_id`를 `wrangler.jsonc`의 `d1_databases[0].database_id`에 붙여넣은 뒤:

```powershell
npm run deploy
```

테이블 생성과 데모 데이터 입력은 첫 API 요청 때 자동으로 실행됩니다.

## 시크릿 / 환경변수

날씨 기능은 Google Maps API 키가 필요합니다.

```powershell
npx wrangler secret put GOOGLE_MAPS_API_KEY
```

## 배포 전 꼭 확인

- **체험(데모) 계정**: 코드와 로그인 화면에 관리자 비밀번호가 공개되어 있습니다. 공개 주소로 배포하기 전에 `src/server/db.ts`의 시드 계정/비밀번호와 `src/pages/AuthPages.tsx`의 체험 계정 버튼을 제거하거나 변경하세요.
- 비밀번호 해시는 PBKDF2(100,000회)로 바뀌었습니다. 기존 로컬 `data/database.sqlite`의 계정은 이전되지 않습니다.
- Workers 무료 플랜은 요청당 CPU 10ms 제한이 있어 로그인(PBKDF2)이 실패할 수 있습니다. 유료 플랜(Workers Paid) 권장.
