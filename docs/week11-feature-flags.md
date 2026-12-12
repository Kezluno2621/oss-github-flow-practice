# 11주차 Feature Flags 및 점진적 배포

목표는 계산기 기능을 사용자 단위로 점진적으로 공개하고 UI 실험에서 노출과 계산 결과를 측정하는 것이다. 1~10주차 계산기, npm 배포, Docker/GHCR, Dependabot, 보안 검사 및 Vercel 헬스체크를 유지한다.

```mermaid
flowchart LR
    B["브라우저: 익명 ID, UI, 데모"] --> F["Vercel /api/flags"]
    B --> C["Vercel /api/calculate"]
    B --> E["Vercel /api/events"]
    F --> R["설정 및 결정적 버킷"]
    C --> R
    E --> R
    E --> L["Runtime Logs"]
    G["GitHub Actions"] --> H["격리 HTTP Canary 및 롤백"]
    G --> J["가상 이벤트 및 집계 Artifact"]
```

## 플래그와 환경별 설정

| 플래그 | 기능 | Development / Preview | Production 기본값 |
|---|---|---|---|
| `FF_CALC_HISTORY` | 브라우저에 최근 결과 8개 저장 및 삭제 | 100% | 100% |
| `FF_ADVANCED_OPERATIONS` | 제곱과 나머지. Vercel API에서도 사용자별 검사 | 100% | 10% |
| `FF_NEW_CALCULATOR_UI` | UI 실험 참여를 허용 | 100% | 100% |

평가 순서는 환경 확인 → ON/OFF와 비율 유효성 검사 → 대상 우선 적용 → 해당 플래그의 해시 버킷 비교다. 익명 ID가 없거나 설정·비율이 잘못된 경우 플래그를 끈다. 명시적 `false`는 대상 지정보다 우선한다. 서버는 `VERCEL_ENV`를 사용하고 로컬에서는 `FF_ENV`를 사용할 수 있다. 기본 사칙연산은 ID 없이도 계속 사용할 수 있다.

Vercel **Project Settings → Environment Variables**에서 Development, Preview, Production별로 다음 값을 설정할 수 있다.

- 각 플래그 이름의 값은 `true` 또는 `false`.
- `<플래그>_PERCENT`는 0~100의 정수.
- `<플래그>_TARGETS`는 소문자 익명 UUID 또는 `group:beta` 같은 그룹을 쉼표로 구분.
- `FF_GROUPS`는 그룹명과 익명 UUID 배열을 연결한 JSON 객체. 예시 `{"beta":["00000000-0000-4000-8000-000000000002"]}`.

