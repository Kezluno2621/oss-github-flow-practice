# Week 13 실제 실험 운영 안내

## 저장·권한

브라우저에서 실험 참여에 동의하면 Vercel이 독립적인 익명 참여 ID를 발급하고 서명된 HttpOnly, SameSite=Strict 쿠키에 보관한다. HTTPS 배포에서는 Secure를 적용한다. 참여자 이벤트는 동일 출처 API에서 허용 목록과 동의 상태를 확인한 뒤 Supabase PostgreSQL RPC로 저장한다. 서버는 기존 11주차 UI의 실험군만 별도 값으로 기록하고, 11주차 ID·IP 주소·계산 피연산자·결과값을 실험 DB에 저장하지 않는다. 데이터베이스 이벤트 ID 기본 키로 동일 이벤트 재시도를 중복 집계하지 않는다. 저장되지 않은 요청은 오류를 반환하며 계산기 자체는 계속 작동한다.

| 출처 | 경로 |
| --- | --- |
| actual_participant | 동의한 사용자의 Vercel 이벤트 |
| controlled_probe | 인증된 Actions 검증 요청 |
| synthetic | 저장소의 재현 가능한 LLM 역할 시뮬레이션 |

첫 출시 검사 기록은 `actual-probe.json`에 독립적인 과거 통제 자료로 보존한다. 데이터베이스와 Actions Artifact에는 원시 참여자 행을 공유하지 않는다. 인증된 모니터링 API와 Artifact는 집계만 제공한다.

참여하지 않거나 동의를 철회해도 계산, 계산 기록, 기존 11주차 기능을 사용할 수 있다. 철회는 후속 13주차 수집을 멈추고, 삭제 버튼은 같은 브라우저의 유효한 쿠키로 기존 행과 동의 기록을 삭제한다. 쿠키를 지우면 익명 참여자를 복구할 개인 계정을 보유하지 않는다. 그 경우 60일 만료 시 정리된다. 매일 검증에 성공하면 PostgreSQL의 60일 초과 자료와 동의 기록을 정리한다. 이미 발행된 집계 Artifact는 원시 참여자를 재식별하거나 당시 수치를 개별 삭제 요청에 맞춰 편집할 수 없다.

### Supabase Free 설정

