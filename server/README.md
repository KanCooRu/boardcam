# 아르데온: 별의 계승자 — 게임 서버 묶음

`게임 서버 구축·운영·보안 가이드`(v1.3)의 **확정 구성**(범용 8GB 2대 + 로드밸런서 + 관리형 Postgres 스몰)에 맞춘 서버 프로그램과 설치 도구입니다. 게임 파일은 고치지 않고, 게임의 서버 모듈(`dist/server/index.js`)을 그대로 불러 씁니다.

## 들어 있는 것

| 경로 | 내용 |
|---|---|
| `host/` | 운영용 실행기(Node 24). `/health`, CPU 수만큼 프로세스, 로그인 검증, Postgres 연결, 순위표 스냅샷 |
| `pg/migrations/` | Postgres용 스키마(게임의 `drizzle/` 파일과 같은 번호로 하나씩 + 실행기용 `9xxx`). 서버가 켜질 때 자동 적용. **게임에 `drizzle/` 파일이 새로 생기면 같은 이름의 Postgres 파일을 여기에 꼭 추가해야 합니다** |
| `Dockerfile`, `docker-compose.yml`, `Caddyfile`, `.env.example` | 가이드 4장의 구성. 두 서버에서 같은 파일을 씁니다 |
| `scripts/setup-server.sh` | 가이드 5장 ②~⑤(패키지, 자동 보안 업데이트, 스왑, app 계정, SSH, 방화벽, fail2ban) |
| `scripts/deploy.sh`, `../.github/workflows/deploy.yml` | 가이드 9장의 롤링 배포 |
| `scripts/backup-db.sh`, `scripts/disk-check.sh` | 가이드 7·8장의 S3 백업과 디스크 알림 |
| `loadtest/` | 부하 시험(k6용, Node만으로 도는 것) |
| `host/account.mjs` | 운영자용 계정 명령(찾기·내보내기·정지·삭제·저장 되돌리기) |
| `scripts/restore-db.sh` | 백업을 빈 DB에 복원하고 들어온 내용을 보여 줌 |
| `test/` | Postgres 계층, 로그인 검증, 실행기 보안, 계정 명령 시험 |

어떤 게임 버전을 올릴지는 `docker-compose.yml`의 `api` → `args` 한 곳에서 정합니다(지금: **v166**, 릴리스 `test1`의 압축을 그대로 씁니다).

웹(브라우저)과 안드로이드 앱이 같은 서버를 씁니다. 앱은 이 서버의 주소를 여는 창이고, 소스와 빌드 방법은 저장소의 `app/`에 있습니다.

## 여기서 확인한 것

- **Postgres 이전**: 게임의 서버 테스트 11개가 DB에 보내는 문장 4,863건을 그대로 Postgres에 다시 보내 비교했고, 차이는 0건입니다(`test/replay.mjs`).
- **전체 구성**: Docker Compose로 Caddy + 게임 서버 + Postgres를 띄워 브라우저로 플레이했습니다(가입, 저장, 미니게임 보상, 새로고침 후 유지).
- **부하**: 가상 플레이어 3,000명이 15초마다 저장과 순위표 조회를 했을 때 초당 286건, 응답 시간 중앙값 11ms, 95% 61ms, 실패 0건. 프로세스 2개, 4코어 한 대에 부하 발생기와 DB까지 같이 올린 조건입니다.
- **순위표**: 20만 명일 때 게임 원래 방식은 요청당 0.3초였고, 실행기의 스냅샷(30초마다 갱신)을 쓰면 0.003초입니다.
- **v166**: 게임 자체 테스트 86개 통과. 이 서버 구성(Postgres)에서 가입, 저장, 용광로, 배치전 자동 전투 승리와 보상, 다음 단계로 팀 이어받기까지 브라우저로 확인했습니다.
- **로그인**: 서버의 Firebase 토큰 검증은 시험을 통과했습니다(만료·위조·다른 프로젝트 토큰 거부). 게임 안 로그인 화면은 **가짜 로그인 서비스로만** 확인했습니다. 실제 Firebase 프로젝트로는 아직 켜 보지 못했습니다.

