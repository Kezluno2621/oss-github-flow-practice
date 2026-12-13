# OSS 13주차 — Lean Startup 실험 운영

## Build

기존 계산 결과를 제출·정산·보고에 옮기는 과정에 드는 작업을 줄이는 것이 목표다. 10개 LLM 역할을 정의하고 기존 Production에서 각각의 시나리오를 브라우저로 실행했다. 기대 결과 10/10, 결과 표시 또는 오류 확인까지 280–774ms, 1–4개 조작이 관측되었다. 모두 결과 복사 버튼이 없었다. 키보드 이동과 실행을 확인했고 실제 화면 낭독기 검사는 하지 않았다.

결과 복사를 가장 작은 개선으로 골랐다. 학생의 과제 제출, 직장인의 보고, 회계 담당자의 정산 등 여러 시나리오에 같은 한 단계가 반복됐다. 할인 프리셋과 확장 연산 설명은 특정 역할에 한정되거나 계산 흐름을 더 많이 바꿔 후보로 남겼다. 완료 조건은 B에서 키보드로 버튼에 접근해 표시값을 복사하고 확인 안내를 받을 수 있으며, A의 계산 경로가 그대로 동작하는 것이다. 버튼의 실패 안내도 유지한다.

[페르소나](experiments/week13/personas.json) · [시나리오](experiments/week13/scenarios.md) · [LLM 작업 기록](experiments/week13/llm-prompts.md) · [응답 JSON](experiments/week13/feedback.json) · [CSV](experiments/week13/feedback.csv) · [기존 서비스 실행 관찰](experiments/week13/baseline-observations.json)

사용자 스토리 · 계산 결과를 다른 문서에 옮기는 사용자로서, 보이는 결과를 한 번에 복사해 다시 입력하는 수고를 줄이고 싶다. 브라우저 내 복사라서 패키지나 외부 저장이 필요 없고, API·화면·계측 변경 범위가 작다.

## Measure

사전등록은 구현 및 시뮬레이션 전에 커밋했다. 가설은 결과를 복사하는 B의 완료 사용자 중 20% 이상이 복사를 사용하고, 계산 완료율 감소와 오류율 증가는 각각 최대 5%p라는 것이다. 관측 14일과 군별 고유 노출 30명 및 시작 30회를 모두 충족해야 본 판정을 한다. 익명 브라우저 UUID와 별도 솔트로 `calculator-lean-v1`을 50:50 배정한다. 11주차 UI 군은 별도로 기록한다. 양쪽에서 선택 평점을 수집한다. 결과를 롤백할 때는 `FF_WEEK13_IMPROVED_FLOW=false`로 설정하고 다시 배포한다. 플랫폼 배포 장애 시 Vercel의 이전 Production 배포로 롤백할 수 있다.

[사전등록](experiments/week13/experiment-plan.md) · [사전등록 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/8eddee8) · [Red](experiments/week13/copy-red.txt) · [Green](experiments/week13/copy-green.txt)

### 운영에서 관측한 결과

2026-12-13 01:13:31–01:13:38 KST에 Production에서 통제 브라우저 검사 2건을 수행했다. 군별 검사 ID 1개, 시작 2건, 완료 1건, 의도한 0 나누기 실패 1건, 자동화 평점 4점 1건이다. B에서만 실제 클립보드 값 10과 복사 이벤트를 확인했다. 이벤트 API는 표본 요청을 HTTP 200으로 수락했다. 이 오류율과 평점을 사용자 지표로 해석할 수 없다.

연속 데이터 누락 범위는 미확인이다. Vercel Hobby Runtime Logs의 1시간 보존으로 이 구성에서 연속 14일 수집을 보증할 수 없다. 저장소에는 통제된 검사 캡처만 있다. 14일 운영과 실사용자 표본은 미완료였다. 최종 보완에서 연속 운영 시작을 별도로 검증했다. Vercel Runtime Logs에서 13개 캡처 이벤트 중 화면에 표시된 11개의 이벤트 ID를 대조했다. B의 결과 복사·완료·오류·평점과 A의 완료·오류·평점이 포함됐다. 완료 시간 중앙값은 A 258ms, B 228ms였다. 기존 11주차 이력 이벤트는 이 실험에 합산하지 않았다. 13주차의 계산 기록 활용률은 별도 계측하지 않아 미측정이다.