Supabase Free에서 전용 프로젝트를 만든다. PostgreSQL 데이터는 60일 보관하도록 실험이 설정한다. Free에는 500MB 데이터베이스와 5GB egress가 제공되고 백업 및 시점 복구가 제공되지 않으며, 활동이 적은 프로젝트는 1주 후 일시 중지될 수 있다. 일일 검증은 중지를 피할 수 있다는 보증 대신 실제 연결 끊김을 드러내는 수단이다. Neon Free의 스케일 투 제로와 공식 무료 할당량도 검토했다. 이번 구현은 Vercel에 추가 런타임 의존성을 설치하지 않고 PostgREST RPC로 호출할 수 있는 Supabase를 선택했다. [Supabase Free](https://supabase.com/pricing) · [Supabase 일시 중지](https://supabase.com/docs/guides/platform/free-project-pausing) · [Neon Free](https://neon.com/faqs) · [API 키](https://supabase.com/docs/guides/getting-started/api-keys)

1. Supabase SQL Editor에서 [스키마](../../../db/week13.sql)를 실행한다. 기존 설정이 있으면 같은 파일을 다시 실행할 수 있다. 운영 DB에서 테스트 스크립트는 실행하지 않는다.
2. Vercel의 기존 프로젝트 Production에 `WEEK13_SUPABASE_URL`, `WEEK13_SUPABASE_SECRET_KEY`, `WEEK13_CONSENT_SECRET`, `WEEK13_MONITOR_SECRET`을 설정한다. 키는 Supabase의 서버용 secret key를 사용한다. 서명용/모니터용 비밀은 각각 독립적인 32자 이상 무작위 문자열을 쓴다.
3. GitHub 저장소 Actions secret `WEEK13_MONITOR_SECRET`에 같은 모니터 값을 설정한다. DB 키와 동의 서명 키는 Vercel에만 둔다. Preview에 같은 운영 DB 키를 설정하지 않는다.
4. 변수가 적용된 Production 배포를 확인하고 [일일 워크플로](https://github.com/Kezluno2621/oss-github-flow-practice/actions/workflows/week13-daily-experiment.yml)를 수동 실행한다. 통제 이벤트 저장, 동일 ID 중복 확인, DB 재조회 확인이 완료돼야 상태가 Measuring으로 전환된다.
5. 주간 워크플로도 수동으로 실행해 세 출처 구분과 #26 댓글을 확인한다. 저장소 상태 조회에 실패하면 실패한 실행과 진단 Artifact를 확인한다.

## 시간과 상태

최초 출시 통제 검사 시각은 **2026-12-13 01:13:31 KST**다. 유효 시작은 일일 워크플로가 최신 동의 스키마를 확인한 뒤 저장한 통제 이벤트를 다시 조회하고, 공개 참여 창이 열렸음을 확인한 시점이다. 이전의 통제 검사 시간은 연속 운영에 포함하지 않는다. 종료 예정은 DB 시작 시각에 14일을 더한 시각이다. 유효 창 밖에서는 추가 실사용자 이벤트를 받지 않는다. 서버 시각이 기록 일자의 기준이다.

| 상태 | 전환 기준 |
| --- | --- |
| NOT_STARTED | 확인한 실제 운영 시작점이 없음 |
| MEASURING | 14일 관측 중이며 검증 간격의 공백이 확인되지 않음 |
| DATA_INSUFFICIENT | 데이터베이스 확인 실패, 30시간 초과 통제 검사 공백, 조회 상한 초과, 또는 종료 시 기간·표본·작업 정합성 조건 미충족 |
| READY_FOR_DECISION | 종료 도달, 종료 이후 체크포인트 확인, 군별 고유 노출 및 시작 각각 30 이상, 데이터 정합성 확인 |
| COMPLETED | 위 조건이 유지되고 사람이 최종 판단을 내린 검토 PR이 병합됨 |

검증의 허용 간격은 예약 지연을 포함해 30시간이다. 그보다 긴 통제 검사 공백, 시작만 있고 종료가 없는 작업, 대응 시작이 없는 종료, 상충하는 종료, 만료 또는 조회 상한으로 잘린 자료가 있으면 확정하지 않는다. 이 검사는 성공한 검사 사이의 짧은 개별 네트워크 실패까지 모두 알 수는 없다. 실제 이벤트가 없는 관측일은 0건으로 표시하고 시뮬레이션으로 보간하지 않는다.

계산 기록 활용률의 분모는 군별 성공 작업이 있는 고유 사용자, 분자는 이 중 `history_filtered` 또는 `history_stats_viewed`를 수행한 고유 사용자다. 자동 렌더링은 기록 사용으로 세지 않는다. `result_copied`는 복사 지표로 별도 집계한다. 계산 기록 활용률은 탐색 지표이며 기존 사전등록 기준을 그대로 적용한다.

## 의사결정과 롤백

매일 09:13 KST에 운영 검증을, 월요일 09:23 KST에 주간 보고서를 실행한다. 주간 실행은 #26에 요약을 남기고, 최종 검토가 가능하면 #28에 지표에 따른 제안을 남긴다. 담당자는 증빙을 리뷰한 뒤 `decision-record.md`를 갱신하고 같은 리뷰 PR로 `final-decision.json`을 추가한다. JSON에는 `experiment_id`, 리포트의 `started_at`, ISO 8601 `reviewed_at`, `decision`(Pivot 또는 Persevere), `review_pr`을 기록한다. 자동화의 검토 제안과 최종 결정은 별도 필드로 보고한다. 현재 잠정 결정은 Persevere, 전면 확대 보류다.

실험을 멈출 때는 `FF_WEEK13_IMPROVED_FLOW=false`를 설정하고 재배포한다. 삭제 절차는 플래그가 꺼져도 유지된다. 배포 장애가 나면 이전 정상 배포로 롤백한다.

## 프로젝트 및 접근성

[GitHub Projects 보드](https://github.com/users/Kezluno2621/projects/4/views/2)를 저장소에 연결했다. Status는 Backlog, Ready, In Progress, Measuring, Done, Priority는 보드의 전용 필드로 구성했다. #23·#24·#25·#27은 Done, #26은 Measuring, #28은 Ready로 확인했다.

Chromium에서 접근 가능한 이름, 삭제 버튼 다음 Tab 이동, Enter·Space 실행, 클립보드 성공, 권한 실패 안내, `aria-live`, 접근성 트리, 320px 모바일과 200% CSS 확대, axe WCAG A·AA 검사를 검증했다. 자동 검사와 실제 화면 낭독기 검증은 별개이며 실제 낭독기 청취는 미검증이다.

로컬 PostgreSQL 17에서 스키마, 검증에 의한 시작, 저장·조회·중복 제거, 충돌 거부, 철회 후 수집 거부, 삭제, 익명 DB 권한 제한을 검증했다. 이 검사는 배포한 Supabase API 검증과 구분한다. [PostgreSQL 통합 검증 SQL](../../../db/week13-smoke.sql)

## 2026-12-13 KST 운영 개시 증빙

| 항목 | 확인 결과 |
| --- | --- |
| 기존 출시 통제 검사 | 2026-12-13 01:13:31 KST |
| 저장소 연결용 통제 검사 | 2026-12-13 01:51:10 KST. 저장·재조회는 성공했으나 동의 창이 닫혀 있어 운영 시작에서 제외 |
| 유효한 실제 운영 시작 | **2026-12-13 01:57:10 KST** |
| 예정 종료 | **2026-12-27 01:57:10 KST** |
| 현재 상태 | MEASURING, 경과 0일, 첫 관측 창 Day 1 |
| 표본 | A와 B 각각 실제 노출 0명, 시작 0건, 완료 0건 |
| 탐색 지표 | 기록 활용률과 복사율은 성공한 참여 작업이 0건이므로 미산출 |
| 운영 검증 | 최신 Supabase SQL 적용, 통제 이벤트 쓰기, 동일 ID 재시도 중복 제거, 재조회, 플래그 활성, 참여 창 열림 확인 |
| 공개 브라우저 | 동의 및 거부 선택 노출, 거부 후 미참여 표시, Vercel 계산 결과 10 확인 |
| 최종 판단 | 표본과 기간 부족으로 보류. 잠정 Persevere 유지 |

초기 일일·주간 Artifact에는 동의 창 확인 이전의 시각이 남아 있다. 초기 연결 확인 기록이며 운영 계산에서 제외한다. 새 검사 결과는 집계 전용 JSON으로 보존했다. 첫 예약 실행과 실제 화면 낭독기 청취는 아직 관측하지 않았다.

[확정 시작 시점 집계](live-start-status.json) · [일일 수동 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/49000671749) · [일일 Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/49000671749/artifacts/16627363177) · [운영 개시 이후 주간 수동 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/49000715546) · [주간 Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/49000715546/artifacts/16627484002) · [#26 자동 댓글](https://github.com/Kezluno2621/oss-github-flow-practice/issues/26#issuecomment-7656021256)

[구현 PR #31](https://github.com/Kezluno2621/oss-github-flow-practice/pull/31) · [시작 검증 PR #32](https://github.com/Kezluno2621/oss-github-flow-practice/pull/32) · [검증한 Production 배포 커밋](https://github.com/Kezluno2621/oss-github-flow-practice/commit/ba248378b33bf760945b2772772015f94697a9c7) · [Production](https://oss-github-flow-practice.vercel.app/) · [Preview](https://oss-github-flow-practice-git-week13-final-completion-kezluno.vercel.app/)
