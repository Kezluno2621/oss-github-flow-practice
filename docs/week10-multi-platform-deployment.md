# 10주차 멀티 플랫폼 배포 자동화

## 최종 보완 · Vercel Functions

### 배포 구조

기존 Vercel Hobby 프로젝트가 정적 프런트엔드와 Node.js Functions를 같은 Production 도메인에 배포한다. Vercel 설정에서 Root Directory가 저장소 루트인 것을 확인했다. 루트의 `vercel.json`은 `npm --prefix frontend run build`와 출력 경로 `frontend/dist`를 지정하며, Vercel은 루트 `api/`의 핸들러를 배포한다.

```mermaid
flowchart LR
    G["GitHub PR / main"] --> V["기존 Vercel Git Integration"]
    V --> W["정적 웹 계산기"]
    V --> F["Node.js Vercel Functions"]
    W -->|"동일 도메인 POST /api/calculate"| F
    C["공용 js/calculator.js"] --> W
    C --> D["공용 server/calculate.js"]
    D --> F
    D --> H["Docker API / GHCR"]
    A["GitHub Actions 공개 검사"] --> W
    A --> F
    F --> O["Vercel Runtime Logs / Observability"]
```

서버리스 모드가 기본이며, 사용자가 계산 방식에서 브라우저를 선택하면 로컬 모듈로 계산한다. API 모드에서 요청이 실패하면 오류와 빈 결과를 표시한다. 기존 Docker/Cloud Run용 API 및 외부 API 환경 변수 지원은 유지한다. 현재 Production에서는 외부 API 변수 없이 동일 도메인으로 서버리스 함수를 호출한다. Cloud Run은 비용 승인과 Google Cloud 프로젝트 설정이 없어 배포하지 않았으며, 같은 Vercel Hobby 프로젝트의 Functions로 실제 서버리스 배포와 헬스체크 및 모니터링을 검증했다.

### 공개 URL과 실행 결과