[Production](https://oss-github-flow-practice.vercel.app/) · [Preview B 확인](https://oss-github-flow-practice-git-week13-lean-startup-9a1bdf-kezluno.vercel.app) · [Production 검사 원본](experiments/week13/actual-probe.json) · [Vercel Runtime Logs 공식 문서](https://vercel.com/docs/logs/runtime)

### 14일 시뮬레이션

시드 `130044`로 10개 역할에 서로 다른 방문·재시도 패턴을 부여했다. 완료와 지연의 난수는 군과 독립이다. 결과의 일별 추이와 집계 파이프라인 검증에 사용한다.

| 기간 | A 완료율 / 오류율 / 중앙값 | B 완료율 / 오류율 / 중앙값 |
| --- | --- | --- |
| Week 1 | 91.3% / 8.7% / 1427ms | 70.6% / 23.5% / 1646.5ms |
| Week 2 | 73.7% / 21.1% / 1490.5ms | 72.7% / 18.2% / 1851ms |
| 전체 | 83.3% / 14.3% / 1451ms | 71.8% / 20.5% / 1783ms |

A는 노출 6명·시작 42건, B는 4명·39건이다. 평점 평균은 A 4.05(20건), B 3.78(9건)이다. 완료 사용자 중 복사는 A 0%, B 100%다. B의 완료율과 오류율은 양쪽 보호 기준을 벗어났다. Week 2에는 완료율 차이가 줄었고 오류율이 역전됐다. 일별 CSV와 11주차 UI군별 결과를 제공한다.

[이벤트 JSONL](experiments/week13/synthetic-events.jsonl) · [일별 CSV](experiments/week13/daily-metrics.csv) · [집계 JSON](experiments/week13/metrics-summary.json) · [전체 보고서](experiments/week13/report.md)

## Learn 및 제출 증빙

잠정적으로 Persevere를 선택하고 100% 확대를 보류한다. 통제 검사는 기능 작동을 보여주며, 14일 독립 관측과 동의받은 실제 사용자 자료를 확보한 뒤 확대를 판단한다. [결정 기록](experiments/week13/decision-record.md)

| 작업 | GitHub |
| --- | --- |
| 역할, 관찰, MVP | [#23](https://github.com/Kezluno2621/oss-github-flow-practice/issues/23), [#24](https://github.com/Kezluno2621/oss-github-flow-practice/issues/24), [#25](https://github.com/Kezluno2621/oss-github-flow-practice/issues/25) |
| Measuring, 리포트, 결정 | [#26](https://github.com/Kezluno2621/oss-github-flow-practice/issues/26), [#27](https://github.com/Kezluno2621/oss-github-flow-practice/issues/27), [#28](https://github.com/Kezluno2621/oss-github-flow-practice/issues/28) |

최초 구현 당시 Projects는 GitHub CLI 토큰에 `read:project` 권한이 없어 구성하지 못했다. 이슈 #26에서 측정 상태를 추적한다. 주간 워크플로는 월요일 09:23 KST 실행과 수동 실행을 지원하고, JSON·Markdown·CSV Artifact 및 #26 댓글을 게시한다. 첫 수동 실행은 운영 캡처를 커밋하기 전에 리포트 경로를 검증했다. 예약 실행은 아직 관측하지 않았다.

[구현 PR #29](https://github.com/Kezluno2621/oss-github-flow-practice/pull/29) · [Production 출시 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/e19658e2d87bc8ab717cb269ba95c5625c462ef4) · [PR Actions](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48995860201) · [수동 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48996175332) · [첫 Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48996175332/artifacts/16625444571) · [GitHub Actions 공식 문서](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions#onschedule)

로컬 Python 9개, npm 5개, 기본 HTTP·Vercel·11주차 계약 18개, Jest 23개, Chromium E2E 5개가 통과했다. Production E2E 두 군과 11주차 Canary 및 롤백 검사도 통과했다. Jest 커버리지는 문장·줄 98.54%, 분기 96.56%, 함수 100%였다.

## 최종 보완

실제 운영은 2026년 12월 13일 01:57:10 KST에 시작했다. 예정 종료는 12월 27일 01:57:10 KST다. [실제 운영 안내](experiments/week13/live-operation.md)에서 GitHub Projects 보드, Supabase 저장 방식, 동의와 삭제, 일일·주간 리포팅, 종료 조건 및 접근성 검증을 확인할 수 있다.

## LLM 기반 14일 가속 실험

가상 Day 1–14의 10개 역할을 격리된 브라우저와 실제 HTTP 핸들러에서 실행했다. 역할 프롬프트, 원본 이벤트, 주차별 비교 및 가상 실험의 Persevere 판단은 [가속 실험 보고서](experiments/week13/accelerated/README.md)에 있다. 실제 실험의 기간, 표본 및 판단은 별도로 관리한다.