## 아직 안 된 것 (가이드에는 있지만 이 묶음에 없는 것)

- 영수증 검증(결제. 아래 "결제를 붙이기 전에 반드시 만들 것"), 점검 모드, 휴면 유저 보관, 재화 변동 로그
- Redis: 게임이 아직 쓰지 않습니다. Compose에 자리는 있고(`--profile redis`) 기본으로는 켜지 않습니다
- 로그인 없이 시작한 계정을 나중에 Google 계정에 잇는 설정 화면(연결 함수 `hostAccount.linkGoogle`만 있음)
- 구글 플레이용 앱 포장
- 실제 Lightsail에서의 실행. 스크립트는 문법과 여기서 가능한 부분만 확인했습니다

알아 둘 차이:

- 가이드는 정적 파일을 S3에 두지만, 여기서는 게임 서버가 직접 내보내고 Cloudflare가 캐시합니다(이름에 해시가 든 파일은 1년 캐시). 파일이 한 곳에만 있어 배포가 단순합니다.
- 같은 플레이어의 요청은 서버 두 대에 걸쳐서도 한 번에 하나씩 처리합니다. 다만 **서로 다른 플레이어**가 같은 순간에 같은 길드에 들어오면 정원(30명)을 한 명 넘길 수 있습니다.
- Lightsail 인스턴스는 CPU를 계속 100% 쓰면 속도가 제한됩니다(버스트 방식). 부하 시험은 실제 인스턴스에서 10분 이상 돌려 봐야 합니다.

---

## 설치 순서 (한 번만)

터미널에 치는 명령은 그대로 복사하면 됩니다. `< >` 안만 바꿉니다.

### 1. Lightsail 콘솔 (가이드 5장 ①)

1. 인스턴스 2대: 서울, Ubuntu 24.04, 범용 8GB. 이름 `api-1`, `api-2`
2. 관리형 DB: PostgreSQL, **스몰**, 같은 리전, **퍼블릭 모드 OFF**. 마스터 계정 이름과 비밀번호, 엔드포인트 주소를 적어 둡니다
3. 로드밸런서: 헬스체크 경로 `/health`, `api-1`·`api-2` 연결, 인증서에 게임 도메인 등록
4. 각 인스턴스 방화벽(네트워킹 탭): SSH 22는 내 IP만(+ "Lightsail 브라우저 SSH 허용" 체크), HTTP 80
5. 자동 스냅샷 켜기(두 대 모두)

### 2. 서버 기본 설정 (두 대 모두)

브라우저 터미널(`>_`)에서:

```
curl -fsSL https://raw.githubusercontent.com/KanCooRu/boardcam/claude/upload-capacity-limit-73zpqg/server/scripts/setup-server.sh -o setup-server.sh && sudo bash setup-server.sh
```

### 3. DB 만들기 (한 대에서 한 번)

```
sudo docker run --rm -it postgres:16 psql "postgres://<마스터계정>:<마스터비밀번호>@<DB엔드포인트>:5432/postgres?sslmode=require"
```

열린 `postgres=>` 창에 아래 세 줄을 넣습니다. `<앱비밀번호>`는 32자 무작위(`openssl rand -hex 16`으로 만들 수 있습니다).

```
CREATE ROLE game_app LOGIN PASSWORD '<앱비밀번호>';
CREATE DATABASE game OWNER game_app TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'en_US.UTF-8';
\q
```

`LC_COLLATE 'C'`는 이름 순서를 게임이 원래 쓰던 방식과 같게 하기 위한 것입니다.

### 4. 게임 올리기 (두 대 모두)

```
sudo -iu app
git clone -b claude/upload-capacity-limit-73zpqg https://github.com/KanCooRu/boardcam.git ~/game
cd ~/game/server && cp .env.example .env && chmod 600 .env && nano .env
```

