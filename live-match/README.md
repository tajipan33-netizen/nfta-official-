# NFTA LIVE MATCH

React + Vite + Supabase 기반의 실시간 판타지 축구 중계 MVP.

## 기능
- 경기 점수판과 상태 실시간 동기화
- 관리자가 한 번 누를 때마다 3분씩 경기 진행
- 관전자는 닉네임으로 입장하고 다른 관전자 목록 확인
- 구단/선수 등록 및 선수 사진 URL 표시
- 골, 도움, 카드, 교체, 부상, 선방, 텍스트 해설 이벤트 등록
- 관리자 인증은 Supabase Auth + private.admin_users로 검증

## 로컬 실행
```bash
npm install
cp .env.example .env.local
# .env.local에 Supabase URL과 publishable key 입력
npm run dev
```

## Supabase 설정
1. Supabase SQL migration을 적용합니다.
2. Authentication에서 관리자 계정을 생성합니다.
3. SQL Editor에서 아래 쿼리의 이메일을 관리자 계정 이메일로 바꿔 실행합니다.

```sql
insert into private.admin_users(user_id)
select id from auth.users where email = '관리자이메일'
on conflict (user_id) do nothing;
```

관리자 권한은 브라우저의 닉네임이나 로컬 저장값으로 부여하지 않습니다. `private.admin_users` 테이블에 등록된 인증 사용자만 경기 제어 권한을 가집니다.

## 배포 환경변수
- `VITE_SUPABASE_URL`: 프로젝트 API URL
- `VITE_SUPABASE_ANON_KEY`: Supabase publishable key (또는 legacy anon key)

**service_role / secret key는 절대로 브라우저 환경변수에 넣지 마세요.**
