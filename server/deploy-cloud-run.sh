#!/usr/bin/env bash
set -euo pipefail

scope=(--project "$PROJECT" --region "$REGION" --quiet)
tag="verify-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
current=$(gcloud run services describe "$SERVICE" "${scope[@]}" --format=json)
previous=$(jq -er '[.status.traffic[] | select((.percent // 0)>0) | "\(.revisionName)=\(.percent)"] | select(length > 0) | join(",")' <<< "$current")
service_url=$(jq -er '.status.url' <<< "$current")
promoting=false

cleanup() {
  local status=$?
  trap - EXIT
  if (( status != 0 )) && [[ "$promoting" == true ]]; then
    echo "::warning::Verification failed; restoring traffic to $previous"
    gcloud run services update-traffic "$SERVICE" "${scope[@]}" --to-revisions "$previous" ||
      echo "::error::Automatic rollback failed. Restore traffic to $previous manually."
  fi
  gcloud run services update-traffic "$SERVICE" "${scope[@]}" --remove-tags "$tag" >/dev/null ||
    echo "::warning::Could not remove temporary Cloud Run tag $tag."
  exit "$status"
}
trap cleanup EXIT

gcloud run deploy "$SERVICE" "${scope[@]}" --image "$IMAGE" --service-account "$RUNTIME_ACCOUNT" \
  --no-traffic --tag "$tag" --port 8080 --min 0 --max 2 --min-instances 0 --max-instances 2 \
  --cpu 1 --cpu-throttling --memory 256Mi --concurrency 40 --timeout 15s \
  --update-env-vars "^@^CORS_ORIGINS=$CORS_ORIGINS" \
  --startup-probe 'httpGet.path=/health,httpGet.port=8080,periodSeconds=3,timeoutSeconds=2,failureThreshold=10' \
  --liveness-probe 'httpGet.path=/health,httpGet.port=8080,periodSeconds=30,timeoutSeconds=2,failureThreshold=3'

candidate=$(gcloud run services describe "$SERVICE" "${scope[@]}" --format=json)
candidate_url=$(jq -er --arg tag "$tag" '.status.traffic[] | select(.tag == $tag) | .url' <<< "$candidate")
revision=$(jq -er --arg tag "$tag" '.status.traffic[] | select(.tag == $tag) | .revisionName' <<< "$candidate")
version=$(node -p 'require("./package.json").version')
node server/smoke.mjs "$candidate_url" "$version"
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$GITHUB_SHA"

promoting=true
gcloud run services update-traffic "$SERVICE" "${scope[@]}" --to-revisions "$revision=100"
active=$(gcloud run services describe "$SERVICE" "${scope[@]}" --format=json)
jq -e --arg revision "$revision" 'any(.status.traffic[]; .revisionName == $revision and .percent == 100)' <<< "$active" >/dev/null
node server/smoke.mjs "$service_url" "$version"
printf 'Cloud Run: %s\n\nRevision: `%s`\n\nImage: `%s`\n' "$service_url" "$revision" "$IMAGE" >> "$GITHUB_STEP_SUMMARY"
