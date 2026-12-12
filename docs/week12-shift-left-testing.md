# 12주차 Shift-Left 테스트 자동화

## 목표와 테스트 전략

강의 자료의 테스트 피라미드와 Test-First 절차를 적용했다. Jest에서 계산·기록 로직을 먼저 검증하고, HTTP와 Vercel 함수 계약을 통합 테스트로 확인하며, Chromium으로 사용자 여정 3개를 검사한다. 강의의 Todo 예제 대신 과제에서 지정한 계산기 기능 5개에 같은 Red–Green–Refactor 절차를 적용했다.

작업 전 11주차 `main`의 Python 9개, npm 5개, HTTP API 7개, Vercel Functions 5개, 11주차 6개 기존 테스트가 모두 통과했다. 기존 npm 명령과 배포 버전 1.0.1 및 태그를 유지했다. 테스트 도구는 개발 의존성이다.

## Jest 커버리지

| 측정 | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| 기능 변경 전 기준선 | 36.34% | 61.90% | 54.54% | 36.34% |
| 레거시 특성 테스트 이후, 구조 변경 전 | 98.23% | 97.14% | 100% | 98.23% |
| 레거시 구조 변경 직후 | 98.23% | 97.12% | 100% | 98.23% |
| 신규 기능 연결 이후 | **98.30%** | **97.30%** | **100%** | **98.30%** |

변경 전 기준선은 기존 코드에 Jest 기본 계약 테스트 2개를 실행해 측정했다. 기존 Node·Python 테스트는 별도로 실행했다. 이후 5개 기능의 계약과 레거시 HTTP·플래그·이벤트 테스트를 추가하여 동일한 V8 계측 방식으로 다시 측정했다. 측정 범위에는 순수 계산기, 공용 숫자·기록·실험 로직, HTTP·Vercel 진입점, 검증 및 이벤트 수집 코드가 포함된다. `collectCoverageFrom`으로 실행되지 않은 범위도 집계하며, UI DOM 연결은 Playwright 시나리오로 검증한다. Python, 테스트·빌드 도구와 운영 스크립트는 JS 단위 커버리지 집계 밖에 있다.

[Jest 설정](../jest.config.mjs) · [테스트](../tests/unit/) · [기준선 JSON](evidence/week12/baseline-coverage.json) · [레거시 전 JSON](evidence/week12/legacy-before.json) · [레거시 후 JSON](evidence/week12/legacy-after.json) · [최종 JSON](evidence/week12/final-coverage.json)

## TDD 요구사항 및 실행

| 기능 | 입력·출력 및 오류 조건 |
|---|---|
| 백분율 | 기준값 × 비율 ÷ 100. `80`의 `25%`는 `20`. 유한 숫자 필요, 결과 범위 초과는 오류. |
| 제곱근 | 첫 번째 숫자만 사용. `81`은 `9`, 음수는 도메인 오류. |
| 지정 자릿수 반올림 | 0~10 정수 자릿수. 중간값은 0에서 먼 쪽으로 반올림. `1.005, 2`는 `1.01`. |
| 기록 검색 | 기존 순서를 유지하며 연산 종류 또는 전체로 검색. 잘못된 레코드는 제외. |
| 기록 통계 | 현재 검색 결과의 건수·평균·최소·최대. 빈 기록은 건수 0과 값 없음. |

수치 연산 3개는 기존 `FF_ADVANCED_OPERATIONS`의 공개 범위를 사용하고, 기록 기능 2개는 `FF_CALC_HISTORY`를 사용한다. A/B 할당은 그대로 유지한다.

각 Red에서는 함수 모듈 로딩이 성공하고 미구현 함수의 타입이 `undefined`여서 어설션이 실패했다. 종료 코드는 모두 1이었다. Green은 같은 테스트에서 종료 코드 0, Refactor는 누적 Jest 및 기존 Node 회귀 테스트에서 종료 코드 0을 확인했다. 통계의 첫 Green 시도에서는 부동소수점 오차가 드러나 테스트 기대값을 그대로 유지하고 합산 경로를 수정했다.