환경 변수 변경은 새 Vercel 배포에 적용된다. 비율 기본값을 저장한 Git 설정 파일의 변경도 새 배포가 필요하다. 일반 사용자는 공개 API로 자신의 평가 결과를 읽을 수 있다. 운영 설정을 쓰는 공개 엔드포인트는 없다. 이 임의 익명 ID는 기능 실험용이며 접근 권한이나 인증을 나타내지 않는다. [평가 코드](../server/week11-flags.mjs) · [해시·확장 연산](../shared/week11.mjs) · [서버 연산 게이트](../server/week11-api.mjs) · [Vercel 환경 변수](https://vercel.com/docs/environment-variables/managing-environment-variables)

## A/B 실험 및 UI

브라우저가 생성한 UUID를 localStorage에 보관한다. UI 플래그를 통과한 사용자에게만 실험 `calculator-ui-v1`을 평가한다. `experiment` 목적·실험 ID·사용자 ID 해시의 하위 50%를 A, 나머지를 B에 할당한다. 게이트가 꺼진 사용자에게는 기존 A를 표시하고 실험 노출을 기록하지 않는다. Canary는 별도의 `feature-rollout` 목적과 플래그 이름을 사용한다. Canary 비율을 높여도 이미 참여한 사용자의 A/B 할당은 바뀌지 않는다.

| Variant A · 기존 UI | Variant B · 개선 UI |
|---|---|
| [A 화면](evidence/week11/variant-A.png) | [B 화면](evidence/week11/variant-B.png) |

가상 사용자 10,000명에서 A 5,029명, B 4,971명을 확인했다. 두 Variant 모두 Chrome에서 새로고침 전후에 할당이 유지됐다. 데모 비율 1·10·50·100%는 현재 브라우저의 별도 데모로 적용된다. 데모는 브라우저 연산을 사용하고 실험 이벤트와 운영 계산 기록에 반영되지 않는다. [화면 코드](../frontend/src/week11-ui.mjs) · [Variant 스타일](../frontend/src/styles.css) · [브라우저 검사](../scripts/week11-browser.mjs)

## 이벤트 및 실험 집계

`POST /api/events`는 `experiment_exposure`, `calculation_started`, `calculation_success`, `calculation_error`, `feature_used`를 수집한다. 로그에 `timestamp`, `event_id`, `anonymous_user_id`, `experiment_id`, `variant`, `event_type`, `environment`, `feature_flag`, `status`를 기록한다. 시간과 플래그·실험·환경 값은 서버에서 계산한다. 피연산자, 결과, 사용자 프로필, 인증 헤더는 보내거나 실험 로그에 저장하지 않는다.

이벤트 본문은 4 KiB로 제한하며, 동일 Origin 및 교차 사이트 요청 여부, JSON 필드, UUID, 이벤트·상태·플래그 조합을 검사한다. 이는 기본 요청 검증이며 인증이나 분산 요청 한도 기능은 아니다. 브라우저는 사용자·실험·Variant별로 localStorage에 노출 전송을 표시한다. 저장소를 삭제하거나 여러 탭에서 동시에 전송하면 중복될 수 있어 집계 시 이벤트 ID와 노출 키를 다시 중복 제거한다. 서버리스 파일/메모리를 영구 저장소로 사용하지 않는다.

집계의 성공률과 오류율 분모는 `success + errors`다. 가상 사용자 100명의 예제 로그에서 A는 노출 45건·성공 39건·오류 6건, B는 노출 55건·성공 46건·오류 9건이었다. 수치는 스크립트가 생성한 데이터이며 실제 사용자의 행동이나 통계적 유의성을 보여주지 않는다. [생성한 JSONL](evidence/week11/synthetic-events.jsonl) · [집계 결과](evidence/week11/distribution.json) · [집계 스크립트](../scripts/week11-summary.mjs) · [이벤트 검증](../server/week11-events.mjs)

## Canary 롤아웃 및 자동 롤백

[버전 관리 설정](../server/week11-rollout.json)은 단계 1→10→50→100, 이전 정상 값 1%, 현재 운영 기본값 10%를 담는다. 실제 Production에서 10%의 사용자 기반 평가를 검증했다. 나머지 비율과 장애는 임시 설정 파일을 읽는 격리된 로컬 HTTP 앱에서 검증했다. 인프라의 배포 리비전 사이로 트래픽을 분할하지 않았다.

| 목표 | 가상 활성 사용자 / 10,000명 | 관측 비율 |
|---|---:|---:|
| 1% | 112 | 1.12% |
| 10% | 1,034 | 10.34% |
| 50% | 4,950 | 49.50% |
| 100% | 10,000 | 100% |

동일 버킷으로 비교해 각 활성 집합에 이전 단계 사용자가 모두 포함되는지 확인했다. 정상 시나리오는 모든 단계에서 기존 `/api/health`, 덧셈, 활성 사용자의 제곱, 제한된 사용자의 403 및 나머지 0의 422를 검사했다. 장애 시나리오는 50%에서 격리 서버의 헬스체크에 503을 주입했다. 100% 진행을 중단하고 이전 정상 값 10%와 이전 설정 필드를 복원한 뒤 헬스체크와 계산 검사에 다시 통과했다. 상태 파일은 검증 후 제거한다. JSON 증빙과 실행 요약은 그대로 남기고 복원 실패 시 워크플로우가 실패하며 수동 복구 안내를 기록한다.

Canary Actions는 저장소 내 공통 concurrency 그룹으로 동시에 한 실행만 진행한다. Production에서 장애를 주입하거나 50%·100%로 승격하지 않았다. 운영에서 설정 복원이 필요하면 코드 설정을 되돌려 새 배포를 생성하거나 직전 정상 Production으로 롤백한 뒤 10주차 공개 헬스체크를 수동 실행한다. 해당 운영 복구 절차는 이번 실습에서 실행하지 않았다. [격리 검증 코드](../scripts/week11-canary.mjs) · [롤백 JSON](evidence/week11/canary-verification.json) · [GitHub Actions 동시 실행 제어](https://docs.github.com/en/actions/concepts/workflows-and-actions/concurrency)

## 배포 및 제출 증빙

- Production의 10% 기본값에서 대상과 비대상 테스트 ID를 각각 확인했다. 대상의 제곱은 64, 나머지는 2를 반환했고 비대상 제곱은 `403 FEATURE_DISABLED`, 0으로 나눈 나머지는 `422 DIVIDE_BY_ZERO`였다. Chrome 비로그인 세션에서 A/B 새로고침 유지, 기본 계산과 데모 제곱을 모두 확인했다.
- 테스트 이벤트 5종의 HTTP 200과 Runtime Logs의 동일 이벤트 ID 및 `environment: production`을 대조했다. 허용되지 않은 본문 필드는 400, 교차 Origin은 403이었다. [Production Runtime Logs](https://vercel.com/kezluno/oss-github-flow-practice/logs) · [기존 공개 헬스체크 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48991311294)
- [Production](https://oss-github-flow-practice.vercel.app/) · [Preview](https://oss-github-flow-practice-git-week11-feature-flags-kezluno.vercel.app/) · [구현 PR #19](https://github.com/Kezluno2621/oss-github-flow-practice/pull/19). 로그인된 Preview에서 제곱 결과 64와 기록을 확인했다.
- [구현 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/df67c67) · [Production 구현 병합](https://github.com/Kezluno2621/oss-github-flow-practice/commit/f497527)
- [기능·브라우저 CI](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48980014108) · [Canary·롤백 CI](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48980014112) · [JSONL/JSON Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48980014112/artifacts/16619416673)
- Python 9개, npm 5개, 기존 HTTP API 7개, 기존 Vercel Functions 5개, 신규 테스트 6개, 프런트엔드 빌드와 Chrome 테스트가 통과했다.
- [Production 요청 증빙](evidence/week11/runtime-probe.json)과 가상 증빙을 별도로 보관한다. Production 증빙은 통제된 테스트 요청의 결과이며 익명 사용자 헤더 값이나 계산 본문을 포함하지 않는다.
- Vercel Hobby Runtime Logs는 1시간만 보존한다. 유료 서비스나 별도 로그 저장소를 사용하지 않았다. [Vercel Runtime Logs](https://vercel.com/docs/logs/runtime) · [Vercel Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js)
