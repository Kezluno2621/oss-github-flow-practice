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

## 제출 링크

- [9주차 브랜치](https://github.com/Kezluno2621/oss-github-flow-practice/tree/week9-packages-security)
- [패키지 배포 실행](https://github.com/Kezluno2621/oss-github-flow-practice/actions/workflows/week9-publish.yml)
- [npm 보안 검사 및 Artifact](https://github.com/Kezluno2621/oss-github-flow-practice/actions/workflows/week9-audit.yml)
- [GitHub Packages](https://github.com/Kezluno2621?tab=packages)

## 공식 문서

- [npm 패키지 게시](https://docs.github.com/en/actions/tutorials/publish-packages/publish-nodejs-packages)
- [Docker 이미지 게시](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images)
- [Dependabot 옵션](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)
- [Dependabot 자동화](https://docs.github.com/en/code-security/tutorials/secure-your-dependencies/automate-dependabot-with-actions)