| 기능 | Red | Green | Refactor |
|---|---|---|---|
| 백분율 | [537cb32](https://github.com/Kezluno2621/oss-github-flow-practice/commit/537cb32c510e538790ba1515996a1f31f0851e4c) · [실행 로그](evidence/week12/percentage-red.txt) | [f965f80](https://github.com/Kezluno2621/oss-github-flow-practice/commit/f965f80b91987030f331b37ca80a050c52919287) · [실행 로그](evidence/week12/percentage-green.txt) | [2c9abe1](https://github.com/Kezluno2621/oss-github-flow-practice/commit/2c9abe173d27eedeef3773110dc38379e639fb99) · [실행 로그](evidence/week12/percentage-refactor.txt) |
| 제곱근 | [be0fdc2](https://github.com/Kezluno2621/oss-github-flow-practice/commit/be0fdc2469569df4a1898ceb685004f9f32bef7f) · [실행 로그](evidence/week12/squareRoot-red.txt) | [1af855b](https://github.com/Kezluno2621/oss-github-flow-practice/commit/1af855bdfd0da9bd9ea91cd67b131fbd80d29dec) · [실행 로그](evidence/week12/squareRoot-green.txt) | [5c55786](https://github.com/Kezluno2621/oss-github-flow-practice/commit/5c55786942e58cc4671f5ba35caeba3494d44535) · [실행 로그](evidence/week12/squareRoot-refactor.txt) |
| 자릿수 반올림 | [c5cff35](https://github.com/Kezluno2621/oss-github-flow-practice/commit/c5cff35f50e1b1cc3741bd18719dd476e8d65378) · [실행 로그](evidence/week12/roundPrecision-red.txt) | [7e6444e](https://github.com/Kezluno2621/oss-github-flow-practice/commit/7e6444e72ec67815c80d849e18bb2b42062a1c52) · [실행 로그](evidence/week12/roundPrecision-green.txt) | [9fae438](https://github.com/Kezluno2621/oss-github-flow-practice/commit/9fae438c4175fed33de6b2071426b749edd792e9) · [실행 로그](evidence/week12/roundPrecision-refactor.txt) |
| 기록 검색 | [8759d5f](https://github.com/Kezluno2621/oss-github-flow-practice/commit/8759d5f190749ac36b7c363a8a3f8d84b8104e01) · [실행 로그](evidence/week12/filterHistory-red.txt) | [da70040](https://github.com/Kezluno2621/oss-github-flow-practice/commit/da70040ed65358f74c3661e0db98d6dafb6d738a) · [실행 로그](evidence/week12/filterHistory-green.txt) | [4370b4d](https://github.com/Kezluno2621/oss-github-flow-practice/commit/4370b4dbb414d4cd484eff5b474c6002a95e5a71) · [실행 로그](evidence/week12/filterHistory-refactor.txt) |
| 기록 통계 | [57c683d](https://github.com/Kezluno2621/oss-github-flow-practice/commit/57c683df35bb5484c3e805d3c3377b9901f2a9eb) · [실행 로그](evidence/week12/historyStats-red.txt) | [3e32c38](https://github.com/Kezluno2621/oss-github-flow-practice/commit/3e32c38ee02f707363b3f365c3ac321e7e01dd30) · [실행 로그](evidence/week12/historyStats-green.txt) | [d624ac4](https://github.com/Kezluno2621/oss-github-flow-practice/commit/d624ac499bd377e1a2731a3787efa31001c4c422) · [실행 로그](evidence/week12/historyStats-refactor.txt) |

[전체 SHA 및 단계별 로그 색인](evidence/week12/tdd-commits.json) · [공용 숫자 계산](../shared/week12-number.mjs) · [기록 필터·통계](../shared/week12-history.mjs)

## 레거시 리팩토링 및 E2E

별도 특성 테스트로 사칙연산, 검증 순서, HTTP 상태와 예외 문자열을 고정했다. Docker와 Vercel 코드에서 중복되던 유한 결과 판정을 공용 함수로 통합하고 동일 테스트를 다시 실행했다. 리팩토링 직전과 직후 모두 Jest 11개와 기존 Node 회귀 23개가 통과했다. 측정값은 위 표에 기록했다.

[레거시 특성 테스트](../tests/unit/legacy-api.test.mjs) · [테스트 보강 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/1ba8443) · [공용 함수 리팩토링 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/718aefe)

[Playwright E2E](../tests/e2e/calculator.spec.mjs) 세 시나리오는 덧셈과 0 나누기 오류, 신규 세 연산, 기록 검색과 통계를 검사한다. 로컬과 GitHub Actions에서 통과했다. 별도 `@capture` 실행에서는 실제 화면 결과 `10`을 확인한 뒤 의도적으로 틀린 기대값을 검사했다. Playwright가 종료 코드 1, PNG 및 Trace를 생성했다. 정상 자동 CI에서는 이 통제 시나리오를 제외한다. [저장소 PNG](evidence/week12/controlled-failure.png) · [로컬 실패 로그](evidence/week12/controlled-failure.txt)

## CI, 배포 및 제출 증빙

[워크플로우](../.github/workflows/week12-shift-left.yml)는 PR, `main`, 수동 실행을 지원한다. npm 캐시와 `npm ci`를 사용한다. Jest의 네 지표 각각 80%를 적용하고 실패 시 작업을 실패시킨다. 생성된 HTML·LCOV·JSON을 Artifact로 저장하고 수치를 Job Summary에 기록한다.

[추가 필수 검사 규칙](https://github.com/Kezluno2621/oss-github-flow-practice/rules/29368564)은 기존 검사 6개와 별개로 Jest 커버리지 및 Chromium E2E를 요구한다. Dependabot 자동 병합 자격과 기존 정책은 유지하며, GitHub가 병합 시 추가 필수 검사까지 요구한다. 해당 규칙이 적용된 상태에서 구현 PR을 병합했다. 이번 과제 범위에서는 새 Dependabot PR의 자동 병합을 재현하지 않았다.

- [구현 PR #21](https://github.com/Kezluno2621/oss-github-flow-practice/pull/21) · [PR CI](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993131901)
- [Vercel Preview](https://oss-github-flow-practice-git-week12-shift-left-testing-kezluno.vercel.app/)에서 서버리스 결과 `20`, `9`, `1.01`, 백분율 기록 1건과 평균 20을 확인했다. Preview에는 로그인 보호가 적용된다.
- [Vercel Production](https://oss-github-flow-practice.vercel.app/) · [공개 헬스체크](https://oss-github-flow-practice.vercel.app/api/health)
- Production에서 동일 Chromium E2E 3개, 기존 10주차 공개 헬스체크, 기존 11주차 A/B 새로고침 유지와 이벤트 수집을 확인했다. [구현 병합 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/a67d718) · [main 12주차 CI](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993270175) · [main 공개 헬스체크](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993270191)
- [Jest HTML·LCOV·JSON Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993131901/artifacts/16623999693) · [정상 Playwright HTML Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993131901/artifacts/16625235359) · [수동 통제 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993272444) · [실패 PNG·Trace Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993272444/artifacts/16624269290). 실패 Artifact와 커버리지 Artifact를 내려받아 파일을 확인했다.
- [기존 Docker/GHCR](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993270314) · [npm 보안 검사](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993270267) · [11주차 플래그 및 이벤트](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993270316) · [11주차 격리 Canary·롤백](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48993270277) 모두 통과했다.

개발 의존성 설치 후 기존 npm audit의 High·Critical 결과는 0건이었다. 검사에 표시된 Moderate 항목은 18건이었다. Vercel Hobby 및 기존 Production URL을 계속 사용했다.

## 공식 문서

- [Jest 설정과 커버리지](https://jestjs.io/docs/configuration) · [Jest ESM](https://jestjs.io/docs/ecmascript-modules)
- [Playwright 스크린샷과 Trace](https://playwright.dev/docs/test-use-options) · [Playwright CI](https://playwright.dev/docs/ci)
- [GitHub Actions Artifact](https://docs.github.com/en/actions/using-workflows/storing-workflow-data-as-artifacts) · [브랜치 Ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)
