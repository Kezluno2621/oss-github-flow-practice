# 9주차 GitHub Packages 및 의존성 보안 자동화

기존 Python 계산기 및 CI에 JavaScript 계산기의 배포와 의존성 검사를 추가한다.

## 패키지 배포

`v1.0.0`, `v1.0.1` 순으로 배포한다. 각 태그는 해당 커밋의 `package.json` 버전과 일치해야 한다. 이전 배포가 끝난 뒤 다음 태그를 푸시한다. 배포 워크플로우는 npm 테스트 후 GitHub Packages에 게시하고 같은 버전을 조회한다. npm과 GHCR에 게시하는 작업에 각각 `contents: read`와 `packages: write` 권한을 부여한다.

## Docker 검증

워크플로우에서 이미지를 빌드하고 컨테이너 출력을 검사한다. 버전 및 `latest` 태그를 GHCR에 푸시하고, 두 태그를 다시 받아 같은 이미지를 가리키는지 확인한다. 컨테이너 실행 출력과 원격 이미지 다이제스트는 실행 요약에 기록된다.

로컬 재현 명령

```sh
docker pull ghcr.io/kezluno2621/oss-github-flow-practice:1.0.1
docker run --rm ghcr.io/kezluno2621/oss-github-flow-practice:1.0.1
```

## Dependabot 및 보안 검사

npm과 GitHub Actions 의존성을 매주 월요일 오전 9시(한국 시간)에 확인한다. minor/patch 업데이트를 생태계별로 묶는다. 자동 병합은 동일 저장소에서 Dependabot이 만든 PR에서 검증된 최고 변경 수준이 minor 또는 patch일 때 실행한다. `main`의 활성 규칙에서 GitHub Actions의 최신 브랜치 요구 조건 및 아래 필수 검사가 모두 확인되어야 한다. 병합에는 저장소의 **Allow auto-merge**와 squash 병합 허용도 필요하다.

- `Week 9 npm tests`, `Week 9 npm audit`
- `Test (ubuntu-latest, Python 3.11)`, `Test (ubuntu-latest, Python 3.12)`
- `Test (windows-latest, Python 3.11)`, `Test (windows-latest, Python 3.12)`

npm audit는 push, main 대상 PR, 매주 월요일 오전 9시(한국 시간), 수동 실행을 지원한다. High 또는 Critical 취약점에서 실패하고, 전체 JSON은 로그 및 `npm-audit-report` Artifact에 기록한다. 정기 실행과 Dependabot은 기본 브랜치에 설정이 반영된 뒤 동작한다.

## 2026-12-12 검증 결과 (한국 시간)

### npm 및 GHCR 배포

| 버전 | npm 게시 및 버전 조회 | GHCR 빌드·푸시·재다운로드 | 로컬 Docker pull 및 실행 |
|---|---|---|---|
| 1.0.0 | 성공 | 성공 | 성공 |
| 1.0.1 | 성공 | 성공 | 성공 |
| `latest` | 해당 없음 | 1.0.1과 동일한 이미지 확인 | 성공 |

- [v1.0.0 Actions 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48972996485)
- [v1.0.1 Actions 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48973112663)
- 1.0.0 이미지 다이제스트는 `sha256:2a55d68be1c7f44d1be773cd0d090377cffb0826487bdf49706cbc66c25fb9fa`
- 1.0.1 및 `latest` 이미지 다이제스트는 `sha256:b634e59fe37e7e07b9649bcf40719768f861b37c46aedb062d76df64de49239d`
- 이 PC에서 세 태그에 대해 `docker pull`과 `docker run --rm`을 수행했다. 출력은 모두 `{"add":10,"subtract":6,"divide":4}`였다.

### 테스트 및 보안 검사

- 로컬 Python 3.14.5에서 `python -m unittest discover -v` 테스트 9개 통과
- 로컬 Node.js 24.14.0에서 `npm ci --no-audit`와 `npm test` 실행, 1.0.0과 1.0.1에서 각각 테스트 4개 통과
- 로컬 및 GitHub Actions의 `npm audit --audit-level=high --json`에서 전체 취약점 0건
- [PR Python CI 매트릭스](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48973117634) 및 [PR 최적화 CI 매트릭스](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48973117642) 통과
- [1.0.1 npm 검사 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48973112678) 및 [npm audit JSON Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48973112678/artifacts/16616002619)

### 브랜치 보호

- [week9-required-ci](https://github.com/Kezluno2621/oss-github-flow-practice/rules/29361759)는 `main`의 PR과 GitHub Actions 검사 6개를 요구한다. 최신 `main` 반영도 필수다.
- 기존 [main-branch-protection](https://github.com/Kezluno2621/oss-github-flow-practice/rules/27008075)의 삭제 및 강제 푸시 제한이 함께 적용된다.
- GitHub API에서 Allow auto-merge와 squash 병합 허용을 확인했다.
- 공개 저장소의 GitHub Actions 이벤트 정책에 의해 처음에는 `pull_request_target` 실행이 차단되었다. [week9-dependabot-event 정책](https://github.com/Kezluno2621/oss-github-flow-practice/settings/actions/rules/30451)으로 `week9-dependabot-merge.yml`에 한해 Dependabot 봇의 해당 이벤트를 허용했다. 워크플로우는 PR의 코드를 체크아웃하거나 실행하지 않는다.
- [npm 초기 업데이트 검색](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48973406248)과 [GitHub Actions 초기 업데이트 검색](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48973406285)이 성공했다. GitHub Actions 메이저 업데이트 PR #8–#13은 자동 병합 요청 없이 열린 상태를 확인했다. 실제 minor/patch 자동 병합 사례는 아직 없다.
- 기본 브랜치에서 [수동 보안 검사](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48973402279)를 실행해 통과와 [JSON Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/runs/48973402279/artifacts/16616491827) 생성을 확인했다.

## 제출 링크

- [제출 PR #7](https://github.com/Kezluno2621/oss-github-flow-practice/pull/7)
- [9주차 브랜치](https://github.com/Kezluno2621/oss-github-flow-practice/tree/week9-packages-security)
- [패키지 배포 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/workflows/week9-publish.yml)
- [npm 보안 검사 및 Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/workflows/week9-audit.yml)
- [GitHub Packages](https://github.com/Kezluno2621?tab=packages)

## 공식 문서

- [npm 패키지 게시](https://docs.github.com/en/actions/tutorials/publish-packages/publish-nodejs-packages)
- [Docker 이미지 게시](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images)
- [Dependabot 옵션](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)
- [Dependabot 자동화](https://docs.github.com/en/code-security/tutorials/secure-your-dependencies/automate-dependabot-with-actions)
