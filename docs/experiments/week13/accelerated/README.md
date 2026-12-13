# Week 13 LLM 기반 Day 1–14 가속 실험

## Build 및 실행 방법

기존 P01–P10 프로필의 목표, 숙련도, 주간 사용 빈도와 기기를 유지했다. 10개의 역할 프롬프트에서 첫 경험으로 다음 방문의 목적을 정하고, 이전 오류를 피하거나 축적된 기록을 사용하는 계획을 만들었다. 고정 방문 계획과 브라우저의 지속되는 기록을 사용했다. 경험에 따라 현장에서 일정을 다시 짜는 온라인 LLM 호출은 하지 않았다. [역할별 프롬프트·계획 응답](role-dialogues.json) · [실행 후 역할 평가](role-reviews.md)

격리된 loopback에서 배포와 같은 정적 계산기 빌드와 실제 서버리스 핸들러를 띄웠다. Playwright가 각 가상 방문의 실제 입력, 클릭, 키보드, 클립보드, 기록 필터 및 통계를 실행했다. 13주차 동의 서명과 이벤트 유효성 검사는 기존 서버 코드에서 수행했고, 동의한 가상 ID와 저장 어댑터만 테스트 환경에 주입했다. 11주차 테스트 요청은 외부에 전달하지 않았다. `simulation_day`는 일정 라벨이고 `executed_at`은 실제 실행 시각이다.

기존 결정적 해시에서 미리 선별한 ID로 정확히 5:5를 구성했다. A는 홀수 번호 P01·P03·P05·P07·P09, B는 짝수 번호 P02·P04·P06·P08·P10이다. 각 페르소나의 UI 표시, 할당 API, 수집 이벤트가 14일의 모든 방문에서 일치했다. 이 할당은 균형 검증용이며 역할을 무작위 배정한 분석은 아니다.

## Measure

Day 1–14의 전체 방문 78건에서 작업 시작 **83건**, 성공 **77건**, 오류 **5건**, 미완료 **1건**을 캡처했다. 브라우저 계산 API 응답은 **77건**이었다. P06의 직접 HTTP 호출은 **200 두 건**, **422 `DIVIDE_BY_ZERO` 두 건**이었다. UI 입력 오류는 재시도 성공과 별개 작업으로 집계했다. P08의 응답 대기 중단은 시작만 남았고 후속 방문은 별도 시작으로 기록했다.

[실행 리포트](report.md) · [Day 1–14 일별 CSV](daily.csv) · [이벤트 및 방문 JSON](observations.json) · [집계 JSON](summary.json)

![A/B 완료율, 오류율, 결과 복사율 및 기록 활용률의 주간 비교](comparison.svg)

Week 1→2의 완료율은 A 89.5%→100.0%, B 87.5%→95.7%였다. 오류율은 A 10.5%→0.0%, B 8.3%→4.3%였다. 시나리오의 첫 주 오류 재시도와 한 차례의 중단이 차이에 반영됐다. 결과 복사율은 B 80.0%로 유지됐다. 기록 활용률은 A 20.0%→80.0%, B 20.0%→60.0%였다. 방문 계획에 따라 두 군 모두 Week 1→2 재방문율이 100%였다. 이 값은 참여 의향 추정에 사용하지 않는다.

### Learn 및 잠정 판단

**가상 실험의 판단은 Persevere**다. 전체 B 복사율 80.0%, 완료율 차이 약 -3.0%p, 오류율 차이 +0.8%p로 사전등록의 세 수치 기준을 통과했다. 롤아웃 판단의 필수 조건인 실제 군별 표본과 14일 관측은 충족되지 않았다. 실제 운영은 별도 Measuring 상태를 유지하며 최종 판정 기록을 변경하지 않았다.

다음 개선은 결과 근처의 복사 위치와 키보드 안내를 비교하고, 첫 입력 오류 수정 및 모바일 중단 후 재시도 흐름을 확인하는 것이다. 기록 활용률 증가는 이전 기록 축적을 계획한 역할의 영향을 포함한다. 10개 역할, 사전 고정 방문, 선택된 코호트, 주관적 평점과 loopback 지연값으로 사람의 효과, 실서비스 응답 시간 또는 통계적 유의성을 판단할 수 없다.

### Supabase 분리

SQL import는 `lean13_simulation.events` 전용이며 `llm_simulation`만 허용한다. 운영 스키마 `lean13`의 수집·동의·시작 상태 쓰기 경로는 공유하지 않는다. 같은 실행을 다시 import하면 이벤트 ID 충돌 없이 기존 행을 비교해 읽는다. CI의 임시 PostgreSQL에서 중복 실행 및 운영 상태 불변 검사를 수행한다. 운영 화면과 실측 예약 및 표본을 수정하지 않는다. [격리 SQL](../../../../db/week13-simulation.sql)

기존 Supabase 프로젝트에서 저장소 증빙의 가상 이벤트 316건을 import하고 독립 조회로 14일·10개 역할을 확인했다. 운영 테이블 혼입 0건, 기존 시작 시각과 운영 창 일치, 익명 조회 권한 차단을 확인했다. [Supabase 검증 결과](supabase-verification.json)

[PR #34](https://github.com/Kezluno2621/oss-github-flow-practice/pull/34) · [Chromium 및 PostgreSQL CI](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/49070051996) · [CSV·JSON·Markdown·그래프 Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/49070051996/artifacts/16656609809) · [가상 실험 워크플로](https://github.com/Kezluno2621/oss-github-flow-practice/actions/workflows/week13-accelerated.yml)