`.env`에서 고칠 줄:

```
SITE_ADDRESS=:80
PUBLIC_ORIGIN=https://<게임 도메인>
DATABASE_URL=postgres://game_app:<앱비밀번호>@<DB엔드포인트>:5432/game?sslmode=require
AUTH_MODE=firebase
FIREBASE_PROJECT_ID=<Firebase 프로젝트 ID>
FIREBASE_WEB_API_KEY=<Firebase 웹 API 키>
```

저장(`Ctrl+O`, 엔터, `Ctrl+X`)한 뒤:

```
docker compose up -d --build
docker compose ps
```

`api`가 `healthy`로 나오면 됩니다. 처음 빌드는 게임 본체(약 390MB)를 받느라 몇 분 걸립니다. 스키마는 처음 켜질 때 자동으로 만들어집니다.

### 5. Firebase (가이드 4장 "인증")

1. https://console.firebase.google.com 에서 프로젝트 생성
2. Authentication → 로그인 방법: **Google**과 **익명**을 켭니다
3. Authentication → 설정 → 승인된 도메인에 게임 도메인 추가
4. 프로젝트 설정 → 일반 → 웹 앱 추가. 거기 나오는 `projectId`와 `apiKey`를 4번의 `.env`에 넣습니다(이 두 값은 비밀이 아닙니다)

### 6. 도메인과 Cloudflare (가이드 5장 ⑦)

1. 도메인 네임서버를 Cloudflare로
2. 게임 도메인 CNAME → 로드밸런서 DNS 이름, 프록시(주황 구름) ON
3. SSL 모드 Full(strict), "Always Use HTTPS"
4. 레이트 리밋: 같은 IP 1분 300요청 초과 차단

### 7. 백업과 알림 (가이드 7·8장)

1. S3 버킷 생성(버저닝 ON, 30일 뒤 삭제 규칙), SNS 주제 생성 후 이메일 구독
2. 그 버킷에 쓰기와 그 주제에 게시만 할 수 있는 IAM 사용자를 만들고, `api-1`에서 `sudo -iu app aws configure`로 등록
3. `.env`에 `S3_BUCKET`, `SNS_TOPIC_ARN` 입력
4. `api-1`에서 `crontab -e`:

```
0 19 * * *   /home/app/game/server/scripts/backup-db.sh >> /home/app/backup.log 2>&1
*/10 * * * * /home/app/game/server/scripts/disk-check.sh
```

5. UptimeRobot에 `https://<게임 도메인>/health` 등록(1분 간격)

### 8. 출시 전 확인

- `https://<게임 도메인>/health`가 `{"ok":true}`
- 아래 "보안 → 출시 전에 직접 해야 하는 일"의 8가지
- 한 대를 끄고(`docker compose stop api`) 게임이 계속 되는지 확인한 뒤 다시 켜기
- 부하 시험(아래)
- 최신 백업을 개발용 DB에 복원해 보기(`scripts/restore-db.sh`, 아래 "백업 복원 연습")

---

## 한 대로 먼저 시험하기 (가이드 13장 "개발 단계")

관리형 DB와 Firebase 없이, 서버 한 대에서 IP 주소로 바로 띄우는 방법입니다. 기존 봇 서버에서도 됩니다(80번 포트가 비어 있어야 합니다).

```
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 docker-buildx git
git clone -b claude/upload-capacity-limit-73zpqg https://github.com/KanCooRu/boardcam.git ~/game
cd ~/game/server && cp .env.example .env && chmod 600 .env
sed -i "s|^GUEST_SECRET=.*|GUEST_SECRET=$(openssl rand -hex 24)|; s|change-me|$(openssl rand -hex 12)|g" .env
sudo docker compose --profile localdb up -d --build
```

