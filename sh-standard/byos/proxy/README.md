# SH BYOS 공개 공유 CDN 중계 프록시 (Cloudflare Workers)

Google Drive 비로그인 공개 공유(`#s/gd/{fileId}`)를 모바일 통신사 공유 IP나 반복 새로고침 환경에서도 CORS 오류(`Failed to fetch`) 없이 안정적으로 열람하기 위한 **초경량 무상태(Stateless) 중계 Worker**입니다.

## 특징 (BYOS 철학 준수)
- **데이터 미보관**: DB, KV, R2 등 어떤 영구 저장소도 사용하지 않습니다(Cloudflare Edge HTTP 60초 임시 캐시만 사용).
- **BYOS JSON 전용**: `spec === "sh-byos/1.0"`인 2MB 이하 JSON 파일만 중계합니다.
- **이중 조회 폴백**: `GDRIVE_API_KEY`가 있으면 Google Drive API v3로 먼저 조회하고, 빈도 제한(`403 HTML`) 시 서버측 `drive.google.com/uc?export=download`로 자동 폴백합니다.

## 배포 방법 (무료 플랜 하루 10만 요청)

```powershell
Set-Location C:\git\html\sh-standard\byos\proxy
npx.cmd wrangler login
# (선택) Google Drive API가 허용된 공개 API Key 등록
npx.cmd wrangler secret put GDRIVE_API_KEY
npx.cmd wrangler deploy
```

배포 후 발급된 주소(예: `https://sh-byos-proxy.<계정>.workers.dev` 또는 커스텀 도메인 `https://byos.iseohyun.com`)를 앱의 `VITE_BYOS_PROXY_URL` 또는 `byos.js` `gdriveProxyUrl` 옵션에 지정합니다.