| 대상 | URL | 2026-12-12 검증 |
|---|---|---|
| Production 프런트엔드 | [공개 계산기](https://oss-github-flow-practice.vercel.app/) | 비로그인 HTTP 200 |
| Preview | [보완 PR Preview](https://oss-github-flow-practice-git-week10-vercel-serverless-kezluno.vercel.app/) | Ready, 로그인된 세션에서 서버리스 모드 `8 × 2 = 16` 확인 |
| 헬스체크 | [GET /api/health](https://oss-github-flow-practice.vercel.app/api/health) | HTTP 200, `{"status":"ok"}` |
| 버전 | [GET /api/version](https://oss-github-flow-practice.vercel.app/api/version) | HTTP 200, `1.0.1` 및 배포 커밋 SHA |
| 계산 | [POST /api/calculate](https://oss-github-flow-practice.vercel.app/api/calculate) | 사칙연산 200, 잘못된 피연산자 400, 0으로 나누기 422 |

Chrome DevTools의 Network 이벤트에서 공개 계산기가 동일 도메인의 `POST /api/calculate`를 호출하는 것을 확인했다. `8`과 `2`의 덧셈·뺄셈·곱셈·나눗셈 응답은 각각 `10`, `6`, `16`, `4`였다. 통제된 503 응답을 브라우저에 주입해 오류 표시와 브라우저 모드의 명시적 전환도 검증했다.

- [보완 PR #17](https://github.com/Kezluno2621/oss-github-flow-practice/pull/17) · [Vercel Preview Ready](https://github.com/Kezluno2621/oss-github-flow-practice/pull/17#issuecomment-7652117910) · [Vercel Production 배포](https://vercel.com/kezluno/oss-github-flow-practice/CfseTeP8PeRgZpwT4nErtmSTYerx)
- 로컬 Python 9개, npm 5개, Docker API 7개, 서버리스 함수 5개 테스트 및 프런트엔드 빌드 통과. [PR 서버리스 검사](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48978136344) · [PR 기존 CI 및 컨테이너 검사](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48978136374)
- [함수 구현 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/0d4704c) · [헬스체크 워크플로우 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/35f9948) · [Production 병합 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/b4a5481)
- 기존 Docker 빌드·푸시 전략과 SHA 태그를 유지했다. 보완 병합 후 [GHCR 빌드·스모크 테스트·푸시](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48978203518)가 다시 성공했다. 기존 공개 GHCR 이미지 및 로컬 실행 세부 증빙은 아래 실행 증빙 항목에 있다.

### Runtime Logs 및 Hobby Observability

정상·오류 요청을 직접 실행하고, 응답의 `X-Request-Id`와 Vercel Runtime Logs의 JSON을 대조했다. 로그에는 경로, 메서드, HTTP 상태, 함수 처리 시간, 오류 코드와 서버가 생성한 요청 ID를 남긴다. 애플리케이션 로그에는 피연산자, 본문, 쿼리, 인증 헤더를 기록하지 않는다.

| Production 요청 | 상태 및 코드 | Runtime Logs에 표시된 요청 ID |
|---|---|---|
| `GET /api/health` | 200 | `cf630c11-e2ab-45fc-8725-f5a0e12c0527` |
| `POST /api/calculate` 정상 | 200 | `5dbf4ce1-deae-44f1-ad90-1c34503372e9` |
| `POST /api/calculate` 잘못된 피연산자 | 400 · `INVALID_OPERANDS` | `892254fd-87fe-40c8-9bea-a7db4fe63e52` |
| `POST /api/calculate` 0으로 나누기 | 422 · `DIVIDE_BY_ZERO` | `4ca5eed3-7a8d-462c-89ee-1ee44030dd4c` |

2026-12-12 22:11경(한국 시간) Hobby 프로젝트의 **Observability → Functions → Production → Last 12 hours**에서 호출 20회, 플랫폼 Error Rate 0%, Timeout 0%, P75 TTFB 211ms를 확인했다. `/api/calculate`는 호출 16회, P75 Duration 190ms였다. `/api/health`와 `/api/version`은 각각 2회, P75 Duration 50ms였다. 이 수치는 당시 화면의 집계이며, 의도적으로 발생시킨 400·422는 4XX 분류와 Runtime Logs에서 확인했다. [Runtime Logs](https://vercel.com/kezluno/oss-github-flow-practice/logs) · [Functions Observability](https://vercel.com/kezluno/oss-github-flow-practice/observability/vercel-functions)

Hobby Runtime Logs 보존 기간은 1시간이다. 대시보드는 Observability Plus의 맞춤 알림·쿼리와 장기 보존에 업그레이드가 필요함을 표시했다. 유료 알림, Log Drains 또는 결제 설정을 활성화하지 않았다. [Runtime Logs 제한](https://vercel.com/docs/logs/runtime) · [Hobby 요금제](https://vercel.com/docs/plans/hobby) · [Observability Insights](https://vercel.com/docs/observability/insights)

### 공개 자동 검사 및 롤백

GitHub Actions는 `main` 푸시, 매일 오전 9시(한국 시간) 예약, 수동 요청에서 공개 프런트엔드와 API를 검사한다. 푸시 실행에서는 배포된 SHA를 확인하며 최대 24회 시도한다. 예약·수동 실행은 최대 5회 시도한다. 요청별 타임아웃은 8초, 재시도 간격은 10초다. 최종 실패는 작업 실패와 실행 요약에 남는다. 자동·수동 실측은 성공했으며 첫 예약 실행은 검증 시점에 도래하지 않았다. [main 자동 검사](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48978203401) · [수동 검사](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48978273979)

장애 시 Vercel 프로젝트의 **Instant Rollback**에서 직전 Production 배포를 복원할 수 있다. 롤백 중에는 Production 도메인 자동 할당이 중단된다. Git에서 잘못된 변경을 되돌린 뒤 **Undo Rollback**에서 정상 배포를 승격해 자동 할당을 재개하고 공개 검사를 수동 실행한다. 컨테이너 배포는 마지막 정상 GHCR 다이제스트를 사용한다. [Vercel 노드 런타임](https://vercel.com/docs/functions/runtimes/node-js) · [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)

## 기존 10주차 구현 및 Cloud Run 선택 배포

### 목표와 아키텍처

하나의 JavaScript 계산기 모듈을 Vercel 웹 계산기와 Cloud Run용 HTTP API에서 사용한다. PR은 테스트와 API 이미지 스모크 테스트를 수행한다. `main`은 같은 테스트를 통과한 뒤 GHCR에 이미지를 게시한다. Cloud Run 단계는 클라우드 담당자가 리소스와 권한을 준비하고 명시적으로 활성화했을 때 진행한다.

```mermaid
flowchart LR
    JS["공용 JavaScript 계산기"] --> UI["Vercel 정적 웹 계산기"]
    JS --> API["Node.js HTTP API"]
    UI -. "API 주소가 설정된 환경에서 HTTPS 요청" .-> CR["Cloud Run"]
    API --> CI["GitHub Actions 테스트 및 컨테이너 검증"]
    CI -->|"main"| GHCR["GitHub Container Registry"]
    GHCR -->|"WIF · 검증된 다이제스트"| GAR["Artifact Registry"]
    GAR -->|"검증 후 트래픽 전환"| CR
```

- `GET /health`는 `{"status":"ok"}`만 반환한다. `GET /api/version`은 소스의 패키지 버전을 반환한다.
- `POST /api/calculate`는 `{"operation":"multiply","a":7,"b":6}` 같은 JSON을 받아 `{"operation":"multiply","result":42}`를 반환한다. 연산은 `add`, `subtract`, `multiply`, `divide`다.
- 잘못된 입력은 400, 0으로 나누기 및 범위 초과 결과는 422, 본문 크기 제한은 413, 잘못된 미디어 유형은 415로 반환한다. 요청 로그에는 메서드, 라우트, 상태, 응답 시간, 오류 코드가 포함된다.
- 서버는 `0.0.0.0`의 `PORT`에서 수신한다. 기본 포트는 8080이다. `CORS_ORIGINS`에 쉼표로 구분한 정확한 브라우저 Origin을 설정한다. CORS는 브라우저 정책이며 공개 API의 인증을 대신하지 않는다.

## Vercel 설정

Vercel Hobby에서 GitHub 저장소를 연결한다. Root Directory는 `frontend`, Framework Preset은 `Other`, Production Branch는 `main`으로 설정하고 **Include source files outside of the Root Directory**를 켠다. 프로젝트의 Root Directory가 저장소 기본값이면 루트의 `vercel.json`이 `frontend` 빌드를 지정한다. Root Directory를 `frontend`로 지정한 프로젝트는 `frontend/vercel.json`을 사용한다. 브랜치 변경에는 Preview, `main` 변경에는 Production을 Git Integration에서 자동으로 생성한다.

최종 보완 후 `WEEK10_API_BASE_URL`을 생략한 Vercel 환경은 동일 도메인의 서버리스 API를 사용한다. Cloud Run 연결 후 Vercel의 Production 환경 변수에 해당 HTTPS Origin을 입력하고 재배포한다. 같은 환경의 프런트엔드 Origin을 Cloud Run의 `WEEK10_CORS_ORIGINS`와 `WEEK10_FRONTEND_ORIGIN`에 등록한다. Preview도 서버 계산을 사용할 경우 해당 Preview의 정확한 Origin을 허용 목록에 추가한다.

교수자 접근 검증에는 Vercel의 Production 도메인을 사용한다. Preview의 접근 권한은 Vercel 프로젝트 Deployment Protection 설정에 따라 달라질 수 있다.

## Docker, 이미지 태그 및 장애 대응

`server/Dockerfile`의 테스트 스테이지가 npm 계산기와 API 테스트를 실시한다. 최종 Alpine 기반 스테이지에는 실행에 필요한 소스와 패키지 메타데이터만 복사하고 `node` 사용자로 실행한다. 외부 런타임 패키지를 추가로 설치하지 않는다. `server/Dockerfile.dockerignore`가 서버 빌드 컨텍스트를 제한한다. 9주차의 루트 Dockerfile, 패키지 버전, 기존 태그 경로는 그대로 사용한다.

- API 이미지 경로는 `ghcr.io/kezluno2621/oss-github-flow-practice-api:sha-<전체 커밋 SHA>`다. 이미 있는 SHA 태그는 재사용하고 OCI revision 라벨과 레지스트리 다이제스트를 확인한다. 새 배포가 `latest`를 갱신하지 않는다.
- PR에서는 컨테이너 빌드와 HTTP/CORS 스모크 테스트까지만 실행한다. CI나 이미지 빌드가 실패하면 후속 게시를 실행하지 않는다. 레지스트리 푸시가 실패하면 Cloud Run으로 진행하지 않는다. Actions에서 해당 실패 작업을 재실행하고 SHA와 다이제스트를 확인한다.
- Cloud Run은 GAR에서 검증된 다이제스트를 사용한다. 새 리비전은 후보 태그 URL로 격리하고 `/health`, `/api/version`, 계산 API 및 CORS를 호출한다. 검증이 통과한 경우에만 새 리비전으로 트래픽을 전환한다. 전환 후 검증이 실패하면 이전 배분을 복원한다.
- 수동 롤백은 Cloud Run에서 마지막 정상 리비전에 트래픽을 돌린다. Docker만 사용하는 환경에서는 마지막 정상 다이제스트를 pull하고 기존 실행 설정으로 컨테이너를 교체한 뒤 `server/smoke.mjs`로 확인한다.

```sh
docker build --platform linux/amd64 --provenance=false -f server/Dockerfile -t week10-api:local .
docker run --rm --name week10-api -p 127.0.0.1:8080:8080 -e CORS_ORIGINS=http://127.0.0.1:4173 week10-api:local
# 별도 터미널
SMOKE_CORS_ORIGIN=http://127.0.0.1:4173 node server/smoke.mjs http://127.0.0.1:8080 1.0.1
docker inspect --format '{{.State.Health.Status}}' week10-api
```

## Google Cloud 설정과 활성화

이 실습에서는 로컬 Google Cloud CLI 로그인이나 기존 프로젝트 설정을 확인할 수 없었다. 비용 승인을 받은 프로젝트에서만 다음 작업을 수행한다. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 결제 계정을 연결할 권한과 기존 예산을 확인한 뒤 프로젝트 ID와 리전을 정한다. 결제 계정 연결 또는 서비스 비용 승인은 프로젝트 담당자가 처리한다.

1. 승인된 프로젝트에서 Cloud Run, Artifact Registry, IAM, IAM Credentials, Security Token Service API를 사용 설정한다. 리전의 Artifact Registry에 Docker 저장소를 만들고 불변 태그를 활성화한다.
2. 런타임용 서비스 계정과 배포용 서비스 계정을 분리한다. 런타임 계정은 애플리케이션이 Google API를 호출하지 않으므로 추가 역할이 필요 없다. 배포 계정은 대상 GAR 저장소의 `roles/artifactregistry.writer`, 대상 Cloud Run 서비스의 `roles/run.developer`, 런타임 계정에 대한 `roles/iam.serviceAccountUser`를 받는다. 같은 프로젝트에 GAR와 Cloud Run을 두어 기본 Cloud Run 서비스 에이전트 권한을 사용한다.
3. 프로젝트 담당자가 첫 Cloud Run 서비스를 준비한다. 이미 존재하는 서비스라면 현재 서비스 URL과 정상 트래픽 리비전을 확인한다. 신규 서비스는 승인 후 임시 공개 샘플 이미지로 부트스트랩할 수 있다. 배포 워크플로우에는 IAM 정책을 바꿀 권한이 없으므로 프로젝트 담당자가 API의 공개 호출을 설정한다. 조직 정책이 공개 호출을 막는 경우 인증 접근을 설계한 뒤 배포한다.
4. GitHub OIDC WIF 풀과 공급자를 등록한다. GitHub 저장소 ID, 소유자 ID 및 `main`의 지정 워크플로우로 발급 조건을 제한한다. WIF principalSet에는 배포 계정을 가장할 수 있는 `roles/iam.workloadIdentityUser`만 부여한다. 장기 서비스 계정 키는 만들지 않는다.
5. GitHub **Settings → Secrets and variables → Actions → Variables**에 아래 값을 등록한다. Cloud Run을 배포할 준비가 끝나면 `WEEK10_CLOUD_RUN_ENABLED=true`를 마지막에 설정하고 `main`의 **Week 10 CI and deployment → Run workflow**를 실행한다.

아래 명령은 **비용 및 IAM 승인 후** Cloud Shell에서 입력한다. `PROJECT`, `REGION`은 승인된 값으로 바꾼다.

```sh
PROJECT='<project-id>'
REGION='<region>'
GAR='oss-week10'
SERVICE='oss-week10-calculator'
POOL='github-oss-week10'
PROVIDER='github'
DEPLOY="oss-week10-deploy@${PROJECT}.iam.gserviceaccount.com"
RUNTIME="oss-week10-runtime@${PROJECT}.iam.gserviceaccount.com"
REPO='Kezluno2621/oss-github-flow-practice'
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')

gcloud services enable run.googleapis.com artifactregistry.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project "$PROJECT"
gcloud artifacts repositories create "$GAR" --repository-format=docker --location="$REGION" --project="$PROJECT" --immutable-tags
gcloud iam service-accounts create oss-week10-deploy --project="$PROJECT"
gcloud iam service-accounts create oss-week10-runtime --project="$PROJECT"

# 신규 서비스의 첫 리비전만 부트스트랩
gcloud run deploy "$SERVICE" --project="$PROJECT" --region="$REGION" \
  --image=us-docker.pkg.dev/cloudrun/container/hello --service-account="$RUNTIME" \
  --allow-unauthenticated --min=0 --max=2

gcloud artifacts repositories add-iam-policy-binding "$GAR" --location="$REGION" --project="$PROJECT" \
  --member="serviceAccount:$DEPLOY" --role=roles/artifactregistry.writer
gcloud run services add-iam-policy-binding "$SERVICE" --region="$REGION" --project="$PROJECT" \
  --member="serviceAccount:$DEPLOY" --role=roles/run.developer
gcloud iam service-accounts add-iam-policy-binding "$RUNTIME" --project="$PROJECT" \
  --member="serviceAccount:$DEPLOY" --role=roles/iam.serviceAccountUser

gcloud iam workload-identity-pools create "$POOL" --location=global --project="$PROJECT"
gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
  --project="$PROJECT" --location=global --workload-identity-pool="$POOL" \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping='google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.repository_owner_id=assertion.repository_owner_id,attribute.ref=assertion.ref,attribute.job_workflow_ref=assertion.job_workflow_ref' \
  --attribute-condition="assertion.repository_id=='1453532503' && assertion.repository_owner_id=='144314311' && assertion.ref=='refs/heads/main' && assertion.job_workflow_ref=='$REPO/.github/workflows/week10-cloud-run.yml@refs/heads/main'"
gcloud iam service-accounts add-iam-policy-binding "$DEPLOY" --project="$PROJECT" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository_id/1453532503"
```

| GitHub Actions 변수 | 값 |
|---|---|
| `WEEK10_GCP_PROJECT`, `WEEK10_GCP_REGION`, `WEEK10_GAR_REPOSITORY`, `WEEK10_CLOUD_RUN_SERVICE` | 위의 프로젝트 ID, 리전, GAR, 서비스 이름 |
| `WEEK10_WIF_PROVIDER` | `projects/<project-number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>` |
| `WEEK10_DEPLOY_SERVICE_ACCOUNT`, `WEEK10_RUNTIME_SERVICE_ACCOUNT` | 각각 배포 및 런타임 계정 이메일 |
| `WEEK10_CORS_ORIGINS`, `WEEK10_FRONTEND_ORIGIN` | 허용할 HTTPS Origin 목록, 그중 스모크 테스트로 확인할 Production Origin |
| `WEEK10_CLOUD_RUN_ENABLED` | 리소스 및 비용 승인 후 `true` |

롤백 예시

```sh
gcloud run services update-traffic "$SERVICE" --project="$PROJECT" --region="$REGION" --to-revisions='<known-good-revision>=100'
```

## 헬스체크와 모니터링

이미지 내부 Docker 헬스체크와 별도로 Cloud Run에 `/health` HTTP startup/liveness probe를 지정했다. startup은 3초 간격과 실패 허용 10회, liveness는 30초 간격과 실패 허용 3회다. startup/liveness probe는 인스턴스가 실행될 때 동작한다. 최소 인스턴스 0, 최대 2, 요청 기반 과금을 전제로 설계했다. 스케일 제한이 전체 비용을 고정하는 것은 아니며, GAR 저장 용량, 로그 및 네트워크 사용량도 비용에 영향을 준다.

Cloud Run 배포가 끝나면 **Cloud Run → 서비스 → Logs**에서 `jsonPayload.event="http_request"`와 상태 코드를 조회한다. **Monitoring → Metrics Explorer**에서 Cloud Run Revision 리소스의 `run.googleapis.com/request_count` 및 `run.googleapis.com/request_latencies`를 확인하고, 오류율은 요청 수를 응답 코드 클래스별로 나누어 5xx 비율을 확인한다. 접근 권한은 조회자에게 Logs Viewer 및 Monitoring Viewer 역할로 부여한다.

Uptime check 및 알림 정책을 만들 때는 비용 승인 후 HTTPS `/health`, 알림 채널, 검증 요청 주기를 선택한다. 외부 주기 요청은 scale-to-zero 서비스에 추가 요청과 콜드 스타트를 발생시킬 수 있다. **Cloud Run 배포, 실제 Cloud Logging/Monitoring 데이터, uptime check 및 알림 전송은 미검증**이다. 이번 작업에서 GCP API, 결제, GAR 또는 Cloud Run 서비스는 활성화하지 않았다.

## 실행 증빙

- **Vercel Production** [공개 계산기](https://oss-github-flow-practice.vercel.app/) · [Production 배포 상세](https://vercel.com/kezluno/oss-github-flow-practice/JAg3P1KpyUjeXfJP3Ri8LEBubmuV). 로그인 정보가 없는 Chrome 세션에서 HTTP 200과 계산기 화면을 확인했다. 너비 390px에서 사칙연산 및 빈 입력·0 나누기 오류 처리를 검증했다.
- 로컬 Chrome의 1200px 브라우저 계산과 320px HTTP API 연동에서도 사칙연산 4개와 입력 오류 2개를 검증했다. 두 화면에서 가로 넘침이 없었다.
- [최신 구현 PR 검사](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48976410949)와 [main 자동 빌드·푸시](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48976485742)가 통과했다. 병합 커밋은 [715e9bc](https://github.com/Kezluno2621/oss-github-flow-practice/commit/715e9bc)다.
- [GHCR API 이미지](https://github.com/Kezluno2621/oss-github-flow-practice/pkgs/container/oss-github-flow-practice-api)는 `sha-715e9bcdfcc4e9c58a08c2ad1d42e2a8cebcd902`로 게시되었다. 다이제스트는 `sha256:92a750420a2ec5deb5cabcd394978eb1a04c0b0b99cc48550d4e8c40d6a8512e`다. 이 PC에서 해당 이미지를 pull하고 `/health`, 버전, 계산 결과 4, CORS와 422 오류 응답을 다시 확인했다.
- [main Cloud Run 단계](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48976485742)는 승인 변수 미설정으로 건너뛰었다. 최초 Production 배포에서는 브라우저 계산을 사용했다. 최종 보완 후 기본 동작은 위의 Vercel 서버리스 API다.
- [구현 PR #15](https://github.com/Kezluno2621/oss-github-flow-practice/pull/15) 및 [Vercel Preview 상태](https://github.com/Kezluno2621/oss-github-flow-practice/pull/15#issuecomment-7651854695)의 Ready를 확인했다. [PR Preview URL](https://oss-github-flow-practice-git-week10-multi-platfo-28ecc0-kezluno.vercel.app)은 비로그인 요청을 Vercel 로그인으로 보냈다.
- 로컬 Python 테스트 9개, npm 테스트 5개, API 테스트 7개 및 프런트엔드 빌드가 통과했다. [최초 PR 테스트와 컨테이너 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48976101655)에서도 통과했다.
- 구현 커밋은 [브라우저 계산기 및 API](https://github.com/Kezluno2621/oss-github-flow-practice/commit/5680585), [CI 및 배포 파이프라인](https://github.com/Kezluno2621/oss-github-flow-practice/commit/9d5e879)이다.
- 로컬 Docker에서 `/health` 200, `/api/version` 200 및 버전 `1.0.1`, CORS preflight 204, `8 ÷ 2` 결과 4와 0으로 나누기 422를 확인했다. Docker 상태는 `healthy`, 실행 계정은 `uid=1000(node)`, 로컬 이미지 크기는 244,133,997바이트였다.
- Cloud Run 서비스 URL 및 GAR 다이제스트는 승인된 환경에서 실행한 뒤 기록한다.
- [10주차 브랜치](https://github.com/Kezluno2621/oss-github-flow-practice/tree/week10-multi-platform-deployment)
- [10주차 CI와 배포](https://github.com/Kezluno2621/oss-github-flow-practice/actions/workflows/week10-ci.yml)

## 공식 문서

- [Vercel Git Integration](https://vercel.com/docs/git/vercel-for-github) · [루트 외부 소스 접근](https://vercel.com/docs/monorepos/monorepo-faq) · [Deployment Protection](https://vercel.com/docs/deployment-protection)
- [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry) · [Docker 멀티 스테이지](https://docs.docker.com/build/building/multi-stage/)
- [Google Cloud Workload Identity Federation](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines) · [GitHub Actions Google 인증](https://github.com/google-github-actions/auth)
- [Cloud Run 배포](https://cloud.google.com/run/docs/deploying) · [리비전 태그와 트래픽 롤백](https://cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration) · [HTTP probe](https://cloud.google.com/run/docs/configuring/healthchecks)
- [Cloud Run 로깅](https://cloud.google.com/run/docs/logging) · [모니터링](https://cloud.google.com/run/docs/monitoring) · [가격](https://cloud.google.com/run/pricing) · [Uptime check](https://cloud.google.com/monitoring/uptime-checks)