이 방법은 방화벽이나 SSH 설정을 건드리지 않습니다(봇 서버에 영향을 주지 않기 위해서입니다).

끝나면 `http://<서버 IP>/` 로 접속합니다. 이 방식의 계정은 브라우저 쿠키로 구분됩니다.

## 게임 버전 바꾸기

저장소의 `docker-compose.yml`에서 `args`(본체 주소·해시·덮어쓸 폴더)를 고쳐 올린 뒤:

```
SERVERS="<api-2 주소> <api-1 주소>" BRANCH=claude/upload-capacity-limit-73zpqg bash server/scripts/deploy.sh
```

한 대씩 바꾸므로 플레이어는 끊기지 않습니다. GitHub Actions를 쓰려면 저장소 Secrets에 `DEPLOY_SSH_KEY`, `DEPLOY_SERVERS`를 넣고 `main` 브랜치에 합치면 됩니다.

### 저절로 받아 가게 하기

서버가 5분마다 이 브랜치를 확인해서, 새로 올라온 것이 있으면 받아서 다시 만들고 재시작합니다. 서버마다 한 번만:

```
cd ~/game && git pull && cd server && sudo docker compose up -d --build
sudo bash scripts/auto-update.sh --install
```

- 새 버전을 만들다 실패하면 돌아가던 게임은 그대로 두고 이전 상태로 되돌립니다.
- 기록: `/var/log/nebula-auto-update.log` · 끄기: `sudo bash scripts/auto-update.sh --uninstall`
- 이 브랜치에 올릴 수 있는 사람이 곧 서버에 올릴 수 있는 사람이 됩니다.

## 부하 시험

시험용 서버(`AUTH_MODE=guest`)에만 돌립니다. 실제 플레이어 데이터가 있는 DB에는 돌리지 않습니다.

```
# k6 (가이드 10장): 가상 플레이어 1만 명, 30초마다 저장과 순위표 조회, 10분
k6 run -e URL=https://<시험 주소> -e PLAYERS=10000 -e MINUTES=10 server/loadtest/k6-players.js

# k6 없이 Node만으로
node server/loadtest/node-load.mjs <게임 폴더> --url http://<시험 주소> --players 3000 --interval 15 --seconds 60
```

95%가 200ms 안에 응답하고 실패가 없으면 통과입니다.

## 보안

2026년 12월 출시 전 점검에서 넣은 것들입니다. 설정은 모두 `.env`에서 하고, 각 줄의 뜻은 `.env.example`에 적혀 있습니다.

### 서버가 스스로 하는 것

- **신원**: 게임 서버 모듈은 요청 헤더 하나(`oai-authenticated-user-id`)로 플레이어를 구분합니다. 이 헤더는 실행기만 채웁니다. 클라이언트가 보낸 값은 Caddy와 실행기에서 두 번 버립니다.
- **Firebase 토큰**: 서명·대상·발급자·만료·발급 시각을 확인합니다. 시간이 숫자가 아니거나, 수명이 1시간을 넘거나, 4KB를 넘는 토큰은 거부합니다. Google이 키를 바꾸면 재시작 없이 따라갑니다. `FIREBASE_CERTS_URL`(시험용 키 주소)은 운영 이미지에서 켜지지 않습니다.
- **요청 한도**: 플레이어 한 명(`RATE_*`), 주소 하나(`RATE_IP_*`), 주소 하나가 한 시간에 만드는 게스트 계정 수(`GUEST_PER_HOUR`). 한 서버의 모든 프로세스가 같은 숫자를 봅니다. 서버 두 대를 합친 한도는 Cloudflare 규칙(설치 6번)이 맡습니다.
- **크기와 시간**: 요청 본문 1MB(Caddy 2MB), 헤더 16KB, 헤더 15초·요청 전체 30초, DB 문장 20초.
- **다른 사이트에서 온 쓰기 요청 거부**: `Origin`/`Sec-Fetch-Site`가 게임 주소가 아니면 403.
- **페이지 보안 헤더**: CSP(다른 사이트의 스크립트·프레임·연결 차단, 다른 사이트가 게임을 프레임에 넣지 못함), `nosniff`, `Referrer-Policy`, `Permissions-Policy`, https일 때 HSTS.
- **개발용 파일 비공개**: `_`로 시작하는 시험 페이지, 검토용 표·영상, Unity 프로젝트 압축 파일, `.map`·`.sql`·`.zip` 등은 404입니다. 시험 서버에서 보려면 `INTERNAL_FILES=serve`.
- **`/health`**: `{"ok":true}`만 답합니다(설정을 드러내지 않음).
- **컨테이너**: 게임 서버는 쓰기 금지 파일 시스템, 권한 없음(root 아님, capability 0개). DB와 Redis는 포트를 밖으로 열지 않고, 비밀번호 없이는 켜지지 않습니다.
- **설정 실수 막기**: `GUEST_SECRET`이 짧거나 예시값일 때, Firebase 모드인데 `PUBLIC_ORIGIN`이 https가 아닐 때, 외부 DB 주소에 예시 비밀번호(`change-me`)가 남아 있을 때는 서버가 켜지지 않고 이유를 로그에 적습니다.

### 출시 전에 직접 해야 하는 일

1. `.env`: `AUTH_MODE=firebase`, `PUBLIC_ORIGIN=https://<게임 도메인>`, 실제 비밀번호. `AUTH_MODE=guest`는 주소를 아는 누구나 계정을 만들 수 있는 **시험용**입니다.
2. DB 연결 검증(아래 "DB 연결 검증").
3. Lightsail 방화벽: SSH(22)는 내 IP만. DB는 퍼블릭 모드 OFF.
4. Cloudflare: SSL 모드 Full(strict), Always Use HTTPS, 레이트 리밋 규칙(설치 6번).
5. Firebase 콘솔: 승인된 도메인에 게임 도메인만 남기기(`localhost` 삭제), Google·익명 로그인만 켜기. 그 뒤 **실제 도메인에서 로그인이 되는지** 확인합니다. 이 서버의 로그인 화면은 실제 Firebase 프로젝트로 시험한 적이 없습니다. CSP 때문에 로그인 창이 막히면 `CSP_MODE=report`로 바꾸고 브라우저 콘솔의 차단 기록을 알려 주세요.
6. 백업: S3 버킷 암호화·버저닝 켜기, `BACKUP_PASSPHRASE_FILE` 설정(파일 사본은 서버 밖에 보관), **복원 연습 한 번**(아래).
7. GitHub: 배포 브랜치 보호(직접 푸시 금지, 2단계 인증). `auto-update.sh`를 쓰면 그 브랜치에 올릴 수 있는 사람이 곧 서버를 바꿀 수 있는 사람입니다. Actions 배포를 쓰면 `DEPLOY_KNOWN_HOSTS` 시크릿 추가.
8. 운영 안내 페이지(`operating-info.html`)에 운영자 연락처, 개인정보 보관 기간, 계정 삭제 요청 방법 적기.

### 계정 관리 명령

서버 한 대에서 실행합니다. `<owner>`는 서버가 쓰는 계정 번호(`fb:...` 또는 `guest:...`)이고 `find`가 알려 줍니다.

```
docker compose exec api node account.mjs find <닉네임>
docker compose exec api node account.mjs show <owner>            # 요약
docker compose exec api node account.mjs export <owner>          # 저장된 것 전부(JSON) - 본인 정보 열람 요청
docker compose exec api node account.mjs ban <owner> <사유>      # 1분 안에 모든 요청이 403
docker compose exec api node account.mjs unban <owner>
docker compose exec api node account.mjs saves <owner>           # 보관 중인 저장 목록
docker compose exec api node account.mjs restore-save <owner> <revision> --yes
docker compose exec api node account.mjs delete <owner> --yes    # 계정과 그 계정이 쓴 것 전부 삭제
```

- 저장은 최근 5개와, 최근 3일의 날짜별 마지막 저장이 보관됩니다. 계정을 도용당해 저장이 덮였을 때 `restore-save`로 되돌립니다(플레이어는 게임을 닫은 상태여야 합니다).
- `delete`는 Firebase 쪽 로그인 계정은 지우지 않습니다. Firebase 콘솔 → Authentication에서 같은 사용자 ID를 따로 지웁니다. 백업 파일에는 보관 기간(30일)이 끝날 때까지 남습니다.
- Firebase에서 사용자를 정지해도 이미 받은 토큰은 최대 1시간 유효합니다. 바로 막으려면 `ban`을 같이 씁니다.

### 플레이 보고서 (분석)

```
docker compose exec api node stats.mjs           # 보고서
docker compose exec api node stats.mjs --json    # 같은 숫자를 JSON으로
```

- 새로 기록하는 것은 없습니다. 서버가 규칙 때문에 이미 남기는 기록(날짜별 접속 400일, 날짜별 플레이 시간 40일, 저장본)만 읽고, 아무것도 바꾸지 않습니다.
- 나오는 것: 오늘·어제·7일 평균 접속, 새로 시작한 수, 시작한 날로부터 1·3·7·14·30일 뒤 재방문 비율(날짜별 표 포함), 들어온 날 하루 평균 플레이 시간,
  3일 넘게 안 들어온 사람과 지금 하는 사람의 최고 스테이지 분포, 멈춘 사람이 붙잡혀 있던 메인 퀘스트, 직업 분포.
- 합계만 나오고 계정 번호·닉네임·주소는 나오지 않습니다.
- 접속 기록이 생기기 전부터 있던 계정은 시작한 날을 알 수 없어 '새로 시작'과 재방문 비율에서 빠집니다.
- 메인 퀘스트 이름 목록은 게임의 `Q`(web/game/game-core.js)와 같아야 합니다. 퀘스트를 바꾸면 `host/stats.mjs`의 `MAIN_QUESTS`도 고치고 `test/stats.test.mjs <게임 폴더>`로 확인합니다.

### 백업 복원 연습

```
docker compose exec postgres psql -U game_app -d game -c "CREATE DATABASE restore_check TEMPLATE template0 LC_COLLATE 'C'"
scripts/restore-db.sh <덤프 파일 또는 s3://버킷/db/파일> "postgres://game_app:<비밀번호>@postgres:5432/restore_check"
docker compose exec postgres psql -U game_app -d game -c "DROP DATABASE restore_check"
```

관리형 DB를 쓸 때는 주소만 바꿉니다. 스크립트는 `.env`의 운영 DB와, 이미 테이블이 있는 DB에는 쓰지 않습니다. 끝나면 플레이어 수·저장 수·가장 최근 저장 시각을 보여 줍니다.

### DB 연결 검증

`sslmode=require`는 암호화만 하고 상대가 진짜 DB인지는 확인하지 않습니다. 확인하려면:

```
mkdir -p ~/game/server/certs && curl -fsSL https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o ~/game/server/certs/global-bundle.pem
```

`.env`에서 `DATABASE_URL`의 끝을 `?sslmode=verify-full`로, `DB_CA_FILE=/app/certs/global-bundle.pem`으로 바꾸고 `docker compose up -d`. 연결이 안 되면 로그에 인증서 오류가 나오고, `require`로 되돌리면 이전처럼 돕니다.

### 로그에 "Limits per address are off"가 보일 때

Caddy가 플레이어의 주소를 넘겨받지 못하고 있다는 뜻입니다(모든 요청이 로드밸런서 주소로 보임). 주소별 한도만 꺼지고 플레이어별 한도는 그대로입니다. Caddy는 사설 주소(로드밸런서)와 Cloudflare 대역이 알려 주는 주소만 믿습니다. 앞에 다른 프록시를 두었다면 `.env`에 `TRUSTED_PROXIES="private_ranges <그 프록시의 대역>"`을 넣습니다. 부하 시험은 한 주소에서 많은 요청이 나오므로 시험 서버의 `RATE_IP_*`와 `GUEST_PER_HOUR`를 크게 올리고 돌립니다.

### 결제를 붙이기 전에 반드시 만들 것

지금 게임의 상점 결제 버튼은 "결제 연결 준비 중" 안내만 띄우고, 서버에는 결제 경로가 없습니다. 유료 상품을 팔기 전에 아래가 **전부** 있어야 합니다.

1. 영수증 검증을 서버에서: Google Play Developer API(구매 토큰), 웹 결제라면 결제사의 서버 간 확인. 클라이언트가 "결제했다"고 보내는 값은 믿지 않습니다.
2. 결제사 웹훅의 서명 확인과, 같은 구매를 두 번 지급하지 않는 장치(구매 토큰/주문 번호에 유일 제약을 둔 테이블, 지급과 기록을 한 트랜잭션으로).
3. 구매를 계정에 묶기(`obfuscatedAccountId`에 계정 번호), 다른 계정의 영수증 재사용 거부.
4. 지급은 서버의 저장 기록에만 반영(지금의 보상 수령 경로와 같은 방식), 지급 내역 로그(누가·무엇을·언제·주문 번호).
5. 환불·취소 통지 처리(지급 회수 또는 계정 표시), 소모성 상품의 `consume`/`acknowledge`.
6. 결제 키·웹훅 비밀값은 `.env`에만. 저장소와 클라이언트에 넣지 않습니다.
7. 법적 표시: 사업자 정보, 청약철회·환불 규정, 미성년자 결제 안내, 확률형 아이템 확률 공개.
8. 시험 결제(샌드박스)로 정상·중복·위조·환불 네 경우를 확인하는 자동 시험.

### 보안 시험 돌리기

```
node server/test/auth.test.mjs                               # 로그인 검증
node server/test/host.test.mjs <게임 폴더>                   # 실행기를 띄워 헤더·한도·비공개 파일·신원 위조를 확인
PG_ADMIN=postgres://... node server/test/account.test.mjs    # 계정 관리 명령(Postgres 필요)
PG_ADMIN=postgres://... node server/test/stats.test.mjs <게임 폴더>   # 플레이 보고서(Postgres 필요)
```

게임 쪽 시험은 게임 폴더의 `tests/security-api.mjs`입니다.

### 코드로 막을 수 없어 알고 있어야 하는 것

- 서버 두 대를 합친 한도는 Cloudflare 규칙에 달려 있습니다. 서버 한 대의 한도는 그 서버 안에서만 셉니다.
- 게임의 화면은 인라인 스크립트를 많이 써서 CSP가 `'unsafe-inline'`을 허용합니다. 다른 사이트의 스크립트는 막지만, 게임 화면에 플레이어가 쓴 글이 태그로 들어가는 버그가 생기면 CSP가 막아 주지 못합니다. 그래서 이름·채팅·공지를 그리는 코드는 항상 `safeText`를 거쳐야 합니다.
- 익명 로그인 계정은 Firebase가 주소당 생성 수를 제한합니다(Firebase 콘솔의 할당량). 실행기는 Firebase 계정 생성을 세지 않습니다.
- 금칙어 목록은 명백한 욕설 몇 개뿐입니다. 신고(`chat_reports`)를 보는 사람이 필요합니다.

## 서버의 SQL을 고쳤을 때

게임의 `dist/server/*.js` 안 SQL이 바뀌면 `test/README.md`의 순서로 Postgres 비교 시험을 다시 돌립니다. "differences: 0"이 나와야 합니다. 이 시험이 SQLite와 Postgres의 차이(정렬에서 NULL의 위치, 참/거짓 값, `INSERT OR IGNORE` 등)를 잡아 줍니다.
